
function __svLocaleText(key,values,source){var l=globalThis.SylvexLocale;return l?l.copy(key,values,source):String(source).replace(/\{([A-Za-z_][A-Za-z_0-9]*)\}/g,function(m,k){return values&&Object.prototype.hasOwnProperty.call(values,k)?String(values[k]):m;});}

function __svLocaleAssign(node,property,read){var l=globalThis.SylvexLocale;if(l&&l.assign)return l.assign(node,property,read);var value=read();node[property]=value;return value;}
// The former PayPal-only page must not follow hosted payment links or create orders.
(function () {
  function initPayments() {
    const grid = document.getElementById('paymentGrid');
    if (grid) __svLocaleAssign(grid,"textContent",()=>(__svLocaleText("ui.33310e3bbeee5273",null,"PayPal больше не используется. Откройте магазин в SYLVEX для оплаты.")));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initPayments);
  else initPayments();
})();
