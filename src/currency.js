export const DEFAULT_CURRENCIES = ['USD', 'NGN', 'GHS', 'KES', 'ZAR'];

export function isValidCurrency(code) {
  return typeof code === 'string' && /^[A-Z]{3}$/.test(code);
}

export function isValidUnit(code) {
  return code === 'BTC' || code === 'SATS' || isValidCurrency(code);
}

// Module-level cached Intl.NumberFormat instances
const formatterCache = new Map();

function getFormatter(currency) {
  if (formatterCache.has(currency)) return formatterCache.get(currency);
  try {
    const fmt = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    formatterCache.set(currency, fmt);
    return fmt;
  } catch {
    return null;
  }
}

export function convertBtcToFiat(btcAmount, currency, btcUsd, forexRates) {
  if (!btcUsd || !forexRates) return null;
  const usdAmount = btcAmount * btcUsd;
  if (currency === 'USD') return usdAmount;
  const rate = forexRates[currency];
  if (!rate) return null;
  return usdAmount * rate;
}

export function convertFiatToBtc(fiatAmount, currency, btcUsd, forexRates) {
  if (!btcUsd || btcUsd === 0) return null;
  if (currency === 'USD') return fiatAmount / btcUsd;
  if (!forexRates) return null;
  const rate = forexRates[currency];
  if (!rate || rate === 0) return null;
  const usdAmount = fiatAmount / rate;
  return usdAmount / btcUsd;
}

export function btcToSats(btc) {
  return Math.round(btc * 1e8);
}

export function satsToBtc(sats) {
  return sats / 1e8;
}

export function fiatToSats(fiatAmount, currency, btcUsd, forexRates) {
  const btc = convertFiatToBtc(fiatAmount, currency, btcUsd, forexRates);
  if (btc === null) return null;
  return btcToSats(btc);
}

export function formatPrice(amount, currency) {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  const fmt = getFormatter(currency);
  if (fmt) return fmt.format(amount);
  return `${amount.toFixed(2)} ${currency}`;
}

export function formatBtc(amount) {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  return amount.toFixed(8);
}

export function formatSats(sats) {
  if (sats === null || sats === undefined || !Number.isFinite(sats)) return '—';
  return Math.round(sats).toLocaleString('en-US');
}
