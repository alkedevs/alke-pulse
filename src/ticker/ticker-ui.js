export function renderTickerSkeleton(currencies) {
  const pills = currencies.map(() => '<span class="skeleton btc-pill-skeleton"></span>').join('');
  return `<div class="btc-ticker"><div class="skeleton btc-price-skeleton"></div><div class="skeleton btc-sats-skeleton"></div><div class="btc-currency-selector">${pills}</div></div>`;
}

export function renderTickerPrice(state) {
  const pills = state.currencies.map((c) =>
    `<button class="btc-pill" role="tab" aria-selected="${c === state.activeCurrency ? 'true' : 'false'}" data-currency="${c}">${c}</button>`
  ).join('');
  const sats = state.showSats ? `<div class="btc-sats-display">${state.satsDisplay}</div>` : '';
  const dot = `<span class="btc-source-dot" data-sources="${state.sourceCount}" title="${state.sourceCount}/3 sources"></span>`;
  return `<div class="btc-ticker"><div class="btc-price-row"><div class="btc-price-display" aria-live="polite">${state.priceDisplay}</div>${dot}</div>${sats}<div class="btc-currency-selector" role="tablist">${pills}</div></div>`;
}

function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderTickerError(message) {
  return `<div class="btc-ticker"><div class="btc-error" role="alert">${esc(message)}</div></div>`;
}
