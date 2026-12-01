
function __svLocaleFormat(value,method,args){var l=globalThis.SylvexLocale;return l&&l.formatValue?l.formatValue(value,method,args):value[method].apply(value,["en"].concat(args.slice(1)));}

function __svLocaleText(key,values,source){var l=globalThis.SylvexLocale;return l?l.copy(key,values,source):String(source).replace(/\{([A-Za-z_][A-Za-z_0-9]*)\}/g,function(m,k){return values&&Object.prototype.hasOwnProperty.call(values,k)?String(values[k]):m;});}
/* SYLVEX paywall: the window that explains why a generation did not start
   when the account has no subscription or not enough credits.

   One file for the website and both Mini Apps - keep it byte-identical in
   sylvex-website/js/paywall.js and sylvex-ai-webapp/webapp/js/paywall.js.

   It watches the app's own POST requests to the SYLVEX API. Only a refusal
   the server marks for it opens the window:
     403 + subscription_required            -> "start" (no credits either)
                                               or "subscription" (credits, no plan)
     402 + paywall / insufficient_balance   -> "balance" (not enough for this one)
   Any other refusal is left to the app's own error message. Access rules
   and prices stay where they are: the plans are the Store's own
   (js/store-cards.js), the packages the host's, and a plan or a package
   goes straight to that product's checkout through the host (onPlan /
   onPack), never through the Store's listing first.

   Before a purchase it remembers where the person was (the page and what
   the hosts' capture functions return: the section, the references, the
   files, the prompt, the settings). After a successful payment the host
   brings that back - the same page and section, filled in as it was; the
   generation itself is never started again on its own.

     SylvexPaywall.configure({ lang, price(plan), packs() -> [{ id, credits, price }],
                               onPlan(planId) -> Promise?, onPack(packId) -> Promise?,
                               onCredits(), storeCardsSrc, capture() })
     SylvexPaywall.show(kind, { required, balance })   kind: start | subscription | balance | packs
     SylvexPaywall.classify(status, body)  -> { kind, required, balance } | null
     SylvexPaywall.addCapture(fn)          a page's own state to bring back
     SylvexPaywall.onReturn(fn)            fn(data) brings it back
     SylvexPaywall.remember()              save the return point now (a purchase started elsewhere)
     SylvexPaywall.completeReturn()        after a payment on this page: deliver it
     SylvexPaywall.markPaid()              after a payment elsewhere (the Store): mark it for its page
     SylvexPaywall.landReturn()            on a page load: deliver a paid return meant for this page
*/
(function (root) {
  'use strict';
  if (root.SylvexPaywall) return;

  var TEXT = {
    en: {
      get eyebrow(){return __svLocaleText("ui.4aab61e2b8a7b57a",null,"SYLVEX");}, get close(){return __svLocaleText("close",null,"Close");},
      get start_title(){return __svLocaleText("payment.start_title",null,"Start creating with SYLVEX");},
      get start_text(){return __svLocaleText("payment.start_text",null,"Choose a plan that suits you and get credits to generate images, video and other AI content.");},
      get subscription_title(){return __svLocaleText("payment.subscription_title",null,"This needs a subscription");},
      get subscription_text(){return __svLocaleText("payment.subscription_text",null,"Generations in Pro Studio, Grid, Edit and the tools run with an active subscription. Your credits stay on your balance - choose a plan to continue.");},
      get balance_title(){return __svLocaleText("payment.insufficient",null,"Not enough credits");},
      get balance_text(){return __svLocaleText("payment.balance_text",null,"This generation needs {required} ⚡ and your balance is {balance} ⚡. Top up your credits and run it right away.");},
      get balance_text_plain(){return __svLocaleText("payment.balance_plain",null,"Your balance does not cover this generation. Top up your credits and run it right away.");},
      get per_month(){return __svLocaleText("nav.per_month",null,"/ month");}, get credits(){return __svLocaleText("payment.monthly_credits",null,"{n} ⚡ every month");}, get examples(){return __svLocaleText("payment.examples",null,"≈ {photo} images or {video} videos");},
      get tools(){return __svLocaleText("payment.all_tools",null,"Pro Studio, Grid, Edit and every tool");}, get choose(){return __svLocaleText("nav.subscribe",null,"Subscribe");}, get popular(){return __svLocaleText("popular",null,"Popular");},
      get credits_link(){return __svLocaleText("payment.credits_link",null,"Only need credits? Buy a credit package");}, get top_up(){return __svLocaleText("payment.topup",null,"Top up credits");}, get plans_link(){return __svLocaleText("payment.plans",null,"See plans");},
      get need(){return __svLocaleText("copy.needed",null,"Needed");}, get have(){return __svLocaleText("payment.your_balance",null,"On your balance");}, get loading(){return __svLocaleText("payment.loading_plans",null,"Loading plans…");},
      get packs_title(){return __svLocaleText("payment.topup",null,"Top up credits");}, get packs_text(){return __svLocaleText("payment.packs_text",null,"Credits never expire and work for every generation. Pick a package to go to checkout.");},
      get buy(){return __svLocaleText("buy",null,"Buy");}, get back_to_plans(){return __svLocaleText("payment.back_plans",null,"Back to plans");}, get no_packs(){return __svLocaleText("payment.no_packs",null,"Credit packages are not available right now.");},
      get busy(){return __svLocaleText("payment.opening",null,"Opening checkout…");}, get failed(){return __svLocaleText("payment.checkout_failed",null,"Checkout could not be opened. Please try again.");},
    },
    ru: {
      get eyebrow(){return __svLocaleText("ui.4aab61e2b8a7b57a",null,"SYLVEX");}, get close(){return __svLocaleText("close",null,"Close");},
      get start_title(){return __svLocaleText("payment.start_title",null,"Start creating with SYLVEX");},
      get start_text(){return __svLocaleText("payment.start_text",null,"Choose a plan that suits you and get credits to generate images, video and other AI content.");},
      get subscription_title(){return __svLocaleText("payment.subscription_title",null,"This needs a subscription");},
      get subscription_text(){return __svLocaleText("payment.subscription_text",null,"Generations in Pro Studio, Grid, Edit and the tools run with an active subscription. Your credits stay on your balance - choose a plan to continue.");},
      get balance_title(){return __svLocaleText("payment.insufficient",null,"Not enough credits");},
      get balance_text(){return __svLocaleText("payment.balance_text",null,"This generation needs {required} ⚡ and your balance is {balance} ⚡. Top up your credits and run it right away.");},
      get balance_text_plain(){return __svLocaleText("payment.balance_plain",null,"Your balance does not cover this generation. Top up your credits and run it right away.");},
      get per_month(){return __svLocaleText("nav.per_month",null,"/ month");}, get credits(){return __svLocaleText("payment.monthly_credits",null,"{n} ⚡ every month");}, get examples(){return __svLocaleText("payment.examples",null,"≈ {photo} images or {video} videos");},
      get tools(){return __svLocaleText("payment.all_tools",null,"Pro Studio, Grid, Edit and every tool");}, get choose(){return __svLocaleText("nav.subscribe",null,"Subscribe");}, get popular(){return __svLocaleText("popular",null,"Popular");},
      get credits_link(){return __svLocaleText("payment.credits_link",null,"Only need credits? Buy a credit package");}, get top_up(){return __svLocaleText("payment.topup",null,"Top up credits");}, get plans_link(){return __svLocaleText("payment.plans",null,"See plans");},
      get need(){return __svLocaleText("copy.needed",null,"Needed");}, get have(){return __svLocaleText("payment.your_balance",null,"On your balance");}, get loading(){return __svLocaleText("payment.loading_plans",null,"Loading plans…");},
      get packs_title(){return __svLocaleText("payment.topup",null,"Top up credits");}, get packs_text(){return __svLocaleText("payment.packs_text",null,"Credits never expire and work for every generation. Pick a package to go to checkout.");},
      get buy(){return __svLocaleText("buy",null,"Buy");}, get back_to_plans(){return __svLocaleText("payment.back_plans",null,"Back to plans");}, get no_packs(){return __svLocaleText("payment.no_packs",null,"Credit packages are not available right now.");},
      get busy(){return __svLocaleText("payment.opening",null,"Opening checkout…");}, get failed(){return __svLocaleText("payment.checkout_failed",null,"Checkout could not be opened. Please try again.");},
    },
  };
  // The three plans the window offers (the Store keeps the full list).
  var OFFERED = ['starter', 'pro', 'max'];

  var host = { lang: 'en', price: null, packs: null, onPlan: null, onPack: null, onCredits: null, storeCardsSrc: '', capture: null };
  var captures = [];
  var returnHandlers = [];
  var RETURN_KEY = 'sylvex-purchase-return-v1';
  var RETURN_TTL = 3 * 60 * 60 * 1000;
  var node = null;
  var current = null;
  var lastShown = 0;
  var cardsLoading = null;

  function lang() {
    var value = typeof host.lang === 'function' ? host.lang() : host.lang;
    return TEXT[value] ? value : 'en';
  }
  function say(key, vars) {
    var text = TEXT[lang()][key] || TEXT.en[key] || key;
    Object.keys(vars || {}).forEach(function (k) { text = text.split('{' + k + '}').join(String(vars[k])); });
    return text;
  }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function num(value) {
    var n = Number(value);
    return isFinite(n) ? n : 0;
  }
  function fmt(n) {
    try { return __svLocaleFormat(Number(n),"toLocaleString",[root.SylvexLocale ? root.SylvexLocale.get() : (lang() === 'ru' ? 'ru-RU' : 'en-US')]); } catch (_) { return String(n); }
  }

  // ---------------------------------------------------------- the refusal
  function classify(status, body) {
    body = body && typeof body === 'object' ? body : {};
    var code = String(body.error || '');
    var subscription = body.subscription_required === true || code === 'subscription_required' || code === 'prostudio_subscription_required';
    if (status === 403 && subscription) {
      var balance = num(body.balance);
      return { kind: balance > 0 ? 'subscription' : 'start', balance: balance, required: 0 };
    }
    if (status === 402 && (body.paywall === true || body.insufficient_balance === true)) {
      return { kind: 'balance', required: num(body.required_credits), balance: num(body.balance) };
    }
    return null;
  }

  function requestInfo(input, init) {
    var method = (init && init.method) || (input && typeof input === 'object' && input.method) || 'GET';
    var url = typeof input === 'string' ? input : (input && input.url) || String(input || '');
    return { method: String(method).toUpperCase(), url: String(url) };
  }

  function watch() {
    if (typeof root.fetch !== 'function' || root.fetch.__sxPaywall) return;
    var original = root.fetch;
    var wrapped = function (input, init) {
      var pending = original.apply(this, arguments);
      var info;
      try { info = requestInfo(input, init); } catch (_) { return pending; }
      if (info.method !== 'POST' || !/\/api\//.test(info.url)) return pending;
      return pending.then(function (response) {
        if (response && (response.status === 402 || response.status === 403) && typeof response.clone === 'function') {
          try {
            response.clone().json().then(function (body) {
              var hit = classify(response.status, body);
              if (hit) api.show(hit.kind, hit);
            }, function () {});
          } catch (_) { /* a body that is not JSON is not ours */ }
        }
        return response;
      });
    };
    wrapped.__sxPaywall = true;
    root.fetch = wrapped;
  }

  // ---------------------------------------------------------- the plans
  function storeCards() {
    if (root.SylvexStoreCards) return Promise.resolve(root.SylvexStoreCards);
    if (!host.storeCardsSrc || typeof document === 'undefined') return Promise.resolve(null);
    if (!cardsLoading) {
      cardsLoading = new Promise(function (resolve) {
        var script = document.createElement('script');
        script.src = host.storeCardsSrc;
        script.async = true;
        script.onload = function () { resolve(root.SylvexStoreCards || null); };
        script.onerror = function () { cardsLoading = null; resolve(null); };
        document.head.appendChild(script);
      });
    }
    return cardsLoading;
  }

  function priceOf(plan) {
    var custom = typeof host.price === 'function' ? host.price(plan) : null;
    return custom || ('$' + fmt(plan.monthlyUsd));
  }

  function exampleCost(cards, key) {
    var row = (cards.EXAMPLES || []).filter(function (e) { return e.key === key; })[0];
    return row ? num(row.cost) : 0;
  }

  function planCard(cards, plan) {
    var credits = num(plan.monthlyCredits);
    var photo = exampleCost(cards, 'photo');
    var video = exampleCost(cards, 'video');
    var count = function (cost) { return cost ? (cards.exampleCount ? cards.exampleCount(credits, cost) : Math.floor(credits / cost)) : 0; };
    var perks = [say('credits', { n: fmt(credits) })];
    if (photo && video) perks.push(say('examples', { photo: fmt(count(photo)), video: fmt(count(video)) }));
    perks.push(say('tools'));
    return ("<article class=\"sxpw-plan"+(plan.popular ? ' is-popular' : '')+"\" data-sxpw-card=\""+(esc(plan.id))+"\">"+(plan.popular ? '<span class="sxpw-badge">' + esc(say('popular')) + '</span>' : '')+"<h3>"+(esc(plan.name))+"</h3><div class=\"sxpw-price\"><b>"+(esc(priceOf(plan)))+"</b><span>"+(esc(say('per_month')))+"</span></div><ul>"+(perks.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join(''))+"</ul><button type=\"button\" class=\"sxpw-cta\" data-sxpw-plan=\""+(esc(plan.id))+"\">"+(esc(say('choose')))+"</button></article>");
  }

  function fillPlans() {
    var holder = node && node.querySelector('[data-sxpw-plans-host]');
    if (!holder) return;
    storeCards().then(function (cards) {
      if (!node || !holder.isConnected) return;
      var plans = cards ? (cards.PLANS || []).filter(function (p) { return OFFERED.indexOf(p.id) !== -1; }) : [];
      holder.innerHTML = plans.length ? plans.map(function (p) { return planCard(cards, p); }).join('') : '';
      holder.classList.toggle('is-empty', !plans.length);
    });
  }

  // ---------------------------------------------------------- the window
  function body(kind, info) {
    if (kind === 'balance') {
      var known = info.required > 0;
      return ("<p class=\"sxpw-text\">"+(esc(known ? say('balance_text', { required: fmt(info.required), balance: fmt(info.balance) }) : say('balance_text_plain')))+"</p>"+(known ? ("<div class=\"sxpw-balance\"><div><span>"+(esc(say('need')))+"</span><b>"+(esc(fmt(info.required)))+" ⚡</b></div><div><span>"+(esc(say('have')))+"</span><b>"+(esc(fmt(info.balance)))+" ⚡</b></div></div>") : '')+"<div class=\"sxpw-actions\"><button type=\"button\" class=\"sxpw-primary\" data-sxpw-credits>"+(esc(say('top_up')))+"</button><button type=\"button\" class=\"sxpw-link\" data-sxpw-to-plans>"+(esc(say('plans_link')))+"</button></div>");
    }
    if (kind === 'packs') {
      return ("<p class=\"sxpw-text\">"+(esc(say('packs_text')))+"</p><div class=\"sxpw-packs\" data-sxpw-packs-host><div class=\"sxpw-loading\">"+(esc(say('loading')))+"</div></div><p class=\"sxpw-error\" data-sxpw-error hidden></p><button type=\"button\" class=\"sxpw-link\" data-sxpw-to-plans>"+(esc(say('back_to_plans')))+"</button>");
    }
    return ("<p class=\"sxpw-text\">"+(esc(say(kind + '_text')))+"</p><div class=\"sxpw-plans\" data-sxpw-plans-host><div class=\"sxpw-loading\">"+(esc(say('loading')))+"</div></div><p class=\"sxpw-error\" data-sxpw-error hidden></p><button type=\"button\" class=\"sxpw-link sxpw-credits-link\" data-sxpw-credits>"+(esc(say('credits_link')))+"</button>");
  }

  function render() {
    if (!node || !current) return;
    var kind = current.kind;
    node.querySelector('.sxpw-panel').innerHTML =
      ("<button type=\"button\" class=\"sxpw-x\" data-sxpw-close aria-label=\""+(esc(say('close')))+"\">×</button><span class=\"sxpw-eyebrow\">"+(esc(say('eyebrow')))+"</span><h2 id=\"sxpwTitle\">"+(esc(say(kind + '_title')))+"</h2>"+(body(kind, current))+"");
    node.querySelector('.sxpw-panel').dataset.kind = kind;
    if (kind === 'packs') fillPacks();
    else if (kind !== 'balance') fillPlans();
  }

  function fillPacks() {
    var holder = node && node.querySelector('[data-sxpw-packs-host]');
    if (!holder) return;
    Promise.resolve(typeof host.packs === 'function' ? host.packs() : []).then(function (packs) {
      if (!node || !holder.isConnected) return;
      packs = (packs || []).filter(function (p) { return p && p.id; });
      holder.innerHTML = packs.length ? packs.map(function (p) {
        return ("<article class=\"sxpw-pack\"><b>"+(esc(fmt(p.credits)))+" ⚡</b><span>"+(esc(p.price || ''))+"</span><button type=\"button\" class=\"sxpw-cta\" data-sxpw-pack=\""+(esc(p.id))+"\">"+(esc(say('buy')))+"</button></article>");
      }).join('') : '<div class="sxpw-loading">' + esc(say('no_packs')) + '</div>';
    }, function () {
      if (holder.isConnected) holder.innerHTML = '<div class="sxpw-loading">' + esc(say('no_packs')) + '</div>';
    });
  }

  // ---------------------------------------------------------- the return point
  function storage() {
    try { return root.localStorage || null; } catch (_) { return null; }
  }
  function here() {
    return typeof location === 'undefined' ? '' : location.pathname + location.search;
  }
  function captureState() {
    var data = {};
    captures.concat(host.capture ? [host.capture] : []).forEach(function (fn) {
      try { var part = fn(); if (part && typeof part === 'object') Object.keys(part).forEach(function (k) { data[k] = part[k]; }); } catch (_) { /* a page that cannot say keeps the rest */ }
    });
    return data;
  }
  function remember() {
    var entry = { at: Date.now(), path: here(), data: captureState(), paid: false };
    try { storage().setItem(RETURN_KEY, JSON.stringify(entry)); } catch (_) { /* private mode: no return point */ }
    return entry;
  }
  function peekReturn() {
    var entry = null;
    try { entry = JSON.parse(storage().getItem(RETURN_KEY) || 'null'); } catch (_) { entry = null; }
    if (entry && !(Date.now() - Number(entry.at) < RETURN_TTL)) { clearReturn(); entry = null; }
    return entry && typeof entry === 'object' ? entry : null;
  }
  function clearReturn() {
    try { storage().removeItem(RETURN_KEY); } catch (_) { /* nothing saved */ }
  }
  function deliver(entry) {
    returnHandlers.forEach(function (fn) { try { fn(entry.data || {}, entry); } catch (_) { /* one handler does not stop the others */ } });
  }
  // A payment finished on the page it started from (the Mini Apps).
  function completeReturn() {
    var entry = peekReturn();
    if (!entry) return null;
    clearReturn();
    deliver(entry);
    return entry;
  }
  // A payment finished on another page (the website's Store after Stripe):
  // the entry is kept, marked paid, for its own page to bring back.
  function markPaid() {
    var entry = peekReturn();
    if (!entry) return null;
    entry.paid = true;
    try { storage().setItem(RETURN_KEY, JSON.stringify(entry)); } catch (_) { /* nothing to mark */ }
    return entry;
  }
  function landReturn() {
    var entry = peekReturn();
    if (!entry || !entry.paid || entry.path !== here()) return null;
    clearReturn();
    deliver(entry);
    return entry;
  }

  // ---------------------------------------------------------- buying
  function setError(text) {
    var el = node && node.querySelector('[data-sxpw-error]');
    if (!el) return;
    el.textContent = text || '';
    el.hidden = !text;
  }
  function buy(fn, id, button) {
    if (typeof fn !== 'function') return;
    remember();
    setError('');
    var label = button ? button.textContent : '';
    if (button) { button.disabled = true; button.textContent = say('busy'); }
    var result;
    try { result = fn(id); } catch (error) { result = Promise.reject(error); }
    Promise.resolve(result).then(function () { close(); }, function (error) {
      if (button && button.isConnected) { button.disabled = false; button.textContent = label; }
      setError((error && error.message) || say('failed'));
    });
  }

  function ensureNode() {
    if (node) return node;
    node = document.createElement('div');
    node.className = 'sxpw';
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-modal', 'true');
    node.setAttribute('aria-labelledby', 'sxpwTitle');
    node.hidden = true;
    node.innerHTML = '<div class="sxpw-backdrop" data-sxpw-close></div><section class="sxpw-panel" tabindex="-1"></section>';
    node.addEventListener('click', onClick);
    document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && node && !node.hidden) close(); });
    document.body.appendChild(node);
    return node;
  }

  function onClick(event) {
    var target = event.target;
    if (target.closest('[data-sxpw-close]')) { close(); return; }
    var plan = target.closest('[data-sxpw-plan]');
    if (plan) { buy(host.onPlan, plan.getAttribute('data-sxpw-plan'), plan); return; }
    var pack = target.closest('[data-sxpw-pack]');
    if (pack) { buy(host.onPack, pack.getAttribute('data-sxpw-pack'), pack); return; }
    if (target.closest('[data-sxpw-credits]')) {
      // The packages right here; a host without them opens its own.
      if (typeof host.packs === 'function' && typeof host.onPack === 'function') {
        current = { kind: 'packs', balance: current ? current.balance : 0, required: 0 };
        render();
        return;
      }
      remember();
      close();
      if (typeof host.onCredits === 'function') host.onCredits();
      return;
    }
    if (target.closest('[data-sxpw-to-plans]')) {
      current = { kind: 'start', balance: current ? current.balance : 0, required: 0 };
      render();
    }
  }

  function show(kind, info) {
    // A page inside another page (the website's hidden Pro Studio frame)
    // opens the window in the page the person is looking at.
    try {
      if (root.top && root.top !== root && root.top.SylvexPaywall && root.top.SylvexPaywall !== api) {
        return root.top.SylvexPaywall.show(kind, info);
      }
    } catch (_) { /* another origin: show it here */ }
    if (typeof document === 'undefined' || !document.body) return;
    kind = kind === 'balance' || kind === 'subscription' || kind === 'packs' ? kind : 'start';
    info = info || {};
    // The same refusal from a retried request does not reopen it.
    var now = Date.now();
    if (node && !node.hidden && current && current.kind === kind && now - lastShown < 1500) return;
    lastShown = now;
    current = { kind: kind, required: num(info.required), balance: num(info.balance) };
    ensureNode();
    render();
    node.hidden = false;
    document.documentElement.classList.add('sxpw-open');
    var panel = node.querySelector('.sxpw-panel');
    try { panel.focus({ preventScroll: true }); } catch (_) { panel.focus(); }
  }

  function close() {
    if (!node) return;
    node.hidden = true;
    current = null;
    document.documentElement.classList.remove('sxpw-open');
  }

  function configure(options) {
    Object.keys(options || {}).forEach(function (key) { host[key] = options[key]; });
    if (node && current) render();
  }

  var api = {
    configure: configure, show: show, close: close, classify: classify,
    isOpen: function () { return !!(node && !node.hidden); },
    addCapture: function (fn) { if (typeof fn === 'function') captures.push(fn); },
    onReturn: function (fn) { if (typeof fn === 'function') returnHandlers.push(fn); },
    remember: remember, peekReturn: peekReturn, clearReturn: clearReturn,
    completeReturn: completeReturn, markPaid: markPaid, landReturn: landReturn,
  };
  root.SylvexPaywall = api;
  watch();
})(typeof window !== 'undefined' ? window : this);
