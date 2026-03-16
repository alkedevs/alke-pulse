function opts(units, sel) {
  return units.map((u) => `<option value="${u}"${u === sel ? ' selected' : ''}>${u}</option>`).join('');
}

export function renderConverterSkeleton() {
  return `<div class="alke-converter"><div class="alke-input-group"><div class="skeleton alke-skeleton-input"></div></div><div class="alke-input-group"><div class="skeleton alke-skeleton-input"></div></div><div class="skeleton alke-skeleton-result"></div></div>`;
}

export function renderConverter(state) {
  const satsLine = state.showSats && state.satsEquivalent !== null
    ? `<div class="alke-sats-result">${state.satsDisplay}</div>` : '';

  return `<div class="alke-converter"><div class="alke-input-group"><label>From</label><div class="alke-input-row"><input type="number" class="alke-input" value="${state.amount}" min="0" step="any" inputmode="decimal"><select class="alke-select alke-from-select">${opts(state.units, state.from)}</select></div></div><div class="alke-swap-row"><button class="alke-swap-btn" aria-label="Swap currencies">\u21C5</button></div><div class="alke-input-group"><label>To</label><div class="alke-input-row"><select class="alke-select alke-to-select">${opts(state.units, state.to)}</select></div></div><div class="alke-result" aria-live="polite">${state.resultDisplay}</div>${satsLine}</div>`;
}

function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderConverterError(message) {
  return `<div class="alke-converter"><div class="alke-error" role="alert">${esc(message)}</div></div>`;
}
