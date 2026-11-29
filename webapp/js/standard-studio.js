
function __svLocaleText(key,values,source){var l=globalThis.SylvexLocale;return l?l.copy(key,values,source):String(source).replace(/\{([A-Za-z_][A-Za-z_0-9]*)\}/g,function(m,k){return values&&Object.prototype.hasOwnProperty.call(values,k)?String(values[k]):m;});}
/* SYLVEX Pro Studio — mobile "Standard" interface.
   One file for the Mini App and the website - keep it byte-identical in
   sylvex-ai-webapp/webapp/js/standard-studio.js and
   sylvex-website/studio/js/standard-studio.js.

   On phones (≤767px) Pro Studio opens in Standard by default; "Pro" is the
   existing mobile interface, unchanged. Standard is built from scratch: its
   own header, mode row, chips, composer (one block: attachments, prompt,
   bottom bar), "Параметры" panel and "+" sheet. Pro Studio's own composer is
   hidden in Standard and only keeps the state: the prompt typed here is
   mirrored into #chatInput, and every button runs the existing Pro Studio
   function (directly, through SYLVEX.studioBridge, or by pressing the
   existing control). The composer rests on the on-screen keyboard by its
   own rule (Pro Studio pinned to the visualViewport), not by Pro's input
   window.
   Grid Mode and Edit are not available on phones in either interface. */
