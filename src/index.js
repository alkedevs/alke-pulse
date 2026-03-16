import { BtcPrice } from './ticker/ticker.js';
import { AlkeConverter } from './converter/converter.js';
import { priceEngine } from './price-engine.js';

// Register custom elements with guards
if (!customElements.get('alke-btc-price')) {
  customElements.define('alke-btc-price', BtcPrice);
}
if (!customElements.get('alke-btc-converter')) {
  customElements.define('alke-btc-converter', AlkeConverter);
}

function autoInit() {
  // Auto-init .btc-ticker divs
  document.querySelectorAll('.btc-ticker').forEach((div) => {
    if (div.querySelector('alke-btc-price')) return;
    const component = document.createElement('alke-btc-price');
    Object.entries(div.dataset).forEach(([key, value]) => {
      const attr = key.replace(/([A-Z])/g, '-$1').toLowerCase();
      component.setAttribute(attr, value);
    });
    div.appendChild(component);
  });

  // Auto-init .alke-converter divs
  document.querySelectorAll('.alke-converter').forEach((div) => {
    if (div.querySelector('alke-btc-converter')) return;
    const component = document.createElement('alke-btc-converter');
    Object.entries(div.dataset).forEach(([key, value]) => {
      const attr = key.replace(/([A-Z])/g, '-$1').toLowerCase();
      component.setAttribute(attr, value);
    });
    div.appendChild(component);
  });
}

// Deferred initialization
function init() {
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(autoInit);
  } else {
    setTimeout(autoInit, 1);
  }
}

// Auto-run on load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

export { BtcPrice, AlkeConverter, priceEngine };

// Public init for SPA use
export { autoInit as init };
