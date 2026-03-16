import { sharedSheet } from '../shared-styles.js';
import { tickerSheet } from './ticker-styles.js';
import { renderTickerSkeleton, renderTickerPrice, renderTickerError } from './ticker-ui.js';
import { priceEngine } from '../price-engine.js';
import {
  SUPPORTED_CURRENCIES,
  convertBtcToFiat,
  fiatToSats,
  formatPrice,
  formatSats,
} from '../currency.js';

const DEFAULT_CURRENCY = 'USD';
const DEFAULT_CURRENCIES = ['USD', 'EUR', 'GBP'];
const DEFAULT_INTERVAL = 60_000;

function parseCurrencies(attr) {
  if (!attr) return DEFAULT_CURRENCIES;
  const list = attr
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((c) => SUPPORTED_CURRENCIES.includes(c));
  return list.length > 0 ? list : DEFAULT_CURRENCIES;
}

export class BtcPrice extends HTMLElement {
  static get observedAttributes() {
    return ['currency', 'theme', 'currencies', 'show-sats', 'refresh-interval'];
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.adoptedStyleSheets = [sharedSheet, tickerSheet];
    this._container = document.createElement('div');
    this.shadowRoot.appendChild(this._container);
    this._unsubscribe = null;
    this._activeCurrency = DEFAULT_CURRENCY;
    this._currencies = DEFAULT_CURRENCIES;
    this._showSats = false;
    this._interval = DEFAULT_INTERVAL;
    this._lastData = null;
    this._clickBound = false;
  }

  connectedCallback() {
    this._activeCurrency = this._validateCurrency(
      this.getAttribute('currency'),
      DEFAULT_CURRENCY
    );
    this._currencies = parseCurrencies(this.getAttribute('currencies'));
    this._showSats = this.hasAttribute('show-sats');
    this._interval = this._parseInterval(this.getAttribute('refresh-interval'));

    if (!this._currencies.includes(this._activeCurrency)) {
      this._currencies = [this._activeCurrency, ...this._currencies];
    }

    this._container.innerHTML = renderTickerSkeleton(this._currencies);

    if (!this._clickBound) {
      this._clickBound = true;
      this._container.addEventListener('click', (e) => {
        const pill = e.target.closest('[data-currency]');
        if (!pill) return;
        const currency = pill.getAttribute('data-currency');
        if (SUPPORTED_CURRENCIES.includes(currency)) {
          this._activeCurrency = currency;
          this._render();
        }
      });
    }

    this._unsubscribe = priceEngine.subscribe((data) => {
      this._lastData = data;
      this._render();
    }, this._interval);
  }

  disconnectedCallback() {
    if (this._unsubscribe) {
      this._unsubscribe();
      this._unsubscribe = null;
    }
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal) return;

    switch (name) {
      case 'currency': {
        const c = this._validateCurrency(newVal, this._activeCurrency);
        this._activeCurrency = c;
        break;
      }
      case 'currencies':
        this._currencies = parseCurrencies(newVal);
        if (!this._currencies.includes(this._activeCurrency)) {
          this._currencies = [this._activeCurrency, ...this._currencies];
        }
        break;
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
              this._lastData = data;
              this._render();
            }, this._interval);
          }
        }
        break;
      }
    }

    if (this._lastData) this._render();
  }

  get price() {
    if (!this._lastData || !this._lastData.btcUsd) return null;
    return convertBtcToFiat(
      1,
      this._activeCurrency,
      this._lastData.btcUsd,
      this._lastData.forexRates
    );
  }

  refresh() {
    return priceEngine.refresh();
  }

  _render() {
    const data = this._lastData;
    if (!data || !data.btcUsd) {
      if (!this._lastData) return;
      this._container.innerHTML = renderTickerError(
        'Unable to fetch Bitcoin price'
      );
      return;
    }

    const fiatPrice = convertBtcToFiat(
      1,
      this._activeCurrency,
      data.btcUsd,
      data.forexRates
    );

    const satsPerUnit = fiatToSats(1, this._activeCurrency, data.btcUsd, data.forexRates);

    this._container.innerHTML = renderTickerPrice({
      priceDisplay: fiatPrice !== null ? formatPrice(fiatPrice, this._activeCurrency) : '\u2014',
      satsDisplay: satsPerUnit !== null ? `1 ${this._activeCurrency} = ${formatSats(satsPerUnit)} sats` : '',
      activeCurrency: this._activeCurrency,
      currencies: this._currencies,
      showSats: this._showSats,
      sourceCount: data.sourceCount || 0,
    });
  }

  _validateCurrency(val, fallback) {
    if (!val) return fallback;
    const upper = val.toUpperCase();
    return SUPPORTED_CURRENCIES.includes(upper) ? upper : fallback;
  }

  _parseInterval(val) {
    if (!val) return DEFAULT_INTERVAL;
    const n = parseInt(val, 10);
    return Number.isFinite(n) && n >= 10000 ? n : DEFAULT_INTERVAL;
  }
}
