/* SYLVEX interface localization. Catalogs are bundled; no translation service. */
(function (global) {
  'use strict';
  function createRuntime(catalog, environment) {
    var env = environment || global;
    var doc = env.document;
    var meta = Object.create(null);
    catalog.languages.forEach(function (item) { meta[item.code] = item; });
    var codes = Object.keys(meta);
    var lower = Object.create(null);
    codes.forEach(function (code) { lower[code.toLowerCase()] = code; });
    var messages = catalog.messages;
    var storage = null;
    try { storage = env.localStorage; } catch (_) {}
    var language = 'en';
    var version = 0;
    var writeQueue = Promise.resolve();
    var syncing = null;
    var lastSync = 0;
    var lastError = '';
    var accountSeen = false;
    var renderedLanguage = null;
    var packPromises = Object.create(null);
    var dynamicValues = new WeakMap();
    var staticValues = new WeakMap();
    var liveBindings = new Set();
    var capturing = null;
    function capture(result, render) {
      if (capturing && typeof result === 'string' && result) capturing.push({text:result, render:render});
      return result;
    }
    function assign(node, property, read, isAttribute) {
      var previous = capturing, records = [];
      capturing = records;
      var result;
      try { result = read(); } finally { capturing = previous; }
      if (isAttribute) node.setAttribute(property, result); else node[property] = result;
      liveBindings.forEach(function (binding) { if (binding.node === node && binding.property === property) liveBindings.delete(binding); });
      // Retain only declared UI fields, never input values or user content.
      if (typeof result === 'string' && records.length) {
        var parts = [], cursor = 0, valid = true;
        records.forEach(function (record) {
          var at = result.indexOf(record.text, cursor);
          if (at < cursor || result.indexOf(record.text, at + record.text.length) !== -1) { valid = false; return; }
          parts.push(result.slice(cursor, at), record.render);
          cursor = at + record.text.length;
        });
        if (valid) {
          parts.push(result.slice(cursor));
          // Replacing a field replaces its previous binding.
          liveBindings.forEach(function (binding) { if (binding.node === node && binding.property === property) liveBindings.delete(binding); });
          liveBindings.add({node:node, property:property, parts:parts, last:result, attribute:!!isAttribute});
        }
      }
      return result;
    }
    function attribute(node,name,read) { assign(node,name,read,true); }
    function bound(node,property) {
      var found=false; liveBindings.forEach(function (b) { if (b.node===node && b.property===property) found=true; }); return found;
    }
    function refreshBindings() {
      liveBindings.forEach(function (binding) {
        if (binding.node.isConnected === false || (binding.attribute ? binding.node.getAttribute(binding.property) : binding.node[binding.property]) !== binding.last) { liveBindings.delete(binding); return; }
        var value = binding.parts.map(function (part) { return typeof part === 'function' ? part() : part; }).join('');
        if (value !== binding.last) { if (binding.attribute) binding.node.setAttribute(binding.property,value); else binding.node[binding.property] = value; }
        binding.last = value;
      });
    }
    function formatValue(value, method, args) {
      var snapshot = value instanceof Date ? new Date(value.getTime()) : value;
      var options = args.slice(1);
      function render() {
        var result = snapshot[method].apply(snapshot, [language].concat(options));
        if (method === 'toLocaleDateString' && /\bM\d{1,2}\b/.test(result) && catalog.dateFormats) {
          var opts = options[0] || {}, year = opts.year || '', month = opts.month || '', day = opts.day || '';
          if (!year && !month && !day) year = month = day = 'numeric';
          var row = catalog.dateFormats[language] && catalog.dateFormats[language][[year,month,day].join('|')];
          if (row) {
            var numeric = {year:'numeric',month:'numeric',day:'numeric'};
            if (opts.timeZone) numeric.timeZone = opts.timeZone;
            var fields = {};
            new Intl.DateTimeFormat('en-US',numeric).formatToParts(snapshot).forEach(function (p) { fields[p.type] = p.value; });
            fields.month = row.months[Number(fields.month)-1];
            if (year === '2-digit') fields.year = fields.year.slice(-2);
            if (day === '2-digit') fields.day = fields.day.padStart(2,'0');
            result = row.pattern.replace(/\{(year|month|day)\}/g,function (_,key) { return fields[key]; });
          }
        }
        return result;
      }
      return capture(render(), render);
    }
    function normalize(value, strict) {
      var key = typeof value === 'string' ? value.trim().toLowerCase().replace(/_/g, '-') : '';
      if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(key)) {
        if (strict) throw new Error('unsupported_language');
        return 'en';
      }
      var aliases = catalog.aliases || {};
      var code = lower[key] || aliases[key] || lower[key.split('-')[0]] || aliases[key.split('-')[0]];
      if (code && meta[code]) return code;
      if (strict) throw new Error('unsupported_language');
      return 'en';
    }
    function readStorage() {
      try { return storage && storage.getItem('sylvex-lang'); } catch (_) { return null; }
    }
    function store(code) {
      try { if (storage) storage.setItem('sylvex-lang', code); } catch (_) {}
    }
    language = normalize(readStorage());
    function t(key, values, source) {
      var translated = (messages[language] && messages[language][key]);
      var text = typeof translated === 'string' ? translated : (messages.en[key] || (catalog.sources && catalog.sources[key]) || source || key);
      if (!values) return text;
      return text.replace(/\{([A-Za-z_][A-Za-z_0-9]*)\}/g, function (match, name) {
        return Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match;
      });
    }
    function emit(name, detail) {
      if (env.dispatchEvent && env.CustomEvent) env.dispatchEvent(new env.CustomEvent(name, {detail: detail}));
    }
    function ensurePack(code) {
      if (messages[code] || !catalog.loadBase) return Promise.resolve();
      if (packPromises[code]) return packPromises[code];
      var path = catalog.loadBase + encodeURIComponent(code) + '.json?v=' + encodeURIComponent(catalog.version);
      packPromises[code] = env.fetch(path, {credentials:'omit', cache:'force-cache', headers:{Accept:'application/json'}})
        .then(function (response) {
          if (!response.ok) throw new Error('language_load_failed');
          return response.json();
        }).then(function (body) {
          if (!body || body.language !== code || body.version !== catalog.version || !body.messages || typeof body.messages !== 'object' || Array.isArray(body.messages)) throw new Error('language_load_failed');
          if (!Object.keys(body.messages).every(function (key) { return typeof body.messages[key] === 'string'; })) throw new Error('language_load_failed');
          messages[code] = body.messages;
        }).catch(function (error) { delete packPromises[code]; throw error; });
      return packPromises[code];
    }
    function each(root, selector, fn) {
      if (!root || !root.querySelectorAll) return;
      if (root.matches && root.matches(selector)) fn(root);
      Array.prototype.forEach.call(root.querySelectorAll(selector), fn);
    }
    function populate(root) {
      each(root, '[data-language-select], #setLang', function (select) {
        if (select.tagName !== 'SELECT') return;
        if (select.getAttribute('data-language-options') !== '14') {
          select.replaceChildren();
          codes.forEach(function (code) {
            var option = doc.createElement('option');
            option.value = code;
            option.textContent = meta[code].name;
            option.lang = code;
            option.dir = meta[code].direction;
            select.appendChild(option);
          });
          select.setAttribute('data-language-options', '14');
        }
        select.value = language;
        if (!select.__sylvexLocaleBound) {
          select.__sylvexLocaleBound = true;
          select.addEventListener('change', function () { set(select.value); });
        }
      });
      each(root, '.lang-pop', function (popup) {
        if (popup.getAttribute('data-language-options') !== '14') {
          popup.replaceChildren();
          codes.forEach(function (code) {
            var button = doc.createElement('button');
            button.type = 'button';
            button.dataset.lang = code;
            button.lang = code;
            button.dir = meta[code].direction;
            button.textContent = meta[code].name;
            button.addEventListener('click', function () { set(code); });
            popup.appendChild(button);
          });
          popup.setAttribute('data-language-options', '14');
        }
        Array.prototype.forEach.call(popup.querySelectorAll('button[data-lang]'), function (button) {
          var selected = button.dataset.lang === language;
          button.classList.toggle('sel', selected);
          button.setAttribute('aria-pressed', String(selected));
        });
      });
    }
    function apply(root) {
      if (!doc) return;
      root = root || doc;
      if (doc.documentElement) {
        doc.documentElement.lang = language;
        doc.documentElement.dir = meta[language].direction;
        doc.documentElement.dataset.lang = language;
      }
      populate(root);
      refreshBindings();
      // Approved document bodies keep their independently selected EN/RU
      // language. Interface direction must not relabel legal text Arabic.
      var article = doc.getElementById && doc.getElementById('document-content');
      var documentLanguage = doc.getElementById && doc.getElementById('document-language');
      if (article && documentLanguage) {
        article.lang = documentLanguage.value === 'ru' ? 'ru' : 'en';
        article.dir = 'ltr';
      }
      each(root, '[data-i18n]', function (node) {
        var value = t(node.getAttribute('data-i18n'));
        if (node.textContent !== value) node.textContent = value;
      });
      each(root, '[data-i18n-ph]', function (node) {
        if (bound(node,'placeholder')) return;
        var value = t(node.getAttribute('data-i18n-ph'));
        if (node.getAttribute('placeholder') !== value) node.setAttribute('placeholder', value);
      });
      // Compiled static text slots preserve icons, nested elements and event handlers.
      each(root, '[data-i18n-text]', function (node) {
        var slots;
        try { slots = JSON.parse(node.getAttribute('data-i18n-text')); } catch (_) { return; }
        Object.keys(slots).forEach(function (index) {
          var textNode = node.childNodes[Number(index)];
          if (!textNode || textNode.nodeType !== 3) return;
          var slot = slots[index];
          var value = typeof slot === 'string' ? t(slot) : String(slot.before || '') + t(slot.key) + String(slot.after || '');
          if (textNode.nodeValue !== value) textNode.nodeValue = value;
        });
      });
      each(root, '[data-i18n-attrs]', function (node) {
        var attrs;
        try { attrs = JSON.parse(node.getAttribute('data-i18n-attrs')); } catch (_) { return; }
        Object.keys(attrs).forEach(function (name) {
          if (!/^(title|placeholder|aria-label|alt)$/.test(name) || bound(node,name)) return;
          var value = t(attrs[name]);
          if (node.getAttribute(name) !== value) node.setAttribute(name, value);
        });
      });
      // Only compiler-proven static expressions receive these slots.
      // User names, prompts, model output and arbitrary DOM are excluded.
      each(root, '[data-i18n-lookup]', function (node) {
        var slots;
        try { slots = JSON.parse(node.getAttribute('data-i18n-lookup')); } catch (_) { return; }
        slots.forEach(function (index) {
          var textNode = node.childNodes[Number(index)];
          if (!textNode || textNode.nodeType !== 3) return;
          var raw = textNode.nodeValue, cached = staticValues.get(textNode);
          if (!cached || cached.last !== raw) {
            var key = keyFor(raw.trim());
            if (!key) return;
            cached = {key:key, before:raw.match(/^\s*/)[0], after:raw.match(/\s*$/)[0]};
          }
          var value = cached.before + t(cached.key) + cached.after;
          if (raw !== value) textNode.nodeValue = value;
          cached.last = value;
          staticValues.set(textNode,cached);
        });
      });
      each(root, '[data-i18n-dynamic]', function (node) {
        var slots;
        try { slots = JSON.parse(node.getAttribute('data-i18n-dynamic')); } catch (_) { return; }
        Object.keys(slots).forEach(function (index) {
          var textNode = node.childNodes[Number(index)], slot = slots[index];
          if (!textNode || textNode.nodeType !== 3 || !slot || typeof slot.source !== 'string' || !/^[A-Za-z_]\w*$/.test(slot.variable)) return;
          var cached = dynamicValues.get(textNode);
          if (!cached || cached.key !== slot.key || cached.last !== textNode.nodeValue) {
            var marker = '{' + slot.variable + '}', pieces = slot.source.split(marker);
            if (pieces.length !== 2) return;
            var raw = textNode.nodeValue;
            if (!raw.startsWith(pieces[0]) || !raw.endsWith(pieces[1]) || raw.length < pieces[0].length + pieces[1].length) return;
            cached = {key:slot.key, value:raw.slice(pieces[0].length, raw.length-pieces[1].length), last:raw};
          }
          var values = {}; values[slot.variable] = cached.value;
          var value = copy(slot.key, values, slot.source);
          if (textNode.nodeValue !== value) textNode.nodeValue = value;
          cached.last = value;
          dynamicValues.set(textNode,cached);
        });
      });
      var flag = doc.getElementById && doc.getElementById('langFlag');
      var label = doc.getElementById && doc.getElementById('langValue');
      var flagText = language === 'zh-CN' ? 'ZH' : language.toUpperCase();
      if (flag && flag.textContent !== flagText) flag.textContent = flagText;
      if (label && label.textContent !== meta[language].name) label.textContent = meta[language].name;
      each(root, '[data-language-status]', function (node) {
        var value = lastError ? t(lastError) : '';
        if (node.textContent !== value) node.textContent = value;
        node.hidden = !lastError;
      });
    }
    function local(code) {
      language = code;
      renderedLanguage = code;
      store(code);
      if (env.SYLVEX && typeof env.SYLVEX.renderDynamic === 'function') env.SYLVEX.renderDynamic();
      apply();
      emit('sylvex:languagechange', {lang: code, direction: meta[code].direction});
    }
    function apiUrl() {
      var node = doc && doc.querySelector && doc.querySelector('meta[name="sylvex-api-base"]');
      return String(node && node.content || '').replace(/\/$/, '') + '/api/account/language';
    }
    function request(method, code) {
      if (!env.fetch) return Promise.resolve(null);
      var options = {method: method, credentials: 'include', cache: 'no-store', headers: {Accept: 'application/json'}};
      if (code) {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify({language: code});
      }
      return env.fetch(apiUrl(), options).then(function (response) {
        if (response.status === 401) {
          var expired = accountSeen;
          accountSeen = false;
          if (method !== 'GET' && expired) throw new Error('language_unavailable');
          return null;
        }
        if (!response.ok) throw new Error('language_unavailable');
        return response.json().then(function (body) {
          if (!body || body.ok !== true) throw new Error('language_unavailable');
          accountSeen = true;
          return normalize(body.language, true);
        });
      });
    }
    function set(value, options) {
      var code;
      try { code = normalize(value, true); } catch (_) { return Promise.resolve({saved: false, error: 'unsupported_language'}); }
      options = options || {};
      var current = ++version;
      lastError = '';
      if (messages[code] || !catalog.loadBase) local(code);
      if (options.persist === false) return ensurePack(code).then(function () {
        if (current === version) local(code);
        return {saved: false, language: code};
      });
      // Serialize writes so rapid successive choices cannot reach the server out of order.
      writeQueue = writeQueue.catch(function () {}).then(function () {
        return ensurePack(code).then(function () {
          if (current === version) local(code);
          return request('POST', code);
        }).then(function (saved) {
          if (current === version && saved) local(saved);
          return {saved: !!saved, language: saved || code};
        }).catch(function () {
          if (current === version) {
            lastError = 'language_save_failed';
            apply();
            emit('sylvex:languageerror', {code: lastError});
          }
          return {saved: false, language: code, error: 'language_save_failed'};
        });
      });
      return writeQueue;
    }
    function sync(force) {
      if (syncing) return syncing;
      var now = Date.now();
      if (!force && now - lastSync < 1500) return Promise.resolve(language);
      var startedVersion = version;
      lastSync = now;
      syncing = writeQueue.catch(function () {}).then(function () { return request('GET'); })
        .then(function (saved) {
          if (saved && startedVersion === version) {
            return ensurePack(saved).then(function () {
              if (startedVersion === version) {
                lastError = '';
                if (saved !== language || renderedLanguage !== saved) local(saved);
                else apply();
              }
              return language;
            });
          }
          return language;
        }).catch(function () { return language; })
        .finally(function () { syncing = null; });
      return syncing;
    }
    function error(value) {
      if (typeof value !== 'string') return value;
      var key = catalog.errors && catalog.errors[value.trim()];
      return key ? copy(key, null, value) : value;
    }
    function staticCopy(value) {
      if (typeof value !== 'string') return value;
      var key = keyFor(value.trim());
      return key ? copy(key, null, value) : value;
    }
    function phrase(value, values) {
      var key = catalog.phrases && catalog.phrases[value];
      return key ? t(key, values) : value;
    }
    function copy(key, values, source) {
      var original = String(source || '');
      var before = original.match(/^\s*/)[0], after = original.match(/\s*$/)[0];
      var snapshot = values ? {} : values;
      if (values) Object.keys(values).forEach(function (name) { snapshot[name] = String(values[name]); });
      function render() { return before + t(key, snapshot, original.trim()) + after; }
      return capture(render(), render);
    }
    // Called only at declared interface-label boundaries. Never scan user
    // content, prompts or arbitrary DOM text for words to replace.
    function keyFor(value) {
      if (typeof value !== 'string') return null;
      var key = catalog.phrases && catalog.phrases[value];
      if (key) return key;
      var packs = Object.keys(messages);
      for (var i = 0; i < packs.length; i++) {
        var pack = messages[packs[i]], keys = Object.keys(pack);
        for (var j = 0; j < keys.length; j++) if (pack[keys[j]] === value) return keys[j];
      }
      return null;
    }
    function binding(value, index, attribute) {
      var key = keyFor(value);
      if (!key) return '';
      function escaped(text) {
        return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      }
      var result = '', slots = {};
      if (Number.isInteger(index) && index >= 0) {
        slots[index] = key;
        result += ' data-i18n-text="' + escaped(JSON.stringify(slots)) + '"';
      }
      if (/^(title|placeholder|aria-label|alt)$/.test(attribute || '')) {
        var attrs = {}; attrs[attribute] = key;
        result += ' data-i18n-attrs="' + escaped(JSON.stringify(attrs)) + '"';
      }
      return result;
    }
    var runtime = {languages: codes, meta: meta, messages: messages, normalize: normalize, t: t, phrase: phrase,
      keyFor: keyFor, binding: binding, copy: copy, error: error, staticCopy: staticCopy, assign: assign, attribute: attribute, formatValue: formatValue,
      get: function () { return language; }, set: set, apply: apply, sync: sync,
      number: function (value, options) { return new Intl.NumberFormat(language, options).format(value); },
      date: function (value, options) { return new Intl.DateTimeFormat(language, options).format(value); }};
    if (doc) {
      var boot = function () {
        apply();
        var storedVersion = version;
        ensurePack(language).then(function () { if (storedVersion === version && renderedLanguage !== language) local(language); }).catch(function () {});
        sync(true);
        if (env.MutationObserver && doc.body) {
          var scheduled = false;
          var observer = new env.MutationObserver(function (changes) {
            if (!changes.some(function (change) { return change.type === 'childList' && change.addedNodes.length; })) return;
            if (scheduled) return;
            scheduled = true;
            var run = function () { scheduled = false; apply(); };
            if (env.requestAnimationFrame) env.requestAnimationFrame(run);
            else env.setTimeout(run, 0);
          });
          observer.observe(doc.body, {childList: true, subtree: true});
        }
      };
      if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot, {once: true});
      else boot();
      if (env.addEventListener) {
        env.addEventListener('focus', function () { sync(); });
        env.addEventListener('pageshow', function () { sync(); });
        env.addEventListener('storage', function (event) {
          if (event.key === 'sylvex-lang' && event.newValue) {
            var code = normalize(event.newValue);
            if (code !== language) {
              var storageVersion = ++version;
              ensurePack(code).then(function () {
                if (storageVersion === version) local(code);
                sync(true);
              }).catch(function () {});
            } else sync(true);
          }
        });
        env.addEventListener('sylvex:user-ready', function () { sync(true); });
        env.addEventListener('sylvex:sessionchange', function () { sync(true); });
      }
      doc.addEventListener('visibilitychange', function () { if (!doc.hidden) sync(); });
      doc.addEventListener('sylvex:user-ready', function () { sync(true); });
    }
    return runtime;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = {createRuntime: createRuntime};
  if (global.document && global.SylvexLocaleCatalog && !global.SylvexLocale) {
    global.SylvexLocale = createRuntime(global.SylvexLocaleCatalog, global);
  }
})(typeof window !== 'undefined' ? window : globalThis);
