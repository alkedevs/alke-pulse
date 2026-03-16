import { sharedSheet } from '../shared-styles.js';
import { converterSheet } from './converter-styles.js';
import { renderConverterSkeleton, renderConverter } from './converter-ui.js';
import { priceEngine } from '../price-engine.js';
import {
  ALL_UNITS,
  SUPPORTED_CURRENCIES,
  convertBtcToFiat,
  convertFiatToBtc,
  btcToSats,
  satsToBtc,
  fiatToSats,
  formatPrice,
  formatBtc,
  formatSats,
} from '../currency.js';

const DEFAULT_FROM = 'BTC';
const DEFAULT_TO = 'USD';
const DEFAULT_CURRENCIES = ['USD', 'EUR', 'GBP'];
const DEFAULT_INTERVAL = 60_000;
const DEBOUNCE_MS = 150;

function parseCurrencies(attr) {
  if (!attr) return DEFAULT_CURRENCIES;
  const list = attr
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((c) => SUPPORTED_CURRENCIES.includes(c));
  return list.length > 0 ? list : DEFAULT_CURRENCIES;
}

function validateUnit(val, fallback) {
  if (!val) return fallback;
  const upper = val.toUpperCase();
  return ALL_UNITS.includes(upper) ? upper : fallback;
}

export class AlkeConverter extends HTMLElement {
  static get observedAttributes() {
    return ['default-from', 'default-to', 'theme', 'currencies', 'show-sats', 'refresh-interval'];
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.adoptedStyleSheets = [sharedSheet, converterSheet];
    this._container = document.createElement('div');
    this.shadowRoot.appendChild(this._container);
    this._unsubscribe = null;
    this._debounceTimer = null;
    this._from = DEFAULT_FROM;
    this._to = DEFAULT_TO;
    this._currencies = DEFAULT_CURRENCIES;
    this._showSats = false;
    this._interval = DEFAULT_INTERVAL;
    this._btcUsd = null;
    this._forexRates = null;
    this._initialized = false;
    this._eventsBound = false;

    this._inputEl = null;
    this._fromSelect = null;
    this._toSelect = null;
    this._resultEl = null;
    this._satsEl = null;
  }

  connectedCallback() {
    this._from = validateUnit(this.getAttribute('default-from'), DEFAULT_FROM);
    this._to = validateUnit(this.getAttribute('default-to'), DEFAULT_TO);
    this._currencies = parseCurrencies(this.getAttribute('currencies'));
    this._showSats = this.hasAttribute('show-sats');
    this._interval = this._parseInterval(this.getAttribute('refresh-interval'));

    this._container.innerHTML = renderConverterSkeleton();

    this._unsubscribe = priceEngine.subscribe((data) => {
      this._btcUsd = data.btcUsd;
      this._forexRates = data.forexRates;

      if (!this._initialized && data.btcUsd) {
        this._renderFull();
        this._initialized = true;
      } else if (this._initialized) {
        this._updateResult();
      }
    }, this._interval);
  }

  disconnectedCallback() {
    if (this._unsubscribe) {
      this._unsubscribe();
      this._unsubscribe = null;
    }
    if (this._debounceTimer) {
      clearTimeout(this._debounceTimer);
      this._debounceTimer = null;
    }
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal) return;

    switch (name) {
      case 'default-from':
        this._from = validateUnit(newVal, this._from);
        break;
      case 'default-to':
        this._to = validateUnit(newVal, this._to);
        break;
      case 'currencies':
        this._currencies = parseCurrencies(newVal);
        if (this._initialized) this._renderFull();
        return;
      case 'show-sats':
        this._showSats = this.hasAttribute('show-sats');
        break;
      case 'refresh-interval': {
        const newInterval = this._parseInterval(newVal);
        if (newInterval !== this._interval) {
          this._interval = newInterval;
          if (this._unsubscribe) {
            this._unsubscribe();
            this._unsubscribe = priceEngine.subscribe((data) => {
              this._btcUsd = data.btcUsd;
              this._forexRates = data.forexRates;
              if (this._initialized) this._updateResult();
            }, this._interval);
          }
        }
        break;
      }
    }