(function () {
  'use strict';

  var S = (window.SYLVEX = window.SYLVEX || {});
  var PHONE = window.matchMedia('(max-width: 767px)');
  var STORE_KEY = 'sylvex-studio-ui';
  var MODES = ['image', 'video', 'music', 'voice', 'text'];
  var MODE_LABELS = { image: 'Фото', video: 'Видео', music: 'Музыка', voice: 'Озвучка', text: 'Текст' };
  var TABS = [['history', 'История'], ['character', 'Персонажи'], ['object', 'Объекты'], ['style', 'Стили']];
  // The Mini App's Pro Studio speaks Russian, the website's English.
  var EN = document.documentElement.classList.contains('website-studio') ? {
    get 'Фото'(){return __svLocaleText("common.image",null,"Image");}, get 'Видео'(){return __svLocaleText("pill_video",null,"Video");}, get 'Музыка'(){return __svLocaleText("tool_music",null,"Music");}, get 'Озвучка'(){return __svLocaleText("pill_voice",null,"Voice");}, get 'Текст'(){return __svLocaleText("pill_text",null,"Text");},
    get 'История'(){return __svLocaleText("nav_history",null,"History");}, get 'Персонажи'(){return __svLocaleText("v.characters",null,"Characters");}, get 'Объекты'(){return __svLocaleText("tools.objects",null,"Objects");}, get 'Стили'(){return __svLocaleText("tools.styles",null,"Styles");},
    get 'Параметры'(){return __svLocaleText("ui.e68b36b17cbd9908",null,"Parameters");}, get 'Соотношение сторон'(){return __svLocaleText("tools.aspect_ratio",null,"Aspect ratio");}, get 'Разрешение'(){return __svLocaleText("resolution",null,"Resolution");}, get 'Количество'(){return __svLocaleText("tools.count",null,"Count");},
    get 'Продолжительность'(){return __svLocaleText("common.duration",null,"Duration");}, get 'Звук видео'(){return __svLocaleText("nav.video_audio",null,"Video sound");}, get 'Стиль'(){return __svLocaleText("tools.style",null,"Style");}, get 'Длительность'(){return __svLocaleText("common.duration",null,"Duration");},
    get 'Минуты'(){return __svLocaleText("v.minutes",null,"Minutes");}, get 'Секунды'(){return __svLocaleText("v.seconds",null,"Seconds");}, get 'Сохранить'(){return __svLocaleText("common.save",null,"Save");}, get 'максимум'(){return __svLocaleText("ui.9baf3a40312f3984",null,"max");}, get 'для'(){return __svLocaleText("ui.10c22bcf4c768b51",null,"for");}, get 'модели'(){return __svLocaleText("ui.36cc7e3d6f620075",null,"the model");},
    get 'Начальное изображение'(){return __svLocaleText("detail.start_image",null,"Start image");}, get 'Конечный образ'(){return __svLocaleText("tools.end_frame",null,"End frame");}, get 'Вокал'(){return __svLocaleText("copy.vocals",null,"Vocals");},
    get 'Референс'(){return __svLocaleText("tools.reference",null,"Reference");}, get 'Объект'(){return __svLocaleText("tools.object",null,"Object");}, get 'Персонаж'(){return __svLocaleText("tools.character",null,"Character");}, get 'Начало'(){return __svLocaleText("copy.start",null,"Start");}, get 'Конец'(){return __svLocaleText("copy.end",null,"End");}, get 'Файл'(){return __svLocaleText("copy.file",null,"File");},
    get 'Меню'(){return __svLocaleText("ui.99af6606ff9d6cd5",null,"Menu");}, get 'Домой'(){return __svLocaleText("nav_home",null,"Home");}, get 'Тема'(){return __svLocaleText("copy.theme",null,"Theme");}, get 'Добавить'(){return __svLocaleText("copy.add",null,"Add");}, get 'Закрыть'(){return __svLocaleText("close",null,"Close");}, get 'Назад'(){return __svLocaleText("common.back",null,"Back");}, get 'Убрать'(){return __svLocaleText("flow.remove",null,"Remove");},
    get 'Модель'(){return __svLocaleText("common.model",null,"Model");}, get 'Голосовой ввод'(){return __svLocaleText("edit.voice_input",null,"Voice input");}, get 'Отправить'(){return __svLocaleText("send",null,"Send");}, get 'Список голосов'(){return __svLocaleText("ui.ac3f62313ae1eba0",null,"Voice list");},
    get 'Настройки музыки'(){return __svLocaleText("editor.music_settings",null,"Music settings");}, get 'Меньше'(){return __svLocaleText("ui.ae5239ec63f28cd4",null,"Less");}, get 'Больше'(){return __svLocaleText("ui.d47d7cb0e4f8fd2b",null,"More");}, get 'Режим'(){return __svLocaleText("tools.mode",null,"Mode");}, get 'Интерфейс'(){return __svLocaleText("ui.c26b3ed4ce70e202",null,"Interface");},
  } : null;
  function t(text) {
    if (!EN) return text;
    if (EN[text]) return EN[text];
    var m = /^(Референс) (\d+)$/.exec(text);
    return m ? EN[m[1]] + ' ' + m[2] : text;
  }

  var I = {
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    home: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1v-8Z"/>',
    theme: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17Z" fill="currentColor"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    sliders: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>',
    list: '<path d="M4 7h13M4 11h13M4 15h8"/><circle cx="17" cy="17" r="2"/><path d="M19 17V10"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>',
    up: '<path d="M12 19V6M6.5 11.5 12 6l5.5 5.5"/>',
    chev: '<path d="m6 9 6 6 6-6"/>',
    back: '<path d="m15 6-6 6 6 6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    ratio: '<rect x="3" y="7" width="18" height="10" rx="2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    gem: '<path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18"/>',
    speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5c1.2 1.4 1.2 3.6 0 5M18.5 7.5c2.3 2.6 2.3 6.4 0 9"/>',
    style: '<path d="M4 7h10M4 12h8M4 17h10"/><path d="m18 5-2 6h4l-2 8"/>',
    vocal: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    frameStart: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
    frameEnd: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m20 15-4.5-4.5L6 20"/>',
    file: '<path d="M7 3.5h7l4.5 4.5v12.5H7z"/><path d="M14 3.5V8h4.5"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
    image: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9.5" cy="9.5" r="1.6"/><path d="m20 15-4.5-4.5L6 20"/>',
    video: '<rect x="3" y="6.5" width="12.5" height="11" rx="2.5"/><path d="m15.5 10.5 5-3v9l-5-3"/>',
    music: '<circle cx="7" cy="17.5" r="2.5"/><circle cx="17" cy="15.5" r="2.5"/><path d="M9.5 17.5V6l10-2v11.5"/>',
    voice: '<path d="M12 5v14M8.5 8v8M15.5 8v8M5 11v2M19 11v2"/>',
    text: '<path d="M7 3.5h7l4.5 4.5v12.5H7z"/><path d="M14 3.5V8h4.5"/>',
  };
  // «Фото-инструменты» as icon tiles: the icon set of the Home quick tools.
  var TOOL_ICONS = {
    try_on: '<path d="M8 4 4 7l2 4 2-1v10h8V10l2 1 2-4-4-3a4 4 0 0 1-8 0Z"/>',
    remove_bg: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 15l4-4 5 5M14 14l2-2 4 4"/><path d="M9 4v16" stroke-dasharray="2 2.5"/>',
    replace_character: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 7h5l-2-2M21 13h-5l2 2"/>',
    enhance: '<path d="M12 3l1.8 4.8L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.7z"/><path d="M18 15l.8 2.2 2.2.8-2.2.8L18 21l-.8-2.2-2.2-.8 2.2-.8z"/>',
    animate_photo: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3V9Z"/>',
    remove_object: '<path d="m7 21-4-4 10-10 6 6-8 8H7Z"/><path d="M14 21h7M9.5 10.5l6 6"/>',
    replace_object: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/><path d="M15 3h3a3 3 0 0 1 3 3v2M9 21H6a3 3 0 0 1-3-3v-2"/>',
    tattoo: '<path d="m15 4 5 5-9 9H6v-5l9-9Z"/><path d="M4 21h7"/>',
    logo: '<circle cx="12" cy="12" r="8"/><path d="M9 12l2 2 4-4"/>',
    watermark_removal: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z"/><path d="M4 4l16 16"/>',
    hair_beard: '<path d="M6 10a6 6 0 0 1 12 0v2c0 4-2.7 7-6 7s-6-3-6-7v-2Z"/><path d="M8 9c2 1 6 1 8 0"/>',
    face_retouch: '<circle cx="12" cy="12" r="8"/><path d="M9 10h.01M15 10h.01M9 15c1.7 1.3 4.3 1.3 6 0"/>',
  };
  var TOOL_ICON_FALLBACK = '<path d="M12 3l1.8 4.8L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.7z"/>';
  S.photoToolIconHtml = function (key) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (TOOL_ICONS[key] || TOOL_ICON_FALLBACK) + '</svg>';
  };

  function svg(name, cls) {
    return '<svg class="sxs-i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (I[name] || '') + '</svg>';
  }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function bridge() { return S.studioBridge || null; }
  function stop(e) { if (e) { e.preventDefault(); e.stopPropagation(); } }

  function savedUi() {
    try { return localStorage.getItem(STORE_KEY) === 'pro' ? 'pro' : 'standard'; } catch (e) { return 'standard'; }
  }
  function saveUi(value) {
    try { localStorage.setItem(STORE_KEY, value); } catch (e) {}
  }

  var el = {};          // Standard's own nodes
  var pro = {};         // Pro Studio nodes Standard reads or presses
  var state = { params: false, list: null, sheet: false, tab: 'history', sig: {} };
  var mounted = false;

  function active() { return mounted && document.body.classList.contains('sxs-std'); }
  S.isStandardStudio = active;
  S.setStudioUi = function (value) { saveUi(value === 'pro' ? 'pro' : 'standard'); apply(); };

  // ---------------------------------------------------------------- mount
  function mount() {
    var studio = $('[data-view="tools"] .studio');
    var composer = $('#studioComposer');
    var b = bridge();
    if (!studio || !composer || !b) return false;
    pro.studio = studio;
    pro.composer = composer;
    pro.bar = $('.studio-bar', studio);
    pro.input = $('#chatInput');
    pro.send = $('#sendBtn');
    pro.mic = $('#micBtn');
    pro.model = $('.studio-control-row .studio-select-pill.wide', composer);
    pro.home = $('.studio-bar-right > button:last-child', studio);
    if (!pro.input || !pro.send) return false;

    // Header (Standard): menu, the small «SYLVEX Pro» title of the old Pro
    // bar, the small Standard/Pro switch, home.
    el.hdr = document.createElement('header');
    el.hdr.className = 'sxs-hdr';
    el.hdr.innerHTML = ("<button type=\"button\" class=\"sxs-ib\" data-sxs=\"menu\" aria-label=\""+(t('Меню'))+"\">"+(svg('menu'))+"</button><div class=\"sxs-hdr-mid\"><span class=\"sxs-brand\" data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;ui.dc006aac19f1f79e&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">SYLVEX Pro</span>"+(segHtml())+"</div><button type=\"button\" class=\"sxs-ib\" data-sxs=\"home\" aria-label=\""+(t('Домой'))+"\">"+(svg('home'))+"</button>");
    studio.insertBefore(el.hdr, studio.firstChild);

    // Pro on a phone: the same switch takes the place of «Обычный | Сетка».
    var cluster = $('.studio-brand-cluster', studio);
    if (cluster) {
      el.proSeg = document.createElement('div');
      el.proSeg.className = 'sxs-pro-seg';
      el.proSeg.innerHTML = segHtml();
      cluster.appendChild(el.proSeg);
    }

    // Above the composer: the parameters panel and the mode row.
    el.top = document.createElement('section');
    el.top.className = 'sxs-top';
    el.top.innerHTML = ("<div class=\"sxs-params\" role=\"dialog\" aria-label=\""+(t('Параметры'))+"\"></div><div class=\"sxs-modes\"><div class=\"sxs-seg-modes\" role=\"tablist\" aria-label=\""+(t('Режим'))+"\"></div><div class=\"sxs-chips\"></div></div><div class=\"sxs-composer\"><div class=\"sxs-atts\" hidden></div><div class=\"sxs-dialog\"></div><div class=\"sxs-addons\"></div><div class=\"sxs-field\"><textarea class=\"sxs-input\" rows=\"2\" enterkeyhint=\"enter\"></textarea><span class=\"sxs-est\" hidden></span></div><div class=\"sxs-bar\"></div></div>");
    composer.parentNode.insertBefore(el.top, composer);
    el.params = $('.sxs-params', el.top);
    el.segModes = $('.sxs-seg-modes', el.top);
    el.chips = $('.sxs-chips', el.top);
    el.composer = $('.sxs-composer', el.top);
    el.atts = $('.sxs-atts', el.top);
    el.dialog = $('.sxs-dialog', el.top);
    el.addons = $('.sxs-addons', el.top);
    el.input = $('.sxs-input', el.top);
    el.est = $('.sxs-est', el.top);
    el.bar = $('.sxs-bar', el.top);
    linkPrompt();

    // The "+" sheet for Photo and Video.
    el.sheet = document.createElement('div');
    el.sheet.className = 'sxs-sheet-wrap';
    el.sheet.hidden = true;
    el.sheet.innerHTML = ("<div class=\"sxs-sheet\" role=\"dialog\" aria-label=\""+(t('Добавить'))+"\" onclick=\"event.stopPropagation()\"><div class=\"sxs-sheet-top\"><div class=\"sxs-tabs\" role=\"tablist\"></div><button type=\"button\" class=\"sxs-close\" data-sxs=\"sheet-close\" aria-label=\""+(t('Закрыть'))+"\">"+(svg('close'))+"</button></div><div class=\"sxs-sheet-content\"></div><div class=\"sxs-sheet-upload\"><div class=\"sxs-frames\"></div><div class=\"sxs-upload-slot\"></div></div></div>");
    document.body.appendChild(el.sheet);

    // Theme switch: in Standard it lives in the side menu, on the user card.
    var card = $('#hdUserCard');
    if (card) {
      el.theme = document.createElement('button');
      el.theme.type = 'button';
      el.theme.className = 'sxs-theme';
      el.theme.setAttribute('aria-label', t('Тема'));
      el.theme.dataset.sxs = 'theme';
      el.theme.innerHTML = svg('theme');
      card.appendChild(el.theme);
    }

    document.addEventListener('click', onClick, true);
    el.atts.addEventListener('dblclick', function (event) {
      var tile = event.target.closest('[data-sxs-attachment]');
      if (!tile) return;
      event.preventDefault();
      bridge().removeAttachment(tile.dataset.sxsAttachment);
      state.sig.atts = null; sync();
    });
    document.addEventListener('input', onInput, true);
    el.params.addEventListener('pointerdown', onSliderDown);
    document.addEventListener('pointermove', onSliderMove);
    document.addEventListener('pointerup', function () { slider = null; });
    if (PHONE.addEventListener) PHONE.addEventListener('change', apply); else PHONE.addListener(apply);
    watchHosts();
    watchKeyboard();
    mounted = true;
    apply();
    setInterval(sync, 350);
    return true;
  }

  // The Standard/Pro switch: a small toggle without labels (off = Standard,
  // on = Pro), the same in both interfaces.
  function segHtml() {
    return "<button type=\"button\" class=\"sxs-switch\" role=\"switch\" data-sxs-ui=\"toggle\" aria-checked=\"false\" aria-label=\"Standard / Pro\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;ui.9209abd3cfac0993&quot;}\"><i aria-hidden=\"true\"></i></button>";
  }

  // ---------------------------------------------------------------- apply
  function apply() {
    var phone = PHONE.matches;
    var std = phone && savedUi() === 'standard';
    var body = document.body;
    body.classList.toggle('sxs-phone', phone);
    body.classList.toggle('sxs-std', std);
    body.classList.toggle('sxs-pro', phone && !std);
    $$('[data-sxs-ui]').forEach(function (btn) { btn.classList.toggle('on', !std); btn.setAttribute('aria-checked', std ? 'false' : 'true'); });
    // No Grid Mode on phones.
    var grid = $('#studioGridWorkspace');
    if (phone && grid && !grid.hidden && typeof S.setStudioLayout === 'function') S.setStudioLayout('classic');
    if (!std) {
      closeParams();
      closeSheet();
      if (sheetHome.dialog) adopt('dialog', sheetHome.dialog.node, null);
      if (sheetHome.addons) adopt('addons', sheetHome.addons.node, null);
    }
    // Pages that size Pro Studio to the space left under their own header
    // re-measure on resize (the website hides its mode tabs in Standard).
    var wasStd = apply.std;
    apply.std = std;
    if (wasStd !== undefined && wasStd !== std) window.dispatchEvent(new Event('resize'));
    else if (wasStd === undefined) setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 0);
    state.sig = {};
    if (std) sync();
    if (mounted) { placeHint(std); layoutKeyboard(); }
  }

  // ---------------------------------------------------------------- render
  function sync() {
    if (!active()) return;
    var b = bridge();
    var mode = b.mode();
    var chips = proChips(mode);
    renderIf('modes', mode + '|' + chips.map(function (c) { return c.label + (c.active ? '*' : ''); }).join(','), function () { renderModes(mode, chips); });
    var atts = b.attachments();
    renderIf('atts', JSON.stringify(atts), function () { renderAtts(atts); });
    var modelName = textOf($('#modelValComposer'));
    var modelIcon = ($('#modelIconComposer') || {}).innerHTML || '';
    var vocal = textOf($('#musicVocalVal'));
    renderIf('bar', [mode, modelName, modelIcon.length, vocal, b.videoSection(), state.params].join('|'), function () { renderBar(mode, modelName, modelIcon, vocal); });
    // Send and mic mirror the Pro Studio buttons they press.
    var send = $('.sxs-send', el.bar);
    if (send) {
      send.disabled = !!pro.send.disabled;
      send.classList.toggle('is-busy', pro.send.classList.contains('loading') || pro.send.classList.contains('is-loading'));
    }
    var mic = $('[data-sxs="mic"]', el.bar);
    if (mic && pro.mic) mic.classList.toggle('on', /\b(live|recording|active|is-recording)\b/.test(pro.mic.className));
    if (state.params) renderIf('params', paramsSig(mode), function () { renderParams(mode); });
    if (state.sheet) renderFrames();
    // The prompt: placeholder of the mode, voice duration estimate, dialogue speakers.
    var placeholder = pro.input.getAttribute('placeholder') || '';
    if (el.input.placeholder !== placeholder) el.input.placeholder = placeholder;
    if (el.input.value !== pro.input.value && document.activeElement !== el.input) mirrorIn();
    var estimate = mode === 'voice' ? textOf($('#voiceDurationEstimate')) : '';
    el.est.hidden = !estimate;
    if (estimate && el.est.textContent !== estimate) el.est.textContent = estimate;
    el.composer.classList.toggle('has-est', !!estimate);
    renderIf('dialog', mode + '|' + b.voiceWorkspace(), function () {
      adopt('dialog', $('#voiceHorizontalTools'), mode === 'voice' && b.voiceWorkspace() === 'dialogue' ? el.dialog : null);
      // The voice text tools (pronunciation, translation, analysis…) open here.
      adopt('addons', $('.voice-editor-addons'), mode === 'voice' ? el.addons : null);
    });
  }

  // ---------------------------------------------------------------- prompt
  // Standard's own field; Pro Studio's #chatInput (hidden) holds the same
  // text, so everything that reads, saves, fills or clears the prompt works
  // unchanged. Whatever Pro Studio writes into #chatInput shows up here.
  var fromStandard = false;
  var forwarding = false;
  // Pro Studio's animated hint layer (inserted after #chatInput) is shown in
  // this field while Standard is on; the manager keeps driving the same node.
  function placeHint(std) {
    var hint = sheetHome.hint ? sheetHome.hint.node : (pro.input.parentNode && $(':scope > .animated-prompt-placeholder', pro.input.parentNode));
    if (!hint) return;
    var field = el.input.parentNode;
    adopt('hint', hint, std ? field : null);
    field.classList.toggle('has-hint', !!std);
  }
  function growInput() {
    if (!el.input.offsetWidth) return;   // not laid out yet: its scrollHeight means nothing
    el.input.style.height = 'auto';
    el.input.style.height = Math.min(el.input.scrollHeight, Math.round(viewArea().height * 0.34)) + 'px';
  }
  function mirrorIn() {
    if (el.input.value === pro.input.value) return;
    el.input.value = pro.input.value;
    growInput();
  }
  function mirrorSelection() {
    try { pro.input.setSelectionRange(el.input.selectionStart, el.input.selectionEnd); } catch (e) {}
  }
  function linkPrompt() {
    var native = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
    Object.defineProperty(pro.input, 'value', {
      configurable: true,
      get: function () { return native.get.call(this); },
      set: function (value) { native.set.call(this, value); if (!fromStandard && mounted) mirrorIn(); },
    });
    el.input.value = pro.input.value;
    el.input.addEventListener('input', function () {
      fromStandard = true;
      pro.input.value = el.input.value;
      fromStandard = false;
      mirrorSelection();
      pro.input.dispatchEvent(new Event('input', { bubbles: true }));
      growInput();
    });
    ['select', 'keyup', 'click'].forEach(function (type) { el.input.addEventListener(type, mirrorSelection); });
    // The animated hint of Pro Studio (PromptPlaceholderManager) runs on
    // #chatInput's focus and blur: this field passes them on, so the hint
    // stops while typing here and starts again after, exactly as in Pro.
    var forward = function (type) {
      forwarding = true;
      try { pro.input.dispatchEvent(new FocusEvent(type)); } finally { forwarding = false; }
    };
    el.input.addEventListener('focus', function () { forward('focus'); });
    el.input.addEventListener('blur', function () { forward('blur'); });
    // Pro Studio tools (voice emotions, pauses…) focus #chatInput after
    // inserting: in Standard the typing continues here, with no input window.
    pro.input.addEventListener('focus', function () {
      if (forwarding || !active()) return;
      var start = pro.input.selectionStart, end = pro.input.selectionEnd;
      document.body.classList.remove('composer-input-window-open');
      pro.composer.classList.remove('composer-input-window');
      el.input.focus();
      try { el.input.setSelectionRange(start, end); } catch (e) {}
    });
  }

  // ---------------------------------------------------------------- keyboard
  // One rule for the Telegram Mini App, the Browser Mini App and the site.
  // While Standard is shown, Pro Studio is pinned (position: fixed, see
  // standard-studio.css) to the part of the screen that is really visible,
  // so the composer, the last block of the column, always ends right above
  // the on-screen keyboard, and with the keyboard closed at its normal place
  // over the safe area.
  // - visualViewport is the source: offsetTop and height are in layout
  //   viewport coordinates, exactly what position: fixed uses, so nothing is
  //   mixed with window.scrollY or getBoundingClientRect. Whether iOS shrinks
  //   the WebView (innerHeight) or pans the visual viewport (offsetTop), the
  //   visible box is the same and so is the composer's place.
  // - Telegram's viewport (viewportChanged, viewportStableHeight) only
  //   triggers a re-measure and helps tell that the keyboard is open.
  // - The keyboard is lifted once: Pro Studio's keyboard rule (cabinet.js
  //   usesVirtualKeyboardLayout: --kb, kb-open, the input window) stays off
  //   while Standard owns the screen, and nothing pads the column any more.
  // - "Keyboard open" compares with the visible height taken before it
  //   opened (never with the shrunk one); it only sets the bottom margin.
  var kb = { inputWidth: 0, top: 0, frameTop: 0, frameLeft: 0, frameWidth: 0, base: 0, width: 0, blurAt: 0, editing: false, typing: false, open: false, height: 0, frame: 0 };
  function viewArea() {
    var vv = window.visualViewport;
    return vv ? { top: vv.offsetTop, height: vv.height, width: vv.width } : { top: 0, height: window.innerHeight, width: window.innerWidth };
  }
  function telegramApp() {
    var app = window.Telegram && window.Telegram.WebApp;
    return app && app.initData ? app : null;
  }
  // Leftover scroll after the keyboard (iOS keeps the page shifted): only
  // where the page itself never scrolls (overflow hidden, the Mini App).
  function resetPageScroll() {
    var root = document.scrollingElement || document.documentElement;
    if (getComputedStyle(document.body).overflowY === 'hidden' && (window.scrollY || root.scrollTop)) window.scrollTo(window.scrollX, 0);
    for (var node = pro.studio.parentElement; node && node !== document.body; node = node.parentElement) {
      if (node.scrollTop && getComputedStyle(node).overflowY === 'hidden') node.scrollTop = 0;
    }
  }
  function restingBox(node) {
    var top = 0, left = 0;
    for (var n = node; n; n = n.offsetParent) { top += n.offsetTop + n.clientTop; left += n.offsetLeft + n.clientLeft; }
    return { top: top - node.clientTop - window.scrollY, left: left - node.clientLeft - window.scrollX, width: node.offsetWidth };
  }
  // position: fixed is relative to the viewport unless an ancestor has a
  // transform, filter, contain... (the site's view keeps the identity
  // transform of its entry animation): then it is relative to that one.
  function fixedContainer(node) {
    for (var n = node.parentElement; n && n !== document.documentElement; n = n.parentElement) {
      var cs = getComputedStyle(n);
      if (cs.transform !== 'none' || cs.perspective !== 'none' || cs.filter !== 'none' || (cs.backdropFilter && cs.backdropFilter !== 'none')
        || /paint|layout|strict|content/.test(cs.contain || '') || /transform|perspective|filter/.test(cs.willChange || '')
        || (cs.containerType && cs.containerType !== 'normal')) return n;
    }
    return null;
  }
  function layoutKeyboard() {
    kb.frame = 0;
    var root = document.documentElement;
    var body = document.body;
    var host = pro.studio && pro.studio.parentElement;
    var shown = active() && host && host.getClientRects().length > 0;
    if (!shown) {
      ['--sxs-vv-top', '--sxs-vv-h', '--sxs-pin-left', '--sxs-pin-w'].forEach(function (name) { root.style.removeProperty(name); });
      body.classList.remove('sxs-kb-open');
      kb.typing = kb.open = kb.editing = false;
      return;
    }
    var area = viewArea();
    var focused = document.activeElement;
    var typing = focused === el.input;
    // Any field may have the keyboard (a rename box, a voice block...):
    // the resting values are only taken when none is focused.
    var editing = !!(focused && (focused.tagName === 'TEXTAREA' || focused.isContentEditable
      || (focused.tagName === 'INPUT' && !/^(button|checkbox|radio|range|file|submit|color|reset|image|hidden)$/i.test(focused.type))));
    if (kb.editing && !editing) kb.blurAt = Date.now();
    kb.editing = editing;
    kb.typing = typing;
    if (area.width !== kb.width) { kb.width = area.width; kb.base = 0; }   // rotation
    if (!editing) {
      // The visible height with the keyboard closed. While a keyboard is
      // still closing (just after blur) it may only grow.
      if (!kb.base || area.height > kb.base || Date.now() - kb.blurAt > 700) kb.base = area.height;
      resetPageScroll();
      // Where the studio starts at rest: the top of the screen in the Mini
      // App (below the safe area), below the header on the site. Layout
      // offsets, not getBoundingClientRect: the view's entry animation
      // (transform) must not move the frame.
      var frame = restingBox(host);
      kb.frameTop = Math.max(0, frame.top);
      kb.frameLeft = frame.left;
      kb.frameWidth = frame.width;
    } else if (!kb.base) kb.base = area.height;
    var app = telegramApp();
    var tgShrink = app && app.viewportStableHeight && app.viewportHeight ? app.viewportStableHeight - app.viewportHeight : 0;
    // Whatever field has it, the keyboard sits right under the composer.
    var open = editing && (kb.base - area.height > 80 || tgShrink > 80);
    var top = Math.max(kb.frameTop, area.top);
    var height = Math.max(0, area.top + area.height - top);
    var cb = fixedContainer(pro.studio);
    var cbBox = cb ? restingBox(cb) : { top: 0, left: 0 };
    var cbTop = cb ? cbBox.top + cb.clientTop : 0;
    var cbLeft = cb ? cbBox.left + cb.clientLeft : 0;
    kb.top = top;
    root.style.setProperty('--sxs-vv-top', Math.round(top - cbTop) + 'px');
    root.style.setProperty('--sxs-vv-h', Math.round(height) + 'px');
    root.style.setProperty('--sxs-pin-left', Math.round(kb.frameLeft - cbLeft) + 'px');
    root.style.setProperty('--sxs-pin-w', Math.round(kb.frameWidth) + 'px');
    body.classList.toggle('sxs-kb-open', open);
    kb.open = open;
    if (Math.abs(height - kb.height) > 1 || kb.inputWidth !== el.input.offsetWidth) { kb.height = height; kb.inputWidth = el.input.offsetWidth; growInput(); }
  }
  function keyboardSoon() { if (!kb.frame) kb.frame = requestAnimationFrame(layoutKeyboard); }
  S.standardKeyboard = function () {
    return { open: kb.open, typing: kb.typing, baseHeight: Math.round(kb.base), pinTop: Math.round(kb.top || 0), pinHeight: Math.round(kb.height) };
  };
  function watchKeyboard() {
    var vv = window.visualViewport;
    if (vv) { vv.addEventListener('resize', keyboardSoon); vv.addEventListener('scroll', keyboardSoon); }
    window.addEventListener('resize', keyboardSoon);
    window.addEventListener('scroll', keyboardSoon, { passive: true });
    window.addEventListener('orientationchange', function () { keyboardSoon(); setTimeout(keyboardSoon, 400); });
    var app = telegramApp();
    if (app && app.onEvent) app.onEvent('viewportChanged', keyboardSoon);
    // Some WebViews report the keyboard late: one more look once it settled.
    var settle = function () { keyboardSoon(); setTimeout(keyboardSoon, 350); setTimeout(keyboardSoon, 800); };
    el.input.addEventListener('focus', settle);
    el.input.addEventListener('blur', settle);
    // A tap anywhere outside the composer while typing closes the keyboard
    // (a tap on another field just moves the focus there).
    document.addEventListener('pointerdown', function (e) {
      if (!active() || document.activeElement !== el.input) return;
      var target = e.target;
      // The Keyboard Debug panel (Mini App) measures with the keyboard open.
      if (!target || !target.closest || target.closest('.sxs-composer, #sxKbDebug')) return;
      if (target.closest('textarea,input,select,[contenteditable="true"]')) return;
      el.input.blur();
    }, true);
    // Opening Pro Studio, switching Standard/Pro or a mode resizes the frame.
    if (window.ResizeObserver) new ResizeObserver(keyboardSoon).observe(pro.studio.parentElement);
    // The view's entry animation ends: its transform is gone, so the studio's
    // position: fixed is relative to the screen again - re-place it in the
    // same frame (animationend comes before that frame is painted).
    pro.studio.parentElement.addEventListener('animationend', function (e) {
      if (e.target === pro.studio.parentElement) layoutKeyboard(); else keyboardSoon();
    });
    layoutKeyboard();
  }
  function renderIf(key, sig, fn) {
    if (state.sig[key] === sig) return;
    state.sig[key] = sig;
    fn();
  }
  function textOf(node) { return node ? String(node.textContent || '').replace(/\s+/g, ' ').trim() : ''; }

  function proChips(mode) {
    return $$('.studio-mode-tabs .studio-mode-tab', pro.composer).filter(function (tab) {
      return tab.classList.contains(mode + '-only');
    }).map(function (tab) {
      var icon = $('svg', tab);
      return { node: tab, label: textOf($('span', tab)) || textOf(tab), icon: icon ? icon.outerHTML : '', active: tab.classList.contains('active') };
    });
  }

  function renderModes(mode, chips) {
    document.body.dataset.sxsCurrent = mode;
    el.segModes.innerHTML = MODES.map(function (m) {
      return '<button type="button" role="tab" data-sxs-mode="' + m + '" class="' + (m === mode ? 'on' : '') + '" aria-label="' + t(MODE_LABELS[m]) + '"'
        + (m === mode ? ' aria-selected="true"' : '') + '>' + svg(m) + '</button>';
    }).join('');
    el.chips.innerHTML = chips.map(function (c, i) {
      return ("<button type=\"button\" class=\"sxs-chip"+(c.active ? ' on' : '')+"\" data-sxs-chip=\""+(i)+"\">"+(c.icon)+"<span>"+(esc(c.label))+"</span></button>");
    }).join('');
    el.chipNodes = chips.map(function (c) { return c.node; });
  }

  function renderAtts(atts) {
    var refs = atts.filter(function (a) { return a.group === 'ref'; });
    var visuals = atts.filter(function (a) { return a.group === 'visual'; });
    function tile(a) {
      var media = a.type === 'video'
        ? '<span class="sxs-att-media is-video">' + svg('play') + '</span>'
        : (a.type === 'image' || a.group === 'visual' || /\.(png|jpe?g|webp|gif|heic)(\?|$)|^(blob:|data:image)/i.test(a.url || '')) && a.url
          ? '<img src="' + esc(a.url) + '" alt="" loading="lazy" decoding="async">'
          : '<span class="sxs-att-media is-file">' + svg(a.type === 'audio' ? 'vocal' : 'file') + '</span>';
      return ("<div class=\"sxs-att\" data-sxs-attachment=\""+(esc(a.id))+"\" aria-busy=\""+(a.uploading ? 'true' : 'false')+"\" title=\""+(esc(a.name || a.label || ''))+"\">"+(media)+"<button type=\"button\" class=\"sxs-att-x\" data-sxs-remove=\""+(esc(a.id))+"\" aria-label=\""+(t('Убрать'))+"\">×</button><span class=\"sxs-att-lbl\">"+(esc(a.name || t(a.label)))+"</span></div>");
    }
    el.atts.innerHTML = refs.map(tile).join('') + (refs.length && visuals.length ? '<span class="sxs-att-sep" aria-hidden="true"></span>' : '') + visuals.map(tile).join('');
    el.atts.hidden = !atts.length;
  }

  function renderBar(mode, modelName, modelIcon, vocal) {
    var settingsIcon = mode === 'voice' ? 'list' : 'sliders';
    var settings = '<button type="button" class="sxs-ib sxs-settings' + (state.params ? ' on' : '') + '" data-sxs="settings" aria-label="'
      + t(mode === 'voice' ? 'Список голосов' : 'Параметры') + '" aria-expanded="' + (state.params ? 'true' : 'false') + '">' + svg(settingsIcon) + '</button>';
    var model = ("<button type=\"button\" class=\"sxs-model\" data-sxs=\"model\" aria-label=\""+(t('Модель'))+"\"><span class=\"sxs-model-icon\">"+(modelIcon)+"</span><span class=\"sxs-model-name\">"+(esc(modelName))+"</span>"+(svg('chev', 'sxs-chev'))+"</button>");
    var vocalBtn = mode === 'music' && $('#musicVocalButton')
      ? ("<button type=\"button\" class=\"sxs-vocal\" data-sxs=\"vocal\">"+(svg('vocal'))+"<span>"+(esc(vocal || t('Вокал')))+"</span></button>") : '';
    var plus = mode !== 'music' || !bridge().canUploadAttachment || bridge().canUploadAttachment()
      ? '<button type="button" class="sxs-ib" data-sxs="plus" aria-label="' + t('Добавить') + '">' + svg('plus') + '</button>' : '';
    el.bar.innerHTML = (plus+(model)+""+(vocalBtn)+""+(mode === 'text' ? settings : '')+"<span class=\"sxs-spacer\"></span>"+(mode === 'text' ? '' : settings)+""+(pro.mic ? '<button type="button" class="sxs-ib" data-sxs="mic" aria-label="' + t('Голосовой ввод') + '">' + svg('mic') + '</button>' : '')+"<button type=\"button\" class=\"sxs-send\" data-sxs=\"send\" aria-label=\""+(t('Отправить'))+"\">"+(svg('up'))+"</button>");
    el.bar.classList.toggle('is-music', mode === 'music');
    // A brand logo that cannot load leaves the name alone, as in Pro.
    $$('.sxs-model-icon img', el.bar).forEach(function (img) {
      var drop = function () { img.remove(); };
      if (img.complete && !img.naturalWidth) drop(); else img.addEventListener('error', drop);
    });
    state.sig.params = null;
  }

  // ---------------------------------------------------------------- params
  // Rows are the existing parameter buttons of each mode; a row shows that
  // button's current value and opens that button's own list.
  var ROWS = {
    image: [
      { get label(){return __svLocaleText("tools.aspect_ratio",null,"Соотношение сторон");}, sel: '#imageSizeBtn', icon: 'ratio' },
      { get label(){return __svLocaleText("resolution",null,"Разрешение");}, sel: '#imageQualityBtn', icon: 'gem' },
      { get label(){return __svLocaleText("tools.count",null,"Количество");}, count: true },
      { get label(){return __svLocaleText("detail.seed",null,"Seed");}, sel: '.studio-control-row .image-settings-pill.image-only', icon: 'sliders', iconOnly: true },
    ],
    video: [
      { get label(){return __svLocaleText("tools.aspect_ratio",null,"Соотношение сторон");}, sel: '#imageSizeBtn', icon: 'ratio' },
      { get label(){return __svLocaleText("ui.e7092fdcfce98225",null,"Продолжительность");}, sel: '.studio-control-row [onclick*="\'duration\'"]', icon: 'clock' },
      { get label(){return __svLocaleText("resolution",null,"Разрешение");}, sel: '.studio-control-row [onclick*="\'resolution\'"]', icon: 'gem' },
      { get label(){return __svLocaleText("nav.video_audio",null,"Звук видео");}, sel: '.studio-control-row [onclick*="\'sound\'"]', icon: 'speaker' },
    ],
    music: [
      { get label(){return __svLocaleText("tools.style",null,"Стиль");}, sel: '.studio-control-row [onclick*="\'genre\'"]', icon: 'style' },
      { get label(){return __svLocaleText("ui.e7092fdcfce98225",null,"Продолжительность");}, sel: '#musicDurationButton', icon: 'clock', duration: true },
    ],
  };
  function rowButton(row) { return row.sel ? $(row.sel, pro.composer) : null; }
  function rowsFor(mode) {
    return (ROWS[mode] || []).filter(function (row) {
      if (row.count) return true;
      var btn = rowButton(row);
      return btn && !btn.hidden;
    });
  }
  function paramsSig(mode) {
    var b = bridge();
    if (mode === 'text') return 'text|' + JSON.stringify(b.textVersions());
    if (state.list === 'duration') return 'dur|' + JSON.stringify(b.musicDuration()) + '|' + (state.durDraft == null ? '' : state.durDraft);
    if (state.list) return 'list|' + state.list;
    return mode + '|' + rowsFor(mode).map(function (row) {
      return row.count ? b.imageCount() : textOf(rowButton(row)) + (rowButton(row).disabled ? '!' : '');
    }).join('|');
  }

  function renderParams(mode) {
    var b = bridge();
    if (mode === 'text') {
      var v = b.textVersions();
      var n = v.items.length;
      var sel = Math.max(0, v.items.findIndex(function (item) { return item.id === v.activeId; }));
      if (n <= 1) sel = 0;
      var pos = function (i) { var f = n <= 1 ? 1 : i / (n - 1); return 'calc(14px + (100% - 28px) * ' + f + ')'; };
      var frac = n <= 1 ? 1 : sel / (n - 1);
      el.params.innerHTML = ("<div class=\"sxs-ver\"><div class=\"sxs-ver-title\">"+(esc(v.family))+"</div><div class=\"sxs-ver-slider"+(n <= 1 ? ' is-one' : '')+"\" data-sxs-slider=\"1\"><div class=\"sxs-ver-label\" style=\"left:"+(pos(sel))+";transform:translateX("+(-frac * 100)+"%)\">"+(esc(n ? v.items[sel].label : ''))+"</div><div class=\"sxs-ver-track\">"+(v.items.map(function (item, i) { return '<i style="left:' + pos(i) + '"></i>'; }).join(''))+"<span class=\"sxs-ver-thumb\" style=\"left:"+(pos(sel))+"\"></span></div></div></div>");
      return;
    }
    if (state.list === 'duration') return renderDuration();
    if (state.list) return; // an existing list is open inside the panel
    var rows = rowsFor(mode);
    el.params.innerHTML = ("<h3 class=\"sxs-params-title\">"+(t('Параметры'))+"</h3>"+(rows.map(function (row, i) {
      if (row.count) {
        var count = b.imageCount();
        return ("<div class=\"sxs-prow\"><span>"+(t(row.label))+"</span><span class=\"sxs-stepper\"><button type=\"button\" data-sxs-step=\"-1\" aria-label=\""+(t('Меньше'))+"\""+(count <= 1 ? ' disabled' : '')+">−</button><b>"+(count)+"</b><button type=\"button\" data-sxs-step=\"1\" aria-label=\""+(t('Больше'))+"\""+(count >= 4 ? ' disabled' : '')+">+</button></span></div>");
      }
      var btn = rowButton(row);
      var value = row.iconOnly ? '' : '<span>' + esc(textOf(btn)) + '</span>';
      return ("<button type=\"button\" class=\"sxs-prow\" data-sxs-row=\""+(i)+"\""+(btn.disabled ? ' aria-disabled="true"' : '')+"><span>"+(t(row.label))+"</span><span class=\"sxs-pval\">"+(svg(row.icon))+""+(value)+"</span></button>");
    }).join(''))+""+(mode === 'music' && $('.studio-control-row .image-settings-pill.music-only', pro.composer)
        ? '<div class="sxs-pfoot"><button type="button" class="sxs-ib" data-sxs="music-settings" aria-label="' + t('Настройки музыки') + '">' + svg('sliders') + '</button></div>' : '')+"");
    el.rows = rows;
  }

  function renderDuration() {
    var d = bridge().musicDuration();
    var value = state.durDraft == null ? d.seconds : state.durDraft;
    var mm = Math.floor(value / 60);
    var ss = value % 60;
    var ticks = function (max, step, scale) {
      var html = '';
      for (var v = 0; v <= max; v += step) html += '<span style="left:' + (v / scale * 100) + '%">' + v + '</span>';
      return html;
    };
    el.params.innerHTML = ("<div class=\"sxs-list-head\"><button type=\"button\" class=\"sxs-ib\" data-sxs=\"list-back\" aria-label=\""+(t('Назад'))+"\">"+(svg('back'))+"</button><span>"+(t('Длительность'))+"</span><b class=\"sxs-dur-val\">"+(value ? mm + ':' + String(ss).padStart(2, '0') : __svLocaleText("copy.auto",null,"Auto"))+"</b></div><div class=\"sxs-dur\"><div class=\"sxs-dur-lbl\"><span>"+(t('Минуты'))+"</span><b>"+(mm)+"</b></div><input type=\"range\" min=\"0\" max=\""+(d.maxMinutes)+"\" step=\"1\" value=\""+(mm)+"\" data-sxs-dur=\"m\" aria-label=\""+(t('Минуты'))+"\"><div class=\"sxs-ticks\">"+(ticks(d.maxMinutes, 1, d.maxMinutes))+"</div></div><div class=\"sxs-dur\"><div class=\"sxs-dur-lbl\"><span>"+(t('Секунды'))+"</span><b>"+(String(ss).padStart(2, '0'))+"</b></div><input type=\"range\" min=\"0\" max=\"59\" step=\"1\" value=\""+(ss)+"\" data-sxs-dur=\"s\" aria-label=\""+(t('Секунды'))+"\""+(mm >= d.maxMinutes ? ' disabled' : '')+"><div class=\"sxs-ticks\">"+(ticks(50, 10, 59))+"</div></div><p class=\"sxs-dur-hint\">0:00 = Auto · "+(t('максимум'))+" "+(d.maxMinutes)+":00 "+(t('для'))+" "+(esc(d.model || t('модели')))+"</p><button type=\"button\" class=\"sxs-save\" data-sxs=\"dur-save\">"+(t('Сохранить'))+"</button>");
  }

  function openParams() {
    state.params = true;
    state.list = null;
    document.body.classList.add('sxs-params-open');
    state.sig.params = null;
    state.sig.bar = null;
    sync();
  }
  function closeParams() {
    if (state.list && state.list !== 'duration') unhostPop(true);
    state.params = false;
    state.list = null;
    state.durDraft = null;
    document.body.classList.remove('sxs-params-open');
    if (el.params) el.params.innerHTML = '';
    state.sig.bar = null;
  }

  // An existing option list (#modelPop) shown inside the panel: same rows,
  // same handlers - only its place and look change while it is here.
  var popHome = null;
  function hostPop(title) {
    var pop = $('#modelPop');
    if (!pop || !pop.classList.contains('show')) return;
    if (!popHome) popHome = { parent: pop.parentNode, next: pop.nextSibling };
    state.list = 'pop';
    el.params.innerHTML = '<div class="sxs-list-head"><button type="button" class="sxs-ib" data-sxs="list-back" aria-label="' + t('Назад') + '">' + svg('back') + '</button><span class="sxs-list-title"></span></div><div class="sxs-list"></div>';
    $('.sxs-list-title', el.params).textContent = t(title);
    $('.sxs-list', el.params).appendChild(pop);
    el.params.classList.add('is-hosting');
    retitle();
  }
  function retitle() {
    var pop = $('#modelPop');
    var title = pop && $('.image-size-sheet-title', pop);
    var head = $('.sxs-list-head', el.params);
    if (head) head.hidden = !!(pop && $('.image-seed-head', pop));
    if (title && $('.sxs-list-title', el.params)) $('.sxs-list-title', el.params).textContent = textOf(title);
  }
  function unhostPop(closePop) {
    var pop = $('#modelPop');
    el.params.classList.remove('is-hosting');
    if (pop && popHome && pop.parentNode !== popHome.parent) {
      if (closePop) pop.classList.remove('show');
      popHome.parent.insertBefore(pop, popHome.next && popHome.next.parentNode === popHome.parent ? popHome.next : null);
    }
    state.list = null;
    state.sig.params = null;
  }

  // ---------------------------------------------------------------- sheet
  var sheetHome = {};
  var switching = false;
  function openSheet() {
    var b = bridge();
    var video = b.mode() === 'video';
    b.setUploadTarget(video ? 'video_references' : 'image_upload');
    state.sheet = true;
    state.tab = 'history';
    el.sheet.hidden = false;
    el.sheet.classList.toggle('is-video', video);
    document.body.classList.add('sxs-sheet-open');
    $('.sxs-tabs', el.sheet).innerHTML = TABS.filter(function (tab) { return !(video && tab[0] === 'style'); }).map(function (tab) {
      return '<button type="button" role="tab" data-sxs-tab="' + tab[0] + '">' + t(tab[1]) + '</button>';
    }).join('');
    state.sig.frames = null;
    showTab('history');
  }

  function showTab(tab) {
    var b = bridge();
    var video = b.mode() === 'video';
    switching = true;
    state.tab = tab;
    $$('[data-sxs-tab]', el.sheet).forEach(function (btn) { btn.classList.toggle('on', btn.dataset.sxsTab === tab); });
    returnVisualCard();
    var content = $('.sxs-sheet-content', el.sheet);
    // The upload half of the History panel is always at the bottom.
    if (typeof S.openUploadPanel === 'function') S.openUploadPanel();
    var panel = $('#uploadPanel');
    if (panel) {
      var part = function (key, sel) { return sheetHome[key] ? sheetHome[key].node : $(sel, panel); };
      adopt('generated', part('generated', '.upload-panel-generated'), tab === 'history' ? content : null);
      adopt('actions', part('actions', '.upload-panel-actions'), $('.sxs-upload-slot', el.sheet));
    }
    if (tab !== 'history') {
      if (video && tab === 'character' && S.chooseVideoAddCharacter) S.chooseVideoAddCharacter(null);
      else if (video && tab === 'object' && S.chooseVideoAddObject) S.chooseVideoAddObject(null);
      else S.openImageOptionMenu(null, tab === 'object' ? 'objects' : tab);
      var stylePanel = $('#imageStylePanel');
      var card = stylePanel && $('.image-style-panel-card', stylePanel);
      if (card && stylePanel.classList.contains('show')) adopt('visual', card, content);
    }
    switching = false;
  }

  // Moves an existing panel part into the sheet (to = null puts it back).
  function adopt(key, node, to) {
    if (!node) return;
    if (!sheetHome[key]) sheetHome[key] = { node: node, parent: node.parentNode, next: node.nextSibling };
    var home = sheetHome[key];
    if (to) { to.appendChild(node); return; }
    if (node.parentNode !== home.parent) home.parent.insertBefore(node, home.next && home.next.parentNode === home.parent ? home.next : null);
  }
  function returnVisualCard() {
    if (!sheetHome.visual) return;
    var stylePanel = $('#imageStylePanel');
    adopt('visual', sheetHome.visual.node, null);
    if (stylePanel && stylePanel.classList.contains('show') && typeof S.closeImageStylePanel === 'function') S.closeImageStylePanel();
  }

  function closeSheet() {
    if (!state.sheet) return;
    switching = true;
    state.sheet = false;
    returnVisualCard();
    adopt('generated', sheetHome.generated && sheetHome.generated.node, null);
    adopt('actions', sheetHome.actions && sheetHome.actions.node, null);
    var panel = $('#uploadPanel');
    if (panel && panel.classList.contains('show') && typeof S.closeUploadPanel === 'function') S.closeUploadPanel();
    el.sheet.hidden = true;
    document.body.classList.remove('sxs-sheet-open');
    switching = false;
    state.sig.atts = null;
  }

  function renderFrames() {
    var b = bridge();
    var video = b.mode() === 'video';
    var target = b.uploadTarget();
    var atts = b.attachments();
    var has = function (id) { return atts.some(function (a) { return a.id === id; }); };
    renderIf('frames', [video, target, has('start'), has('end')].join('|'), function () {
      var frames = $('.sxs-frames', el.sheet);
      frames.innerHTML = video
        ? ("<button type=\"button\" class=\"sxs-frame"+(target === 'video_start' ? ' on' : '')+""+(has('start') ? ' has' : '')+"\" data-sxs-frame=\"video_start\">"+(svg('frameStart'))+"<span>"+(t('Начальное изображение'))+"</span></button><button type=\"button\" class=\"sxs-frame"+(target === 'video_end' ? ' on' : '')+""+(has('end') ? ' has' : '')+"\" data-sxs-frame=\"video_end\">"+(svg('frameEnd'))+"<span>"+(t('Конечный образ'))+"</span></button>")
        : '';
      frames.hidden = !video;
    });
  }

  // The panels Standard borrows close themselves after a choice (the same
  // moment they close in Pro); the sheet and the parameter list follow.
  function watchHosts() {
    var observe = function (node, fn) { if (node) new MutationObserver(fn).observe(node, { attributes: true, attributeFilter: ['class'] }); };
    var tries = 0;
    var timer = setInterval(function () {
      var upload = $('#uploadPanel');
      var style = $('#imageStylePanel');
      if (upload && !upload.__sxs) { upload.__sxs = 1; observe(upload, function () { if (state.sheet && !switching && !upload.classList.contains('show')) closeSheet(); }); }
      if (style && !style.__sxs) { style.__sxs = 1; observe(style, function () { if (state.sheet && !switching && state.tab !== 'history' && !style.classList.contains('show')) closeSheet(); }); }
      if (++tries > 2400 || (upload && style && upload.__sxs && style.__sxs)) clearInterval(timer);
    }, 500);
    var pop = $('#modelPop');
    if (pop) {
      new MutationObserver(function () {
        if (state.list !== 'pop') return;
        // The website places this list next to its button; inside the panel it has no position.
        if (pop.getAttribute('style')) pop.removeAttribute('style');
        if (!pop.classList.contains('show')) { unhostPop(false); state.sig.params = null; sync(); return; }
        var list = $('.sxs-list', el.params);
        if (list && pop.parentNode !== list) list.appendChild(pop);
        retitle();
      }).observe(pop, { attributes: true, attributeFilter: ['class', 'style'], childList: true });
      // Pro Studio re-attaches the list to <body> each time it opens a level.
      new MutationObserver(function () {
        var list = state.list === 'pop' && $('.sxs-list', el.params);
        if (list && pop.parentNode !== list && pop.classList.contains('show')) list.appendChild(pop);
      }).observe(document.body, { childList: true });
    }
  }

  // ---------------------------------------------------------------- events
  function press(node, e) {
    if (!node) return;
    stop(e);
    node.click();
  }

  function onClick(e) {
    var tg = e.target;
    if (!tg || !tg.closest) return;
    var ui = tg.closest('[data-sxs-ui]');
    if (ui) { stop(e); S.setStudioUi(savedUi() === 'pro' ? 'standard' : 'pro'); return; }
    if (!active()) return;
    if (tg.closest('.sxs-theme')) { stop(e); if (S.cycleStudioTheme) S.cycleStudioTheme(e); return; }

    var mode = tg.closest('[data-sxs-mode]');
    if (mode) { stop(e); closeParams(); S.genAction(mode.dataset.sxsMode); state.sig = {}; sync(); return; }
    var chip = tg.closest('[data-sxs-chip]');
    if (chip) { closeParams(); press(el.chipNodes && el.chipNodes[Number(chip.dataset.sxsChip)], e); state.sig.modes = null; setTimeout(sync, 60); return; }

    var remove = tg.closest('[data-sxs-remove]');
    if (remove) { stop(e); bridge().removeAttachment(remove.dataset.sxsRemove); state.sig.atts = null; sync(); return; }

    var tab = tg.closest('[data-sxs-tab]');
    if (tab) { stop(e); showTab(tab.dataset.sxsTab); return; }
    var frame = tg.closest('[data-sxs-frame]');
    if (frame) {
      stop(e);
      // Same as pressing the frame card in Pro: it becomes the upload target.
      bridge().setUploadTarget(frame.dataset.sxsFrame);
      if (state.tab !== 'history') showTab('history');
      else if (S.openUploadPanel) { switching = true; S.openUploadPanel(); switching = false; }
      state.sig.frames = null;
      renderFrames();
      return;
    }
    if (tg.closest('[data-sxs="sheet-close"]') || tg === el.sheet) { stop(e); closeSheet(); return; }

    var step = tg.closest('[data-sxs-step]');
    if (step) { stop(e); var b = bridge(); b.setImageCount(b.imageCount() + Number(step.dataset.sxsStep)); state.sig.params = null; sync(); return; }
    var row = tg.closest('[data-sxs-row]');
    if (row) {
      var def = el.rows && el.rows[Number(row.dataset.sxsRow)];
      var btn = def && rowButton(def);
      if (!btn) return;
      stop(e);
      if (def.duration && bridge().musicDuration().supported) { state.list = 'duration'; state.durDraft = null; state.sig.params = null; sync(); return; }
      btn.click();
      hostPop(def.label);
      return;
    }

    var action = tg.closest('[data-sxs]');
    if (!action) return;
    var name = action.dataset.sxs;
    var m = bridge().mode();
    if (name === 'menu') { stop(e); S.toggleHistory(e); }
    else if (name === 'home') press(pro.home, e);
    else if (name === 'model') { closeParams(); press(pro.model, e); }
    else if (name === 'vocal') press($('#musicVocalButton'), e);
    else if (name === 'mic') press(pro.mic, e);
    else if (name === 'send') { closeParams(); press(pro.send, e); }
    else if (name === 'settings') {
      stop(e);
      if (m === 'voice') { closeParams(); S.openVoiceList(e); return; }
      if (state.params) closeParams(); else openParams();
      sync();
    }
    else if (name === 'music-settings') press($('.studio-control-row .image-settings-pill.music-only', pro.composer), e);
    else if (name === 'list-back') {
      stop(e);
      if (state.list === 'pop') unhostPop(true); else { state.list = null; state.durDraft = null; }
      state.sig.params = null;
      sync();
    }
    else if (name === 'dur-save') {
      stop(e);
      bridge().setMusicDuration(state.durDraft == null ? bridge().musicDuration().seconds : state.durDraft);
      state.list = null;
      state.durDraft = null;
      state.sig.params = null;
      sync();
    }
    else if (name === 'plus') {
      stop(e);
      closeParams();
      if (m === 'image') openSheet();
      else if (m === 'video') {
        if (bridge().videoSection() === 'edit') press($('#videoEditUploadButton'), e);
        else openSheet();
      }
      else if (m === 'music') S.openMusicUpload(e);
      else if (m === 'voice') S.openVoiceUpload(e);
      else S.openNativeFilePicker('text_media');
    }
  }

  function onInput(e) {
    var d = e.target && e.target.closest && e.target.closest('[data-sxs-dur]');
    if (!d || !active()) return;
    var info = bridge().musicDuration();
    var value = state.durDraft == null ? info.seconds : state.durDraft;
    var mm = Math.floor(value / 60);
    var ss = value % 60;
    if (d.dataset.sxsDur === 'm') mm = Number(d.value); else ss = Number(d.value);
    if (mm >= info.maxMinutes) { mm = info.maxMinutes; ss = 0; }
    state.durDraft = mm * 60 + ss;
    var which = d.dataset.sxsDur;
    renderDuration();
    var again = $('[data-sxs-dur="' + which + '"]', el.params);
    if (again) again.focus();
  }

  // Version slider: drag or tap, snaps to the nearest version.
  var slider = null;
  function pickVersion(ev) {
    var track = slider && $('.sxs-ver-track', slider);
    var v = bridge().textVersions();
    if (!track || v.items.length <= 1) return;
    var r = track.getBoundingClientRect();
    var share = Math.max(0, Math.min(1, (ev.clientX - r.left - 14) / (r.width - 28)));
    var item = v.items[Math.round(share * (v.items.length - 1))];
    if (item && item.id !== v.activeId) {
      bridge().pickTextVersion(item.id);
      state.sig.params = null;
      renderParams('text');
      slider = $('[data-sxs-slider]', el.params);
    }
  }
  function onSliderDown(e) {
    var s = e.target.closest && e.target.closest('[data-sxs-slider]');
    if (!s) return;
    slider = s;
    pickVersion(e);
  }
  function onSliderMove(e) { if (slider) pickVersion(e); }

  // ---------------------------------------------------------------- boot
  var boot = setInterval(function () {
    if (mounted) return clearInterval(boot);
    if (mount()) clearInterval(boot);
  }, 200);
})();
