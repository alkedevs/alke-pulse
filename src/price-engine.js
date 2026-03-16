const FOREX_MEMORY_TTL = 6 * 60 * 60 * 1000;
const FOREX_STORAGE_TTL = 24 * 60 * 60 * 1000;
const FOREX_STORAGE_KEY = 'alke-pulse-forex';
const BTC_STORAGE_TTL = 2 * 60 * 60 * 1000;
const BTC_STORAGE_KEY = 'alke-pulse-btc';
const DEFAULT_INTERVAL = 60_000;
const MAX_BACKOFF = 300_000;
const FETCH_TIMEOUT = 3000;

const HARDCODED_FOREX = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  GHS: 15.5,
  NGN: 1550,
  KES: 153,
  ZAR: 18.5,
};

async function fetchWithTimeout(url, ms = FETCH_TIMEOUT) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(id);
    return res;
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
}

function validatePrice(n) {
  return Number.isFinite(n) && n >= 1000 && n <= 1e7;
}

function validateForexRate(n) {
  return Number.isFinite(n) && n >= 0.001 && n <= 1e7;
}

async function fetchPrice(url, extract) {
  try {
    const res = await fetchWithTimeout(url);
    if (!res.ok) return null;
    const json = await res.json();
    const p = parseFloat(extract(json));
    return validatePrice(p) ? p : null;
  } catch { return null; }
}

const fetchBinance = () => fetchPrice(
  'https://data-api.binance.vision/api/v3/ticker/price?symbol=BTCUSDT',
  (j) => j.price
);
const fetchCoinbase = () => fetchPrice(
  'https://api.coinbase.com/v2/prices/BTC-USD/spot',
  (j) => j.data.amount
);
async function fetchKraken() {
  try {
    const res = await fetchWithTimeout('https://api.kraken.com/0/public/Ticker?pair=XBTUSD');
    if (!res.ok) return null;
    const j = await res.json();
    if (j?.error?.length > 0) return null;
    const p = parseFloat(j?.result?.XXBTZUSD?.c?.[0]);
    return validatePrice(p) ? p : null;
  } catch { return null; }
}

function computeMedian(prices, lastKnown) {
  const valid = prices.filter((p) => p !== null);
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0];

  if (valid.length === 2) {
    const [a, b] = valid;
    const avg = (a + b) / 2;
    const divergence = Math.abs(a - b) / avg;
    if (divergence > 0.03) {
      if (lastKnown !== null) {
        return Math.abs(a - lastKnown) <= Math.abs(b - lastKnown) ? a : b;
      }
      return Math.max(a, b);
    }
    return avg;
  }

  valid.sort((a, b) => a - b);
  return valid[1];
}

function validateForexAgainstBaseline(rates) {
  if (!rates) return null;
  for (const [k, baseline] of Object.entries(HARDCODED_FOREX)) {
    const val = rates[k];
    if (val === undefined) continue;
    const ratio = val / baseline;
    if (ratio < 0.5 || ratio > 2) return null;
  }
  return rates;
}

function readForexFromStorage() {
  try {
    const raw = localStorage.getItem(FOREX_STORAGE_KEY);
    if (!raw) return null;
    const { rates, timestamp } = JSON.parse(raw);
    if (Date.now() - timestamp > FOREX_STORAGE_TTL) {
      localStorage.removeItem(FOREX_STORAGE_KEY);
      return null;
    }
    return validateForexAgainstBaseline(rates);
  } catch {
    return null;
  }
}

function writeForexToStorage(rates) {
  try {
    localStorage.setItem(FOREX_STORAGE_KEY, JSON.stringify({ rates, timestamp: Date.now() }));
  } catch {}
}

function readBtcFromStorage() {
  try {
    const raw = localStorage.getItem(BTC_STORAGE_KEY);
    if (!raw) return null;
    const { price, timestamp } = JSON.parse(raw);
    if (Date.now() - timestamp > BTC_STORAGE_TTL) {
      localStorage.removeItem(BTC_STORAGE_KEY);
      return null;
    }
    return validatePrice(price) ? price : null;
  } catch {
    return null;
  }
}

function writeBtcToStorage(price) {
  try {
    localStorage.setItem(BTC_STORAGE_KEY, JSON.stringify({ price, timestamp: Date.now() }));
  } catch {}
}

function normalizeRates(obj) {
  if (!obj) return null;
  const rates = {};
  for (const [k, v] of Object.entries(obj)) {
    if (validateForexRate(v)) rates[k.toUpperCase()] = v;
  }
  return Object.keys(rates).length > 0 ? rates : null;
}

async function fetchForexPrimary() {
  try {
    const res = await fetchWithTimeout('https://open.er-api.com/v6/latest/USD');
    if (!res.ok) return null;
    const json = await res.json();
    return normalizeRates(json.rates);
  } catch { return null; }
}

