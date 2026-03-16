function opts(units, sel) {
  return units.map((u) => `<option value="${u}"${u === sel ? ' selected' : ''}>${u}</option>`).join('');
}

export function renderConverterSkeleton() {
  return `<div class="alke-converter"><div class="skeleton alke-skeleton-field"></div><div class="alke-divider"><div class="skeleton alke-skeleton-divider"></div></div><div class="skeleton alke-skeleton-field"></div></div>`;
}

export function renderConverter(state) {
  const satsLine = state.showSats && state.satsEquivalent !== null
    ? `<div class="alke-sats-result">${state.satsDisplay}</div>` : '';

  return `<div class="alke-converter"><div class="alke-field"><input type="number" class="alke-input alke-from-input" value="${state.amount}" min="0" step="any" inputmode="decimal" placeholder="0"><select class="alke-select alke-from-select">${opts(state.fromUnits, state.from)}</select></div><div class="alke-divider"><button class="alke-swap-btn" aria-label="Swap currencies">\u21C5</button></div><div class="alke-field"><input type="text" class="alke-to-output" value="${state.resultDisplay}" readonly tabindex="-1" placeholder="\u2014"><select class="alke-select alke-to-select">${opts(state.toUnits, state.to)}</select></div>${satsLine}</div>`;
}

function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderConverterError(message) {
  return `<div class="alke-converter"><div class="alke-error" role="alert">${esc(message)}</div></div>`;
}
