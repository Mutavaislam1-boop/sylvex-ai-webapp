/* Compatibility boundary for existing SYLVEX tool components. */
(function () {
  'use strict';
  var locale = window.SylvexLocale;
  if (!locale) throw new Error('SYLVEX locale runtime was not loaded');
  var S = window.SYLVEX = window.SYLVEX || {};
  S.I18N = locale.messages;
  S.LANG_META = {};
  locale.languages.forEach(function (code) {
    var info = locale.meta[code];
    S.LANG_META[code] = {code:code,name:info.name,dir:info.direction,flag:code === 'zh-CN' ? 'ZH' : code.toUpperCase()};
  });
  S.getLang = locale.get;
  S.setLang = locale.set;
  function applyLang(root) {
    // Existing controllers use this entry point for their first render.
    if (typeof S.renderDynamic === 'function') S.renderDynamic();
    locale.apply(root);
  }
  S.applyLang = applyLang;
  window.t = locale.t;
  window.setLang = locale.set;
  window.applyLang = applyLang;
})();