async function fetchForexFallback() {
  try {
    const res = await fetchWithTimeout(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@2024.3.5/v1/currencies/usd.json'
    );
    if (!res.ok) return null;
    const json = await res.json();
    return normalizeRates(json.usd);
  } catch { return null; }
}

class PriceEngine {
  constructor() {
    this._subscribers = new Map();
    this._nextId = 0;
    this._btcUsd = readBtcFromStorage();
    this._sourceCount = 0;
    this._forexRates = null;
    this._forexCacheTime = 0;
    this._timer = null;
    this._consecutiveFailures = 0;
    this._backoffInterval = 0;
    this._visibilityHandler = null;
  }

  getBtcUsd() {
    return this._btcUsd;
  }

  getForexRates() {
    return this._forexRates;
  }

  subscribe(callback, intervalMs = DEFAULT_INTERVAL) {
    const id = this._nextId++;
    this._subscribers.set(id, { callback, interval: intervalMs });

    if (this._subscribers.size === 1) {
      this._startPolling();
      this._setupVisibility();
    }

    if (this._btcUsd !== null || this._forexRates !== null) {
      this._notifyOne(id);
    }
    if (this._subscribers.size === 1) {
      this.refresh();
    }

    let removed = false;
    return () => {
      if (removed) return;
      removed = true;
      this._subscribers.delete(id);
      if (this._subscribers.size === 0) {
        this._stopPolling();
        this._teardownVisibility();
      }
    };
  }

  async refresh() {
    await this._fetchAll();
    this._notifyAll();
  }

  async _fetchAll() {
    const [btcUsd, forexRates] = await Promise.all([
      this._fetchBtcUsd(),
      this._fetchForexRates(),
    ]);

    if (btcUsd !== null) {
      this._btcUsd = btcUsd;
      writeBtcToStorage(btcUsd);
      this._consecutiveFailures = 0;
      this._backoffInterval = 0;
    } else {
      this._consecutiveFailures++;
      this._backoffInterval = Math.min(
        DEFAULT_INTERVAL * Math.pow(2, this._consecutiveFailures),
        MAX_BACKOFF
      );
    }

    if (forexRates !== null) {
      this._forexRates = forexRates;
    }
  }

  async _fetchBtcUsd() {
    const results = await Promise.allSettled([
      fetchBinance(),
      fetchCoinbase(),
      fetchKraken(),
    ]);
    const prices = results.map((r) =>
      r.status === 'fulfilled' ? r.value : null
    );
    this._sourceCount = prices.filter((p) => p !== null).length;
    return computeMedian(prices, this._btcUsd);
  }

  async _fetchForexRates() {
    if (
      this._forexRates &&
      Date.now() - this._forexCacheTime < FOREX_MEMORY_TTL
    ) {
      return this._forexRates;
    }

    const stored = readForexFromStorage();
    if (stored) {
      this._forexCacheTime = Date.now();
      return stored;
    }

    let rates = await fetchForexPrimary();
    if (!rates) {
      rates = await fetchForexFallback();
    }
    if (!rates) {
      return HARDCODED_FOREX;
    }

    this._forexCacheTime = Date.now();
    writeForexToStorage(rates);
    return rates;
  }

  _data() {
    return { btcUsd: this._btcUsd, forexRates: this._forexRates, sourceCount: this._sourceCount, timestamp: Date.now() };
  }

  _notifyAll() {
    const d = this._data();
    const broken = [];
    for (const [id, sub] of this._subscribers) {
      try { sub.callback(d); } catch { broken.push(id); }
    }
    for (const id of broken) this._subscribers.delete(id);
  }

  _notifyOne(id) {
    const sub = this._subscribers.get(id);
    if (!sub) return;
    try { sub.callback(this._data()); } catch { this._subscribers.delete(id); }
  }

  _getEffectiveInterval() {
    let min = DEFAULT_INTERVAL;
    for (const sub of this._subscribers.values()) {
      if (sub.interval < min) min = sub.interval;
    }
    return Math.max(min, this._backoffInterval || min);
  }

  _startPolling() {
    this._stopPolling();
    const tick = async () => {
      await this._fetchAll();
      this._notifyAll();
      this._timer = setTimeout(tick, this._getEffectiveInterval());
    };
    this._timer = setTimeout(tick, this._getEffectiveInterval());
  }

  _stopPolling() {
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }
  }

  _setupVisibility() {
    this._visibilityHandler = async () => {
      if (document.hidden) {
        this._stopPolling();
      } else {
        await this.refresh();
        this._startPolling();
      }
    };
    document.addEventListener('visibilitychange', this._visibilityHandler);
  }

  _teardownVisibility() {
    if (this._visibilityHandler) {
      document.removeEventListener('visibilitychange', this._visibilityHandler);
      this._visibilityHandler = null;
    }
  }
}

export const priceEngine = new PriceEngine();