    if (this._initialized) this._updateResult();
  }

  convert(amount, from, to) {
    from = validateUnit(from, 'BTC');
    to = validateUnit(to, 'USD');
    return this._calculate(amount, from, to);
  }

  _bindEvents() {
    if (this._eventsBound) return;
    this._eventsBound = true;

    this._container.addEventListener('input', (e) => {
      if (e.target.matches('.alke-input')) {
        if (this._debounceTimer) clearTimeout(this._debounceTimer);
        this._debounceTimer = setTimeout(() => this._updateResult(), DEBOUNCE_MS);
      }
    });

    this._container.addEventListener('change', (e) => {
      if (e.target.matches('.alke-select')) {
        this._updateResult();
      }
    });

    this._container.addEventListener('click', (e) => {
      if (e.target.closest('.alke-swap-btn')) {
        this._swap();
      }
    });
  }

  _renderFull() {
    const hadFocus = this.shadowRoot.activeElement === this._inputEl;
    const amount = this._inputEl ? parseFloat(this._inputEl.value) || 1 : 1;

    // Sync from/to from DOM if available (preserves user selection across re-renders)
    if (this._fromSelect) this._from = this._fromSelect.value;
    if (this._toSelect) this._to = this._toSelect.value;

    const result = this._calculate(amount, this._from, this._to);
    const satsEquiv = this._getSatsEquivalent(amount, this._from);
    const units = ['BTC', 'SATS', ...this._currencies];

    this._container.innerHTML = renderConverter({
      amount,
      from: this._from,
      to: this._to,
      resultDisplay: this._formatResult(result, this._to),
      satsEquivalent: satsEquiv,
      satsDisplay: satsEquiv !== null ? `\u2248 ${formatSats(satsEquiv)} sats` : '',
      units,
      showSats: this._showSats,
    });

    this._inputEl = this._container.querySelector('.alke-input');
    this._fromSelect = this._container.querySelector('.alke-from-select');
    this._toSelect = this._container.querySelector('.alke-to-select');
    this._resultEl = this._container.querySelector('.alke-result');
    this._satsEl = this._container.querySelector('.alke-sats-result');

    this._bindEvents();

    if (hadFocus && this._inputEl) {
      this._inputEl.focus();
    }
  }

  _updateResult() {
    if (!this._inputEl || !this._fromSelect || !this._toSelect || !this._resultEl) return;

    const amount = parseFloat(this._inputEl.value) || 0;
    this._from = this._fromSelect.value;
    this._to = this._toSelect.value;
    const result = this._calculate(amount, this._from, this._to);

    this._resultEl.textContent = this._formatResult(result, this._to);

    if (this._showSats && this._satsEl) {
      const satsEquiv = this._getSatsEquivalent(amount, this._from);
      this._satsEl.textContent =
        satsEquiv !== null ? `\u2248 ${formatSats(satsEquiv)} sats` : '';
    }
  }

  _swap() {
    if (!this._fromSelect || !this._toSelect) return;
    [this._from, this._to] = [this._to, this._from];
    this._fromSelect.value = this._from;
    this._toSelect.value = this._to;
    this._updateResult();
  }

  _calculate(amount, from, to) {
    if (!Number.isFinite(amount) || amount < 0) return null;
    if (amount === 0) return 0;
    if (!this._btcUsd) return null;

    const fromUpper = from.toUpperCase();
    const toUpper = to.toUpperCase();

    if (fromUpper === toUpper) return amount;

    let btcAmount;
    if (fromUpper === 'BTC') {
      btcAmount = amount;
    } else if (fromUpper === 'SATS') {
      btcAmount = satsToBtc(amount);
    } else {
      btcAmount = convertFiatToBtc(amount, fromUpper, this._btcUsd, this._forexRates);
      if (btcAmount === null) return null;
    }

    if (toUpper === 'BTC') return btcAmount;
    if (toUpper === 'SATS') return btcToSats(btcAmount);
    return convertBtcToFiat(btcAmount, toUpper, this._btcUsd, this._forexRates);
  }

  _getSatsEquivalent(amount, from) {
    if (!this._btcUsd) return null;
    const fromUpper = from.toUpperCase();
    if (fromUpper === 'SATS') return amount;
    if (fromUpper === 'BTC') return btcToSats(amount);
    return fiatToSats(amount, fromUpper, this._btcUsd, this._forexRates);
  }

  _formatResult(result, to) {
    if (result === null) return '\u2014';
    const toUpper = to.toUpperCase();
    if (toUpper === 'BTC') return `${formatBtc(result)} BTC`;
    if (toUpper === 'SATS') return `${formatSats(result)} sats`;
    return formatPrice(result, toUpper);
  }

  _parseInterval(val) {
    if (!val) return DEFAULT_INTERVAL;
    const n = parseInt(val, 10);
    return Number.isFinite(n) && n >= 10000 ? n : DEFAULT_INTERVAL;
  }
}
