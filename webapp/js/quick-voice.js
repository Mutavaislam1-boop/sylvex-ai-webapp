
function __svLocaleFormat(value,method,args){var l=globalThis.SylvexLocale;return l&&l.formatValue?l.formatValue(value,method,args):value[method].apply(value,["en"].concat(args.slice(1)));}

function __svLocaleText(key,values,source){var l=globalThis.SylvexLocale;return l?l.copy(key,values,source):String(source).replace(/\{([A-Za-z_][A-Za-z_0-9]*)\}/g,function(m,k){return values&&Object.prototype.hasOwnProperty.call(values,k)?String(values[k]):m;});}

function __svLocaleJoinText(key,values,source){return __svLocaleText(key,values,source);}

function __svLocaleAssign(node,property,read){var l=globalThis.SylvexLocale;if(l&&l.assign)return l.assign(node,property,read);var value=read();node[property]=value;return value;}

function __svLocaleAttr(node,name,read){var l=globalThis.SylvexLocale;if(l&&l.attribute)return l.attribute(node,name,read);node.setAttribute(name,read());}

function __svLocalePhrase(value){var l=globalThis.SylvexLocale;return l?l.staticCopy(value):value;}
// Quick Access → Voice: dialogue builder.
// Each block is one turn of the dialogue with its own voice; the colour of a
// block belongs to its voice. The parent page (cabinet.js) owns the voice
// library, billing, generation and history; this module only talks to it
// through same-origin postMessage.
(function () {
  const PALETTE = ['#2f6fe0', '#e0782f', '#2e9b5f', '#8e44c9', '#c23d7a', '#1f9aa5', '#b8962a', '#c94444', '#4b55c9', '#6f8f2e'];
  const SPEEDS = ['0.75', '1', '1.25', '1.5', '2'];
  const MAX_CHARS = 2000;
  const MAX_VOICES = 10;

  const state = {
    root: null,
    voices: [],
    voicesLoaded: false,
    models: [{ id: 'elevenlabs_eleven_v3', get label(){return __svLocaleText("ui.57461705f0751e0f",null,"ElevenLabs Eleven v3");}, icon: '', audioTags: [] }],
    modelId: 'elevenlabs_eleven_v3',
    blocks: [],
    selectedKey: '',
    filter: 'all',
    query: '',
    history: [],
    historyLoaded: false,
    user: null,
    job: '',
    scriptJob: '',
    fullKey: '',
    emotionKey: '',
    audioUrl: '',
    audioTitle: '',
    aiMode: false,
    speed: '1',
    collapsed: false,
    cube: null,
    zoom: 100,
    recognition: null,
    seq: 0,
  };
  const ICONS = {
    swap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.7"/><path d="M20 4v4.7h-4.7"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.3"/><path d="M4 20v-4.7h4.7"/></svg>',
    remove: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>',
    emotion: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1.9 2 5.1 2 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/></svg>',
    expand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>',
    collapse: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10h-6V4M4 14h6v6M14 10l7-7M10 14l-7 7"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.8L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.7z"/><path d="M18 15l.8 2.2 2.2.8-2.2.8L18 21l-.8-2.2-2.2-.8 2.2-.8z"/></svg>',
    mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="qv-fill" d="M12 4.5 18.5 11h-4.25v8.5h-4.5V11H5.5z"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h10v8H8l-4 4V5z"/><path d="M14 8h6v9h-3l-3 3"/></svg>',
  };
  const DRAWER_QUERY = '(max-width:900px)';
  // Wide screens only: the composer folds into a cube and the board zooms.
  const ZOOM = { min: 70, max: 150, step: 10 };
  const CUBE = 52;
  const CUBE_EDGE = 12;
  const LAYOUT_KEY = 'sylvex-dialogue-layout';
  const colorOf = new Map();
  const preview = new Audio();

  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const safeUrl = (value) => {
    const url = String(value || '').trim();
    if (!url) return '';
    if (url.startsWith('/') && !url.startsWith('//')) return url;
    try {
      const parsed = new URL(url, location.href);
      return parsed.protocol === 'https:' || parsed.origin === location.origin ? parsed.href : '';
    } catch (_) {
      return '';
    }
  };
  const $ = (selector) => state.root && state.root.querySelector(selector);
  const post = (data) => window.parent.postMessage(Object.assign({ source: 'sylvex-knowledge' }, data), location.origin);
  const newKey = () => 'b' + (++state.seq) + Math.random().toString(36).slice(2, 6);
  const voiceById = (id) => state.voices.find((voice) => voice.id === id) || null;
  const blockByKey = (key) => state.blocks.find((block) => block.key === key) || null;
  const model = () => state.models.find((item) => item.id === state.modelId) || state.models[0];
  const formatTime = (seconds) => {
    const value = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
    return String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
  };

  function colorFor(voiceId) {
    if (!voiceId) return '';
    if (!colorOf.has(voiceId)) colorOf.set(voiceId, PALETTE[colorOf.size % PALETTE.length]);
    return colorOf.get(voiceId);
  }

  function avatarMarkup(voice, name) {
    const src = voice && safeUrl(voice.avatar);
    if (src) return '<img src="' + esc(src) + '" alt="" loading="lazy">';
    return '<span>' + esc(String((voice && voice.name) || name || 'S').slice(0, 2).toUpperCase()) + '</span>';
  }

  function notice(text) {
    const box = $('#qvNotice');
    if (!box) return;
    box.textContent = text;
    box.hidden = !text;
    clearTimeout(notice.timer);
    if (text) notice.timer = setTimeout(() => { box.hidden = true; }, 4200);
  }

  // ---------------------------------------------------------------- markup

  function shell() {
    return ("<div class=\"qv\" id=\"qv\"><section class=\"qv-main\"><button type=\"button\" class=\"qt-menu-btn\" data-qv-history aria-label=\"История диалогов\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;studio.dialog_history&quot;}\"><span></span><span></span><span></span></button><button type=\"button\" class=\"qv-voices-btn\" data-qv-lib-open data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;heading.voices&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Голоса</button><div class=\"qv-notice\" id=\"qvNotice\" role=\"status\" hidden></div><div class=\"qv-board\" id=\"qvBoard\"></div><div class=\"qv-zoom\" id=\"qvZoom\"><button type=\"button\" data-qv-zoom=\"-1\" aria-label=\"Уменьшить\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;edit.zoom_out&quot;}\">−</button><input id=\"qvZoomRange\" type=\"range\" min=\""+(ZOOM.min)+"\" max=\""+(ZOOM.max)+"\" step=\""+(ZOOM.step)+"\" value=\"100\" aria-label=\"Масштаб рабочей области\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;ui.15b885f30a36b22d&quot;}\"><button type=\"button\" data-qv-zoom=\"1\" aria-label=\"Увеличить\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;edit.zoom_in&quot;}\">+</button><output id=\"qvZoomValue\">100%</output></div><div class=\"qv-cube\" id=\"qvCube\" hidden><button type=\"button\" class=\"qv-cube-face\" data-qv-cube aria-label=\"Блок ввода (перетащите или нажмите, чтобы раскрыть)\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;ui.9b53d3c5377dd055&quot;}\">"+(ICONS.chat)+"<i></i></button><div class=\"qv-cube-actions\"><button type=\"button\" data-qv-expand-composer>"+(ICONS.expand)+"<span data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;v.expand&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Раскрыть</span></button><button type=\"button\" class=\"is-main\" data-qv-generate>"+(ICONS.send)+"<span data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;ui.ab5e1191a766954c&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Сгенерировать</span></button></div></div><div class=\"qv-bottom\"><section class=\"qv-pb\" id=\"qvComposer\"><div class=\"qv-pb-field\"><canvas class=\"qv-pb-sparks\" aria-hidden=\"true\"></canvas><div class=\"qv-pb-corner\"><button type=\"button\" class=\"qv-pb-ic qv-pb-add\" data-qv-add aria-label=\"Добавить блок\" title=\"Добавить блок\" data-i18n-attrs=\"{&quot;title&quot;:&quot;tools.add_block&quot;,&quot;aria-label&quot;:&quot;tools.add_block&quot;}\">"+(ICONS.plus)+"</button><button type=\"button\" class=\"qv-pb-ic qv-pb-fold\" data-qv-collapse aria-label=\"Свернуть\" title=\"Свернуть\" data-i18n-attrs=\"{&quot;title&quot;:&quot;v.collapse&quot;,&quot;aria-label&quot;:&quot;v.collapse&quot;}\">"+(ICONS.collapse)+"</button></div><textarea id=\"qvAiBrief\" rows=\"2\" maxlength=\"2000\" disabled aria-label=\"Описание диалога для AI\" placeholder=\"Нажмите «Текст с ИИ», чтобы описать диалог\" data-i18n-attrs=\"{&quot;placeholder&quot;:&quot;ui.2f5ef0006467837f&quot;,&quot;aria-label&quot;:&quot;ui.7094d3be8358d276&quot;}\"></textarea><div class=\"qv-pb-bar\"><div class=\"qv-model\" id=\"qvModel\"></div><button type=\"button\" class=\"qv-pb-pick qv-ai-btn\" data-qv-ai aria-pressed=\"false\">"+(ICONS.spark)+"<span data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;nav.with_ai&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Текст с ИИ</span></button><span class=\"qv-pb-gap\"></span><button type=\"button\" class=\"qv-pb-ic\" data-qv-mic aria-label=\"Надиктовать описание\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;studio.dictate&quot;}\">"+(ICONS.mic)+"</button><button type=\"button\" class=\"qv-pb-send\" data-qv-generate aria-label=\"Сгенерировать\" disabled data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;ui.ab5e1191a766954c&quot;}\">"+(ICONS.send)+"</button></div></div></section>"+(player())+"</div></section><aside class=\"qv-lib\" id=\"qvLib\" aria-label=\"Библиотека голосов\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;ui.772bbdb264810314&quot;}\"><div class=\"qv-lib-head\"><b data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;heading.voices&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Голоса</b></div><button type=\"button\" class=\"qv-lib-close\" data-qv-lib-close aria-label=\"Закрыть голоса\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;editor.close_voices&quot;}\">×</button><label class=\"qv-search\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"m20 20-3.5-3.5\"/></svg><input id=\"qvSearch\" type=\"search\" placeholder=\"Поиск голосов\" autocomplete=\"off\" data-i18n-attrs=\"{&quot;placeholder&quot;:&quot;ui.c538ccf9e67a22eb&quot;}\"></label><div class=\"qv-filters\" role=\"tablist\"><button type=\"button\" data-qv-filter=\"all\" class=\"is-active\" data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;see_all&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Все</button><button type=\"button\" data-qv-filter=\"female\" data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;v.female_voices&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Женские</button><button type=\"button\" data-qv-filter=\"male\" data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;v.male_voices&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Мужские</button></div><div class=\"qv-lib-hint\" id=\"qvLibHint\"></div><div class=\"qv-voice-list\" id=\"qvVoiceList\"></div></aside><div class=\"qv-lib-backdrop\" data-qv-lib-close hidden></div>"+(historyDrawer())+"<div class=\"qv-emo-menu\" id=\"qvEmoMenu\" hidden></div><div class=\"qv-full\" id=\"qvFull\" hidden></div></div>");
  }

  function player() {
    return ("<div class=\"qv-player\" id=\"qvPlayer\" data-empty=\"1\" hidden><button type=\"button\" class=\"qv-play\" data-qv-play aria-label=\"Воспроизвести\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;copy.play&quot;}\">▶</button><time id=\"qvCurrent\">00:00</time><input id=\"qvSeek\" type=\"range\" min=\"0\" max=\"1000\" value=\"0\" step=\"1\" aria-label=\"Позиция\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;v.position&quot;}\"><time id=\"qvDuration\">00:00</time><label class=\"qv-volume\" aria-label=\"Громкость\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;tools.volume&quot;}\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 9v6h4l5 4V5L8 9H4z\"/><path d=\"M16.5 8.5a5 5 0 0 1 0 7\"/></svg><input id=\"qvVolume\" type=\"range\" min=\"0\" max=\"1\" step=\"0.05\" value=\"1\"></label><div class=\"qv-speed\"><button type=\"button\" class=\"qv-speed-btn\" id=\"qvSpeed\" data-qv-speed-open aria-haspopup=\"listbox\" aria-label=\"Скорость воспроизведения\" data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;ui.a048e640908046be&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;ui.894c8369a892db90&quot;}\">1x</button><div class=\"qv-speed-menu\" id=\"qvSpeedMenu\" role=\"listbox\" hidden>"+(SPEEDS.slice().reverse().map((speed) => ("<button type=\"button\" role=\"option\" data-qv-speed=\""+(speed)+"\""+(speed === '1' ? ' class="is-selected"' : '')+" data-i18n-dynamic=\"{&quot;0&quot;:{&quot;key&quot;:&quot;ui.a8fd7ec94f35fd13&quot;,&quot;source&quot;:&quot;{value2}x&quot;,&quot;variable&quot;:&quot;value2&quot;}}\">"+(speed)+"x</button>")).join(''))+"</div></div><button type=\"button\" class=\"qv-download\" data-qv-download aria-label=\"Скачать\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;common.download&quot;}\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14\"/></svg></button><audio id=\"qvAudio\" preload=\"metadata\"></audio></div>");
  }

  function historyDrawer() {
    return '<div class="qt-backdrop" data-qv-history-close hidden></div>'
      + "<aside class=\"qt-drawer qv-drawer\" id=\"qvDrawer\" aria-hidden=\"true\"><div class=\"qt-drawer-top\"><b class=\"qm-drawer-title\" data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;detail.my_chats&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Мои диалоги</b>"
      + "<button class=\"qt-collapse\" type=\"button\" data-qv-history-close aria-label=\"Скрыть историю\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;editor.hide_history&quot;}\">‹</button></div>"
      + "<button type=\"button\" class=\"qv-new\" data-qv-new data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;ui.fbc05cd082163b35&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">＋ Новый диалог</button>"
      + '<div class="qt-list" id="qvHistory"></div><button class="qt-user" type="button" data-qv-account id="qvUser"></button></aside>';
  }

  function renderModel() {
    const host = $('#qvModel');
    if (!host) return;
    const current = model();
    const logo = (item) => (safeUrl(item.icon) ? '<img class="qm-model-logo" src="' + esc(safeUrl(item.icon)) + '" alt="" data-fallback-hide>' : '');
    host.innerHTML = ("<button type=\"button\" class=\"qt-model-trigger qv-model-btn\" data-qv-model-open aria-haspopup=\"listbox\">"+(logo(current))+"<b>"+(esc(current.label))+"</b><i>⌄</i></button><div class=\"qv-model-menu\" id=\"qvModelMenu\" hidden>"+(state.models.map((item) => ("<button type=\"button\" data-qv-model=\""+(esc(item.id))+"\""+(item.id === current.id ? ' class="is-selected"' : '')+">"+(logo(item))+"<span>"+(esc(item.label))+"</span><i>✓</i></button>")).join(''))+"</div>");
  }

  function voiceMatches(voice, used) {
    if (voice.missing && !used) return false;
    const gender = String(voice.gender || '').toLowerCase();
    if (state.filter === 'female' && gender !== 'female') return false;
    if (state.filter === 'male' && gender !== 'male') return false;
    const query = state.query.trim().toLowerCase();
    if (!query) return true;
    return [voice.name, voice.accent, voice.gender].some((value) => String(value || '').toLowerCase().includes(query));
  }

  function usedVoiceIds() {
    return Array.from(new Set(state.blocks.map((block) => block.voiceId).filter(Boolean)));
  }

  function voiceRow(voice, used) {
    return ("<div class=\"qv-voice"+(used ? ' is-used' : '')+"\""+(used ? ' style="--qv-c:' + colorFor(voice.id) + '"' : '')+""+(voice.missing ? '' : ' draggable="true"')+" data-qv-voice=\""+(esc(voice.id))+"\" role=\"button\" tabindex=\"0\"><i>"+(avatarMarkup(voice))+"</i><span><b>"+(esc(voice.name))+"</b>"+(voice.accent ? '<small>' + esc(voice.accent) + '</small>' : '')+"</span>"+(voice.previewUrl ? '<button type="button" class="qv-voice-play" data-qv-preview="' + esc(voice.id) + '" aria-label="Прослушать ' + esc(voice.name) + '">▶</button>' : '')+"</div>");
  }

  function renderVoices() {
    const host = $('#qvVoiceList');
    if (!host) return;
    const usedIds = usedVoiceIds();
    const used = usedIds.map(voiceById).filter((voice) => voice && voiceMatches(voice, true));
    const rest = state.voices.filter((voice) => !usedIds.includes(voice.id) && voiceMatches(voice));
    if (!state.voicesLoaded) host.innerHTML = "<p class=\"qv-muted\" data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;surface.loading_voices&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Загрузка голосов…</p>";
    else if (!used.length && !rest.length) host.innerHTML = "<p class=\"qv-muted\" data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;surface.no_voices&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Голоса не найдены</p>";
    else host.innerHTML = used.map((voice) => voiceRow(voice, true)).join('')
      + (used.length && rest.length ? '<hr class="qv-voice-sep">' : '')
      + rest.map((voice) => voiceRow(voice, false)).join('');
    renderLibHint();
  }

  function renderLibHint() {
    const hint = $('#qvLibHint');
    if (!hint) return;
    const block = blockByKey(state.selectedKey);
    __svLocaleAssign(hint,"textContent",()=>(block ? __svLocaleJoinText("ui.eb2b016305439fef",{value0:(''+(state.blocks.indexOf(block) + 1))},"Выберите голос для реплики {value0}") : __svLocaleText("ui.c391006dce0a2878",null,"Перетащите голос на блок или выберите блок и нажмите на голос")));
    hint.classList.toggle('is-active', !!block);
  }

  function blockMarkup(block, index) {
    const voice = voiceById(block.voiceId);
    const filled = !!block.voiceId;
    const color = filled ? colorFor(block.voiceId) : '';
    const name = filled ? ((voice && voice.name) || block.voiceName || 'Голос') : '';
    const tags = (model().audioTags || []).length;
    return ("<article class=\"qv-block"+(filled ? ' is-filled' : ' is-empty')+""+(block.key === state.selectedKey ? ' is-selected' : '')+""+(block.invalid ? ' is-invalid' : '')+""+(index % 2 ? ' is-right' : '')+"\" data-qv-block=\""+(esc(block.key))+"\""+(color ? ' style="--qv-c:' + color + '"' : '')+"><button type=\"button\" class=\"qv-remove\" data-qv-delete=\""+(esc(block.key))+"\" aria-label=\"Удалить блок\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;ui.13a10b16f297d338&quot;}\">"+(ICONS.remove)+"</button><header>"+(voiceArea(block, voice, name))+"<span class=\"qv-spacer\"></span>"+(tags ? ("<button type=\"button\" class=\"qv-ic\" data-qv-emotions=\""+(esc(block.key))+"\" aria-label=\"Эмоции\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;ui.2497aee30b56b56a&quot;}\">"+(ICONS.emotion)+"</button>") : '')+"<button type=\"button\" class=\"qv-ic\" data-qv-expand=\""+(esc(block.key))+"\" aria-label=\"Развернуть на весь экран\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;ui.b33934c930b216f0&quot;}\">"+(ICONS.expand)+"</button></header><textarea data-qv-text=\""+(esc(block.key))+"\" rows=\"3\" placeholder=\"Текст реплики…\" aria-label=\"Текст реплики "+(index + 1)+"\" data-i18n-attrs=\"{&quot;placeholder&quot;:&quot;ui.ba2f3a516965ea23&quot;}\">"+(esc(block.text))+"</textarea></article>");
  }

  function voiceArea(block, voice, name) {
    if (!block.voiceId) {
      return ("<button type=\"button\" class=\"qv-slot qv-pick\" data-qv-pick=\""+(esc(block.key))+"\"><i class=\"qv-plus\">+</i><b data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;ui.3e412447b2c37bd2&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Выбрать голос</b></button>"+(block.hint ? '<span class="qv-hint">' + esc(block.hint) + '</span>' : '')+"");
    }
    return ("<span class=\"qv-slot\"><i>"+(avatarMarkup(voice, name))+"</i><b>"+(esc(name))+"</b></span>"+(voice && voice.previewUrl ? ("<button type=\"button\" class=\"qv-round\" data-qv-preview=\""+(esc(block.voiceId))+"\" aria-label=\"Прослушать голос\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;ui.adc537d82ce2cb73&quot;}\">▶</button>") : '')+"<button type=\"button\" class=\"qv-ic qv-swap\" data-qv-swap=\""+(esc(block.key))+"\" aria-label=\"Сменить голос\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;ui.bda0c005755ac375&quot;}\">"+(ICONS.swap)+"</button>");
  }

  function renderBoard() {
    const board = $('#qvBoard');
    if (!board) return;
    if (!state.blocks.length) {
      board.innerHTML = "<div class=\"qv-empty\"><b data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;detail.empty_chat&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Пустой диалог</b><span data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;ui.b217a331beb524b2&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Нажмите ＋, чтобы написать первую реплику, или создайте текст с ИИ.</span></div>";
    } else {
      board.innerHTML = state.blocks.map(blockMarkup).join('');
      board.querySelectorAll('textarea[data-qv-text]').forEach(autoGrow);
    }
    if (state.blocks.length && state.aiMode) setAiMode(false);
    renderCounter();
    renderVoices();
  }

  // Generate is muted until it can actually run: a description in AI Text
  // mode, otherwise at least one block with a voice and text.
  function canGenerate() {
    if (state.job || state.scriptJob) return false;
    if (state.aiMode) return !!(($('#qvAiBrief') || {}).value || '').trim();
    return state.blocks.some((block) => block.voiceId && block.text.trim());
  }

  function renderCounter() {
    const chars = state.blocks.reduce((sum, block) => sum + block.text.trim().length, 0);
    const button = $('[data-qv-generate]');
    const ready = canGenerate();
    const label = state.job ? 'Озвучиваем…' : state.scriptJob ? 'Пишем диалог…' : 'Сгенерировать';
    state.root.querySelectorAll('[data-qv-generate]').forEach((node) => {
      node.disabled = !ready;
      node.classList.toggle('is-busy', !!(state.job || state.scriptJob));
      node.classList.toggle('is-armed', ready);
      __svLocaleAttr(node,"aria-label",()=>(__svLocalePhrase(label)));
      __svLocaleAssign(node,"title",()=>(state.aiMode ? __svLocalePhrase(label) : __svLocalePhrase(label) + ' · ' + chars + ' / ' + MAX_CHARS + __svLocaleText("v.characters",null," символов")));
    });
    const cubeLabel = $('.qv-cube-actions .is-main span');
    if (cubeLabel) __svLocaleAssign(cubeLabel,"textContent",()=>(__svLocalePhrase(label)));
    const cube = $('#qvCube');
    if (cube) cube.classList.toggle('is-busy', !!(state.job || state.scriptJob));
  }

  function setAiMode(on) {
    state.aiMode = !!on;
    const button = $('[data-qv-ai]');
    const field = $('#qvAiBrief');
    if (button) { button.classList.toggle('is-active', state.aiMode); button.setAttribute('aria-pressed', state.aiMode ? 'true' : 'false'); }
    if (field) {
      field.disabled = !state.aiMode;
      __svLocaleAssign(field,"placeholder",()=>(state.aiMode ? __svLocaleText("actionmore.describe_dialog",null,"Опишите диалог для ИИ…") : __svLocaleText("ui.2f5ef0006467837f",null,"Нажмите «Текст с ИИ», чтобы описать диалог")));
      if (state.aiMode) field.focus();
    }
    const composer = $('#qvComposer');
    if (composer) composer.toggleAttribute('data-ai', state.aiMode);
    const cube = $('#qvCube');
    if (cube) cube.classList.toggle('is-ai', state.aiMode);
    if (state.aiMode) startSparks(); else stopSparks();
    renderCounter();
  }

  // ------------------------------------------------- AI text: the sparks
  // The PromptBar's sparks: while «Текст с ИИ» is on, small glowing dots
  // rise through the composer; typing speeds them up for a moment.
  const sparks = { raf: 0, energy: 0, strokes: 0, observer: null };

  function startSparks() {
    const canvas = $('.qv-pb-sparks');
    if (!canvas || sparks.raf || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const parts = [];
    let w = 0;
    let h = 0;
    let last = performance.now();
    let due = 0;
    let speed = 1;
    let pulse = 0;
    const color = getComputedStyle(canvas).color || '#b39dff';
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const spawn = (burst) => parts.push({
      x: Math.random() * w, y: burst ? h * (0.2 + Math.random() * 0.8) : h + 3, r: 0.9 + Math.random() * 1.1,
      vy: -(7 + Math.random() * 9), sway: (Math.random() - 0.5) * 10, phase: Math.random() * Math.PI * 2,
      life: burst ? Math.random() * 1.2 : 0, span: 2.4 + Math.random() * 2.4,
    });
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      sparks.energy *= Math.exp(-dt / 0.8);
      pulse *= Math.exp(-dt / 0.16);
      if (sparks.strokes > 0) { sparks.strokes = 0; pulse = 1; }
      const energy = sparks.energy;
      speed += (1 + energy * 6 - speed) * (1 - Math.exp(-dt / 0.15));
      due += dt;
      while (due > 0.14) { due -= 0.14; if (parts.length < 30) spawn(false); }
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 6 + energy * 10 + pulse * 6;
      for (let i = parts.length - 1; i >= 0; i -= 1) {
        const p = parts[i];
        p.life += dt;
        if (p.life > p.span) { parts.splice(i, 1); continue; }
        const k = p.life / p.span;
        const twinkle = 0.7 + 0.3 * Math.sin((now / 160) * (1 + energy) + p.phase);
        p.y += p.vy * dt * speed;
        if (p.y < -4) { p.y = h + 3; p.x = Math.random() * w; }
        const edge = Math.min(1, Math.max(0, p.y / 14), Math.max(0, (h - p.y) / 14));
        ctx.globalAlpha = Math.min(1, Math.sin(k * Math.PI) * (0.9 + energy * 0.25) * twinkle) * edge;
        ctx.beginPath();
        ctx.arc(p.x + Math.sin((now / 900) * (1 + energy * 0.8) + p.phase) * p.sway, p.y, p.r * twinkle * (1 + energy * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      sparks.raf = requestAnimationFrame(tick);
    };
    resize();
    for (let i = 0; i < 26; i += 1) spawn(true);
    sparks.observer = window.ResizeObserver ? new ResizeObserver(resize) : null;
    if (sparks.observer) sparks.observer.observe(canvas);
    sparks.clear = () => ctx.clearRect(0, 0, w, h);
    sparks.raf = requestAnimationFrame(tick);
  }

  function stopSparks() {
    if (sparks.raf) cancelAnimationFrame(sparks.raf);
    sparks.raf = 0;
    if (sparks.observer) sparks.observer.disconnect();
    sparks.observer = null;
    if (sparks.clear) sparks.clear();
  }

  // ------------------------------------- AI text: dictating the description
  function toggleDictation() {
    const button = $('[data-qv-mic]');
    if (state.recognition) { state.recognition.stop(); return; }
    if (!state.aiMode) { notice(__svLocaleText("ui.a603847223cd9966",null,"Включите «Текст с ИИ», чтобы надиктовать описание диалога")); return; }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { notice(__svLocaleText("ui.65b2ea84cb66ccb2",null,"Голосовой ввод не поддерживается в этом браузере")); return; }
    const recognition = new Recognition();
    state.recognition = recognition;
    recognition.lang = navigator.language || 'ru-RU';
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const field = $('#qvAiBrief');
      const text = Array.from(event.results).map((result) => (result[0] && result[0].transcript) || '').join(' ').trim();
      if (field && text) { field.value = (field.value ? field.value + ' ' : '') + text; field.dispatchEvent(new Event('input', { bubbles: true })); }
    };
    recognition.onerror = (event) => { if (event.error === 'not-allowed' || event.error === 'service-not-allowed') notice(__svLocaleText("ui.02c44775e0d3c197",null,"Разрешите доступ к микрофону")); };
    recognition.onend = () => { state.recognition = null; if (button) button.classList.remove('is-live'); };
    try { recognition.start(); if (button) button.classList.add('is-live'); } catch (_) { state.recognition = null; notice(__svLocaleText("ui.ed94407c90c49ee8",null,"Голосовой ввод сейчас недоступен")); }
  }

  // ------------------------------- wide screens: the cube and the zoom
  const wide = () => !window.matchMedia(DRAWER_QUERY).matches;

  function saveLayout() {
    try { localStorage.setItem(LAYOUT_KEY, JSON.stringify({ collapsed: state.collapsed, cube: state.cube, zoom: state.zoom })); } catch (_) {}
  }

  function loadLayout() {
    try {
      const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null');
      if (!saved) return;
      state.collapsed = !!saved.collapsed;
      state.cube = saved.cube && Number.isFinite(saved.cube.x) && Number.isFinite(saved.cube.y) ? saved.cube : null;
      if (Number.isFinite(saved.zoom)) state.zoom = Math.min(ZOOM.max, Math.max(ZOOM.min, saved.zoom));
    } catch (_) {}
  }

  function setZoom(value) {
    state.zoom = Math.min(ZOOM.max, Math.max(ZOOM.min, Math.round(Number(value) / ZOOM.step) * ZOOM.step || 100));
    const board = $('#qvBoard');
    if (board) board.style.zoom = wide() ? String(state.zoom / 100) : '';
    const range = $('#qvZoomRange');
    if (range) { range.value = String(state.zoom); range.style.setProperty('--qv-zoom-fill', ((state.zoom - ZOOM.min) / (ZOOM.max - ZOOM.min) * 100) + '%'); }
    const out = $('#qvZoomValue');
    if (out) out.textContent = state.zoom + '%';
    saveLayout();
  }

  // The area the cube moves in: the workspace above the player.
  function cubeBounds() {
    const main = $('.qv-main');
    const player = $('#qvPlayer');
    const width = main ? main.clientWidth : 0;
    let height = main ? main.clientHeight : 0;
    if (player && !player.hidden && main) height = Math.min(height, player.getBoundingClientRect().top - main.getBoundingClientRect().top);
    return { minX: CUBE_EDGE, minY: CUBE_EDGE, maxX: Math.max(CUBE_EDGE, width - CUBE - CUBE_EDGE), maxY: Math.max(CUBE_EDGE, height - CUBE - CUBE_EDGE) };
  }

  // A released cube sticks to the nearest edge of the workspace.
  function snapCube(x, y) {
    const b = cubeBounds();
    const cx = Math.min(b.maxX, Math.max(b.minX, x));
    const cy = Math.min(b.maxY, Math.max(b.minY, y));
    const gaps = [[cx - b.minX, 'left'], [b.maxX - cx, 'right'], [cy - b.minY, 'top'], [b.maxY - cy, 'bottom']].sort((a, c) => a[0] - c[0]);
    const side = gaps[0][1];
    return { x: side === 'left' ? b.minX : side === 'right' ? b.maxX : cx, y: side === 'top' ? b.minY : side === 'bottom' ? b.maxY : cy };
  }

  function placeCube(animate) {
    const cube = $('#qvCube');
    if (!cube) return;
    const b = cubeBounds();
    if (!state.cube) state.cube = { x: b.maxX, y: b.maxY };
    const at = snapCube(state.cube.x, state.cube.y);
    state.cube = at;
    cube.classList.toggle('is-animating', !!animate);
    cube.style.transform = 'translate(' + at.x + 'px,' + at.y + 'px)';
    const main = $('.qv-main');
    cube.classList.toggle('opens-right', !!main && at.x < main.clientWidth / 2);
  }

  function setCollapsed(on) {
    state.collapsed = !!on && wide();
    const root = $('#qv');
    if (root) root.classList.toggle('is-folded', state.collapsed);
    const cube = $('#qvCube');
    if (cube) cube.hidden = !state.collapsed;
    if (state.collapsed) {
      placeCube(false);
      if (cube) cube.animate([{ opacity: 0, scale: '0.6' }, { opacity: 1, scale: '1' }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    } else {
      const composer = $('#qvComposer');
      if (composer) composer.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      if (state.aiMode) { stopSparks(); startSparks(); }
    }
    saveLayout();
  }

  // Dragging the cube; a press without a move opens the composer.
  function bindCube() {
    const face = $('[data-qv-cube]');
    const cube = $('#qvCube');
    if (!face || !cube) return;
    let drag = null;
    face.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      drag = { id: event.pointerId, sx: event.clientX, sy: event.clientY, x: state.cube.x, y: state.cube.y, moved: false };
      face.setPointerCapture(event.pointerId);
      cube.classList.remove('is-animating');
    });
    face.addEventListener('pointermove', (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.sx;
      const dy = event.clientY - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      cube.classList.add('is-dragging');
      const b = cubeBounds();
      state.cube = { x: Math.min(b.maxX, Math.max(b.minX, drag.x + dx)), y: Math.min(b.maxY, Math.max(b.minY, drag.y + dy)) };
      cube.style.transform = 'translate(' + state.cube.x + 'px,' + state.cube.y + 'px)';
    });
    const end = (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      const moved = drag.moved;
      drag = null;
      cube.classList.remove('is-dragging');
      if (moved) { placeCube(true); saveLayout(); } else setCollapsed(false);
    };
    face.addEventListener('pointerup', end);
    face.addEventListener('pointercancel', end);
    face.addEventListener('click', (event) => event.preventDefault());
    window.addEventListener('resize', () => {
      if (state.collapsed && !wide()) setCollapsed(false);
      else if (state.collapsed) placeCube(false);
      setZoom(state.zoom);
    });
  }

  // The player shows once a dialogue has been voiced.
  function resetPlayer() {
    const audio = $('#qvAudio');
    if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
    state.audioUrl = '';
    state.audioTitle = '';
    const playerNode = $('#qvPlayer');
    if (playerNode) { playerNode.hidden = true; playerNode.dataset.empty = '1'; }
    if (state.collapsed) placeCube(true);
  }

  function toggleAiMode() {
    if (state.scriptJob) return;
    if (!state.aiMode && state.blocks.length) {
      notice(__svLocaleText("ui.5d23c0577f575a1b",null,"Сначала очистите рабочую область: AI Text работает только с пустым диалогом"));
      return;
    }
    setAiMode(!state.aiMode);
  }

  function renderHistory() {
    const host = $('#qvHistory');
    if (host) {
      if (!state.historyLoaded) host.innerHTML = "<p class=\"qv-muted\" data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;copy.loading&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Загрузка…</p>";
      else if (!state.history.length) host.innerHTML = "<p class=\"qv-muted\" data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;ui.74c95011a9e2130a&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Здесь появятся озвученные диалоги</p>";
      else host.innerHTML = state.history.map((item, index) => ("<button type=\"button\" class=\"qv-history-item\" data-qv-open=\""+(index)+"\"><b>"+(esc(item.title || 'Диалог'))+"</b><small>"+(item.blocks.length)+" "+(plural(item.blocks.length))+""+(item.createdAt ? __svLocaleJoinText("ui.89adaf2a3a630f48",{value0:(''+(esc(formatDate(item.createdAt))))}," · {value0}") : '')+"</small></button>")).join('');
    }
    const card = $('#qvUser');
    const user = state.user;
    if (card && user) {
      const avatar = safeUrl(user.avatar);
      card.innerHTML = ("<i>"+(avatar ? '<img src="' + esc(avatar) + '" alt="">' : esc(user.initials || 'S'))+"</i><span><b>"+(esc(user.name))+"</b><small>"+(esc(user.handle))+"</small></span>"+(user.balance !== null && user.balance !== undefined ? '<em>' + __svLocaleFormat(Number(user.balance),"toLocaleString",[]) + ' ⚡️</em>' : '')+"");
    }
  }

  function plural(count) {
    const mod10 = count % 10, mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return 'реплика';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'реплики';
    return 'реплик';
  }

  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : __svLocaleFormat(date,"toLocaleDateString",['ru-RU',{ day: 'numeric', month: 'short' }]);
  }

  function autoGrow(field) {
    field.style.height = 'auto';
    field.style.height = Math.min(field.scrollHeight + 2, 320) + 'px';
  }

  // ---------------------------------------------------------------- blocks

  function addBlock(fields) {
    const block = Object.assign({ key: newKey(), voiceId: '', voiceName: '', text: '', hint: '', invalid: false }, fields || {});
    state.blocks.push(block);
    return block;
  }

  function createBlockWithVoice(voiceId) {
    const voice = voiceById(voiceId);
    if (!voice) return;
    const used = usedVoiceIds();
    if (!used.includes(voice.id) && used.length >= MAX_VOICES) {
      notice(__svLocaleJoinText("ui.26473c7b93c616fa",{value0:(''+(MAX_VOICES))},"В одном диалоге можно использовать до {value0} голосов"));
      return;
    }
    colorFor(voice.id);
    const block = addBlock({ voiceId: voice.id, voiceName: voice.name });
    state.selectedKey = block.key;
    renderBoard();
    if (window.matchMedia(DRAWER_QUERY).matches) toggleLibrary(false);
    const node = state.root.querySelector('[data-qv-block="' + CSS.escape(block.key) + '"]');
    if (node) {
      node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const field = node.querySelector('textarea');
      if (field && !window.matchMedia(DRAWER_QUERY).matches) field.focus({ preventScroll: true });
    }
  }

  function selectBlock(key, openLibrary) {
    state.selectedKey = key;
    state.root.querySelectorAll('.qv-block').forEach((node) => node.classList.toggle('is-selected', node.dataset.qvBlock === key));
    renderLibHint();
    if (openLibrary) toggleLibrary(true);
  }

  function assignVoice(key, voiceId) {
    const block = blockByKey(key);
    const voice = voiceById(voiceId);
    if (!block || !voice) return;
    const others = new Set(state.blocks.filter((item) => item !== block && item.voiceId).map((item) => item.voiceId));
    if (!others.has(voice.id) && others.size >= MAX_VOICES) {
      notice(__svLocaleJoinText("ui.26473c7b93c616fa",{value0:(''+(MAX_VOICES))},"В одном диалоге можно использовать до {value0} голосов"));
      return;
    }
    block.voiceId = voice.id;
    block.voiceName = voice.name;
    block.invalid = false;
    colorFor(voice.id);
    // Continue with the next turn that still has no voice.
    const next = state.blocks.find((item) => !item.voiceId);
    state.selectedKey = next ? next.key : '';
    renderBoard();
    if (state.fullKey === key) renderFull();
    if (!next) toggleLibrary(false);
  }

  function unassignVoice(key) {
    const block = blockByKey(key);
    if (!block) return;
    block.voiceId = '';
    block.voiceName = '';
    state.selectedKey = key;
    renderBoard();
    if (state.fullKey === key) renderFull();
  }

  function deleteBlock(key) {
    state.blocks = state.blocks.filter((block) => block.key !== key);
    if (state.selectedKey === key) state.selectedKey = '';
    renderBoard();
  }

  function insertTag(field, tag) {
    if (!field) return;
    const start = Number.isFinite(field.selectionStart) ? field.selectionStart : field.value.length;
    const end = Number.isFinite(field.selectionEnd) ? field.selectionEnd : start;
    const before = field.value.slice(0, start);
    // The tag always ends with one space and the caret goes after it, so the
    // user keeps typing the words the emotion applies to.
    const after = field.value.slice(end).replace(/^[ \t]/, '');
    const token = (before && !/\s$/.test(before) ? ' ' : '') + '[' + tag + '] ';
    field.value = before + token + after;
    const caret = (before + token).length;
    field.focus();
    field.setSelectionRange(caret, caret);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function openEmotions(key, anchor) {
    const menu = $('#qvEmoMenu');
    const tags = model().audioTags || [];
    if (!menu || !tags.length) return;
    if (!menu.hidden && state.emotionKey === key) { closeEmotions(); return; }
    state.emotionKey = key;
    menu.innerHTML = ("<small data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;editor_notice.insert_cursor&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Вставить в позицию курсора</small>"+(tags.map(([tag, label]) => ("<button type=\"button\" data-qv-tag=\""+(esc(tag))+"\"><b>["+(esc(tag))+"]</b><span>"+(esc(label || tag))+"</span></button>")).join(''))+"");
    menu.hidden = false;
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(260, window.innerWidth - 24);
    menu.style.width = width + 'px';
    menu.style.left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)) + 'px';
    const below = rect.bottom + 6;
    const height = Math.min(menu.scrollHeight, 320);
    menu.style.top = (below + height > window.innerHeight - 12 ? Math.max(12, rect.top - height - 6) : below) + 'px';
  }

  function closeEmotions() {
    const menu = $('#qvEmoMenu');
    if (menu) menu.hidden = true;
    state.emotionKey = '';
  }

  function emotionTarget() {
    if (state.fullKey && state.emotionKey === state.fullKey) return $('#qvFullText');
    return state.root.querySelector('textarea[data-qv-text="' + CSS.escape(state.emotionKey) + '"]');
  }

  // ------------------------------------------------------------ fullscreen

  function renderFull() {
    const host = $('#qvFull');
    const block = blockByKey(state.fullKey);
    if (!host) return;
    if (!block) { host.hidden = true; host.innerHTML = ''; return; }
    const voice = voiceById(block.voiceId);
    const color = block.voiceId ? colorFor(block.voiceId) : '';
    const name = block.voiceId ? ((voice && voice.name) || block.voiceName || 'Голос') : '';
    const index = state.blocks.indexOf(block) + 1;
    const keep = $('#qvFullText');
    const selection = keep ? [keep.selectionStart, keep.selectionEnd] : null;
    host.innerHTML = ("<div class=\"qv-full-card"+(block.voiceId ? ' is-filled' : ' is-empty')+"\""+(color ? ' style="--qv-c:' + color + '"' : '')+"><header>"+(voiceArea(block, voice, name))+"<small class=\"qv-full-index\" data-i18n-dynamic=\"{&quot;0&quot;:{&quot;key&quot;:&quot;ui.47f0ef639b0b1ad1&quot;,&quot;source&quot;:&quot;Реплика {value3}&quot;,&quot;variable&quot;:&quot;value3&quot;}}\">Реплика "+(index)+"</small><span class=\"qv-spacer\"></span>"+((model().audioTags || []).length ? ("<button type=\"button\" class=\"qv-ic\" data-qv-emotions=\""+(esc(block.key))+"\" aria-label=\"Эмоции\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;ui.2497aee30b56b56a&quot;}\">"+(ICONS.emotion)+"</button>") : '')+"<button type=\"button\" class=\"qv-ic\" data-qv-full-close aria-label=\"Свернуть\" data-i18n-attrs=\"{&quot;aria-label&quot;:&quot;v.collapse&quot;}\">"+(ICONS.collapse)+"</button></header><textarea id=\"qvFullText\" data-qv-full-text=\""+(esc(block.key))+"\" placeholder=\"Текст реплики…\" aria-label=\"Текст реплики "+(index)+"\" data-i18n-attrs=\"{&quot;placeholder&quot;:&quot;ui.ba2f3a516965ea23&quot;}\">"+(esc(block.text))+"</textarea></div>");
    host.hidden = false;
    const field = $('#qvFullText');
    if (field && selection) field.setSelectionRange(selection[0], selection[1]);
  }

  function openFull(key) {
    state.fullKey = key;
    renderFull();
    const field = $('#qvFullText');
    if (field) { field.focus(); field.setSelectionRange(field.value.length, field.value.length); }
  }

  function closeFull() {
    state.fullKey = '';
    closeEmotions();
    renderFull();
    renderBoard();
  }

  // ------------------------------------------------------------- library

  function toggleLibrary(open) {
    const lib = $('#qvLib');
    const backdrop = state.root.querySelector('.qv-lib-backdrop');
    if (!lib) return;
    const drawer = window.matchMedia(DRAWER_QUERY).matches;
    const next = !!open && drawer;
    if (lib.classList.contains('open') === next && !(!next && state.libraryCovered)) return;
    lib.classList.toggle('open', next);
    if (backdrop) backdrop.hidden = !next;
    // On a phone the library covers the tool, so the tool's own close
    // button goes under it and the library's × is the only one visible.
    state.libraryCovered = next;
    post({ action: 'quick-voice-library', open: next });
  }

  function toggleHistory(open) {
    const drawer = $('#qvDrawer');
    const backdrop = state.root.querySelector('[data-qv-history-close].qt-backdrop');
    if (!drawer) return;
    drawer.classList.toggle('open', !!open);
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (backdrop) backdrop.hidden = !open;
    if (open && !state.historyLoaded) post({ action: 'voice-history-request' });
  }

  function playPreview(voiceId, button) {
    const voice = voiceById(voiceId);
    const src = voice && safeUrl(voice.previewUrl);
    if (!src) return;
    state.root.querySelectorAll('[data-qv-preview].is-playing').forEach((node) => { node.classList.remove('is-playing'); node.textContent = '▶'; });
    if (preview.dataset.voice === voiceId && !preview.paused) { preview.pause(); return; }
    preview.src = src;
    preview.dataset.voice = voiceId;
    const main = $('#qvAudio');
    if (main && !main.paused) main.pause();
    preview.play().then(() => { if (button) { button.classList.add('is-playing'); button.textContent = '❚❚'; } }).catch(() => {});
  }

  // ------------------------------------------------------------- generate

  function generate() {
    if (state.job) return;
    if (!state.blocks.length) { notice(__svLocaleText("ui.fe1e64bc1948e337",null,"Добавьте хотя бы один блок диалога")); return; }
    let firstInvalid = null;
    state.blocks.forEach((block) => {
      block.invalid = !block.voiceId || !block.text.trim();
      if (block.invalid && !firstInvalid) firstInvalid = block;
    });
    if (firstInvalid) {
      renderBoard();
      const node = state.root.querySelector('[data-qv-block="' + CSS.escape(firstInvalid.key) + '"]');
      if (node) node.scrollIntoView({ block: 'center', behavior: 'smooth' });
      notice(!firstInvalid.voiceId ? __svLocaleText("ui.d6c4338445faff52",null,"Назначьте голос каждой реплике") : __svLocaleText("ui.f0398afe3a38339d",null,"Заполните текст каждой реплики"));
      return;
    }
    const chars = state.blocks.reduce((sum, block) => sum + block.text.trim().length, 0);
    if (chars > MAX_CHARS) { notice(__svLocaleJoinText("ui.2c2400c1e1109e7f",{value0:(''+(MAX_CHARS)),value1:(''+(chars))},"Диалог длиннее {value0} символов ({value1}). Сократите текст")); return; }
    if (new Set(state.blocks.map((block) => block.voiceId)).size > MAX_VOICES) { notice(__svLocaleJoinText("ui.26473c7b93c616fa",{value0:(''+(MAX_VOICES))},"В одном диалоге можно использовать до {value0} голосов")); return; }
    state.job = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    renderCounter();
    setPlayerLoading(true);
    post({
      action: 'quick-voice-generate',
      clientId: state.job,
      model: model().id,
      blocks: state.blocks.map((block) => ({ voiceId: block.voiceId, voiceName: block.voiceName, text: block.text.trim() })),
    });
  }

  function setPlayerLoading(loading) {
    const playerNode = $('#qvPlayer');
    if (playerNode) playerNode.classList.toggle('is-loading', !!loading);
  }

  function loadAudio(url, title, autoplay) {
    const audio = $('#qvAudio');
    const src = safeUrl(url);
    if (!audio || !src) return;
    preview.pause();
    state.audioUrl = src;
    state.audioTitle = title || 'Диалог';
    audio.src = src;
    audio.playbackRate = Number(state.speed) || 1;
    const playerNode = $('#qvPlayer');
    if (playerNode) { playerNode.dataset.empty = '0'; playerNode.hidden = false; }
    if (state.collapsed) placeCube(true);
    setPlayerLoading(false);
    if (autoplay) audio.play().catch(() => {});
  }

  function dialogueTitle(blocks) {
    const first = (blocks.find((block) => block.text.trim()) || {}).text || 'Диалог';
    return first.replace(/\[[^\]]{1,40}\]\s*/g, '').trim().slice(0, 60) || 'Диалог';
  }

  // ------------------------------------------------------------ AI script

  function runScript() {
    const brief = ($('#qvAiBrief') || {}).value || '';
    if (!state.aiMode || !brief.trim() || state.scriptJob) return;
    if (state.blocks.length) { notice(__svLocaleText("ui.5d23c0577f575a1b",null,"Сначала очистите рабочую область: AI Text работает только с пустым диалогом")); return; }
    state.scriptJob = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    setScriptBusy(true);
    post({ action: 'quick-voice-script', clientId: state.scriptJob, brief: brief.trim() });
  }

  function setScriptBusy(busy) {
    const button = $('[data-qv-ai]');
    if (button) { button.disabled = busy; button.classList.toggle('is-busy', busy); }
    renderCounter();
  }

  function finishScript(ok, blocks, message) {
    state.scriptJob = '';
    setScriptBusy(false);
    if (!ok) { notice(message || __svLocaleText("ui.b5c82f91f1e02243",null,"Не удалось создать диалог")); return; }
    blocks.forEach((item) => addBlock({ text: String(item.text || ''), hint: String(item.speaker || '').slice(0, 40) }));
    state.selectedKey = (state.blocks.find((block) => !block.voiceId) || {}).key || '';
    const field = $('#qvAiBrief');
    if (field) field.value = '';
    renderBoard();
    notice(__svLocaleText("ui.5ad4215be5db5b62",null,"Диалог готов. Назначьте голос каждой реплике"));
  }

  // -------------------------------------------------------------- events

  function bind() {
    const root = state.root;
    root.addEventListener('click', (event) => {
      const target = event.target;
      const menu = $('#qvModelMenu');
      if (menu && !menu.hidden && !target.closest('.qv-model')) menu.hidden = true;
      const speedMenu = $('#qvSpeedMenu');
      if (speedMenu && !speedMenu.hidden && !target.closest('.qv-speed')) speedMenu.hidden = true;
      if (!target.closest('#qvEmoMenu') && !target.closest('[data-qv-emotions]')) closeEmotions();

      const previewButton = target.closest('[data-qv-preview]');
      if (previewButton) { event.stopPropagation(); playPreview(previewButton.dataset.qvPreview, previewButton); return; }
      const tag = target.closest('[data-qv-tag]');
      if (tag) { insertTag(emotionTarget(), tag.dataset.qvTag); closeEmotions(); return; }
      const emotions = target.closest('[data-qv-emotions]');
      if (emotions) { openEmotions(emotions.dataset.qvEmotions, emotions); return; }
      const voiceRow = target.closest('[data-qv-voice]');
      if (voiceRow) {
        // One click assigns the voice to the selected block, a double click
        // creates a new block with this voice; the single click waits a
        // moment so a double click never does both.
        const voiceId = voiceRow.dataset.qvVoice;
        clearTimeout(state.voiceClickTimer);
        if (event.detail >= 2) { createBlockWithVoice(voiceId); return; }
        state.voiceClickTimer = setTimeout(() => {
          const key = state.fullKey || state.selectedKey;
          if (!key || !blockByKey(key)) { notice(__svLocaleText("ui.f0b28f064c52620a",null,"Выберите блок, перетащите голос на рабочую область или нажмите на голос дважды")); return; }
          assignVoice(key, voiceId);
        }, 260);
        return;
      }
      if (target.closest('[data-qv-add]')) {
        const block = addBlock();
        state.selectedKey = block.key;
        renderBoard();
        const node = root.querySelector('[data-qv-block="' + CSS.escape(block.key) + '"]');
        if (node) node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return;
      }
      const pick = target.closest('[data-qv-pick]');
      if (pick) { selectBlock(pick.dataset.qvPick, true); return; }
      const swap = target.closest('[data-qv-swap]');
      if (swap) { unassignVoice(swap.dataset.qvSwap); selectBlock(swap.dataset.qvSwap, true); return; }
      const remove = target.closest('[data-qv-delete]');
      if (remove) { deleteBlock(remove.dataset.qvDelete); return; }
      const expand = target.closest('[data-qv-expand]');
      if (expand) { openFull(expand.dataset.qvExpand); return; }
      if (target.closest('[data-qv-full-close]')) { closeFull(); return; }
      const block = target.closest('[data-qv-block]');
      if (block && !target.closest('button')) { selectBlock(block.dataset.qvBlock, false); }

      if (target.closest('[data-qv-model-open]')) { if (menu) menu.hidden = !menu.hidden; return; }
      const modelChoice = target.closest('[data-qv-model]');
      if (modelChoice) { state.modelId = modelChoice.dataset.qvModel; renderModel(); renderBoard(); return; }
      if (target.closest('[data-qv-generate]')) { if (state.aiMode) runScript(); else generate(); return; }
      if (target.closest('[data-qv-collapse]')) { setCollapsed(true); return; }
      if (target.closest('[data-qv-expand-composer]')) { setCollapsed(false); return; }
      if (target.closest('[data-qv-mic]')) { toggleDictation(); return; }
      const zoomStep = target.closest('[data-qv-zoom]');
      if (zoomStep) { setZoom(state.zoom + Number(zoomStep.dataset.qvZoom) * ZOOM.step); return; }
      if (target.closest('[data-qv-ai]')) { toggleAiMode(); return; }
      if (target.closest('[data-qv-speed-open]')) { if (speedMenu) speedMenu.hidden = !speedMenu.hidden; return; }
      const speedChoice = target.closest('[data-qv-speed]');
      if (speedChoice) {
        state.speed = speedChoice.dataset.qvSpeed;
        const audio = $('#qvAudio');
        if (audio) audio.playbackRate = Number(state.speed) || 1;
        __svLocaleAssign($('#qvSpeed'),"textContent",()=>(state.speed + __svLocaleText("ui.2d711642b726b044",null,"x")));
        root.querySelectorAll('[data-qv-speed]').forEach((node) => node.classList.toggle('is-selected', node === speedChoice));
        speedMenu.hidden = true;
        return;
      }
      const filter = target.closest('[data-qv-filter]');
      if (filter) {
        state.filter = filter.dataset.qvFilter;
        root.querySelectorAll('[data-qv-filter]').forEach((node) => node.classList.toggle('is-active', node === filter));
        renderVoices();
        return;
      }
      if (target.closest('[data-qv-lib-open]')) { toggleLibrary(true); return; }
      if (target.closest('[data-qv-lib-close]')) { toggleLibrary(false); return; }
      if (target.closest('[data-qv-history]')) { toggleHistory(true); return; }
      if (target.closest('[data-qv-history-close]')) { toggleHistory(false); return; }
      if (target.closest('[data-qv-account]')) { post({ action: 'quick-text-account' }); return; }
      if (target.closest('[data-qv-new]')) {
        state.blocks = [];
        state.selectedKey = '';
        resetPlayer();
        renderBoard();
        toggleHistory(false);
        return;
      }
      const open = target.closest('[data-qv-open]');
      if (open) { restore(state.history[Number(open.dataset.qvOpen)]); toggleHistory(false); return; }
      if (target.closest('[data-qv-play]')) {
        const audio = $('#qvAudio');
        if (!audio || !audio.src) { notice(__svLocaleText("ui.6f5ad2579cc4f51b",null,"Сначала озвучьте диалог")); return; }
        if (audio.paused) { preview.pause(); audio.play().catch(() => {}); } else audio.pause();
        return;
      }
      if (target.closest('[data-qv-download]')) {
        if (!state.audioUrl) { notice(__svLocaleText("ui.6f5ad2579cc4f51b",null,"Сначала озвучьте диалог")); return; }
        post({ action: 'quick-voice-download', url: state.audioUrl, title: state.audioTitle || 'sylvex-dialogue' });
      }
    });

    root.addEventListener('input', (event) => {
      const field = event.target;
      if (field.dataset && field.dataset.qvText) {
        const block = blockByKey(field.dataset.qvText);
        if (block) { block.text = field.value; if (block.invalid && block.text.trim() && block.voiceId) { block.invalid = false; field.closest('.qv-block').classList.remove('is-invalid'); } }
        autoGrow(field);
        renderCounter();
      } else if (field.dataset && field.dataset.qvFullText) {
        const block = blockByKey(field.dataset.qvFullText);
        if (block) block.text = field.value;
      } else if (field.id === 'qvAiBrief') {
        sparks.energy = Math.min(1.6, sparks.energy + 0.22);
        sparks.strokes = Math.min(4, sparks.strokes + 1);
        renderCounter();
      } else if (field.id === 'qvSearch') {
        state.query = field.value;
        renderVoices();
      } else if (field.id === 'qvSeek') {
        const audio = $('#qvAudio');
        if (audio && audio.duration) audio.currentTime = Number(field.value) / 1000 * audio.duration;
      } else if (field.id === 'qvZoomRange') {
        setZoom(field.value);
      } else if (field.id === 'qvVolume') {
        const audio = $('#qvAudio');
        if (audio) audio.volume = Number(field.value);
      }
    });

    root.addEventListener('focusin', (event) => {
      const field = event.target;
      if (field.dataset && field.dataset.qvText) selectBlock(field.dataset.qvText, false);
    });

    root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (!($('#qvEmoMenu') || {}).hidden) { closeEmotions(); return; }
        if (state.fullKey) { closeFull(); return; }
        toggleLibrary(false);
        toggleHistory(false);
      }
      const voiceRow = event.target.closest && event.target.closest('[data-qv-voice]');
      if (voiceRow && (event.key === 'Enter' || event.key === ' ') && !event.target.closest('button')) {
        event.preventDefault();
        voiceRow.click();
      }
    });

    // Drag a voice from the library onto a block.
    root.addEventListener('dragstart', (event) => {
      const row = event.target.closest && event.target.closest('[data-qv-voice]');
      if (!row || !event.dataTransfer) return;
      event.dataTransfer.setData('text/plain', 'sylvex-voice:' + row.dataset.qvVoice);
      event.dataTransfer.effectAllowed = 'copy';
      root.classList.add('qv-dragging');
    });
    root.addEventListener('dragend', () => {
      root.classList.remove('qv-dragging');
      root.querySelectorAll('.is-drop').forEach((node) => node.classList.remove('is-drop'));
    });
    // A voice dropped on a block assigns it; dropped anywhere else on the
    // workspace it creates a new block with that voice.
    root.addEventListener('dragover', (event) => {
      const block = event.target.closest && event.target.closest('[data-qv-block], .qv-full-card, #qvBoard');
      if (!block) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      root.querySelectorAll('.is-drop').forEach((node) => { if (node !== block) node.classList.remove('is-drop'); });
      block.classList.add('is-drop');
    });
    root.addEventListener('drop', (event) => {
      const block = event.target.closest && event.target.closest('[data-qv-block], .qv-full-card, #qvBoard');
      const payload = event.dataTransfer ? event.dataTransfer.getData('text/plain') : '';
      root.classList.remove('qv-dragging');
      root.querySelectorAll('.is-drop').forEach((node) => node.classList.remove('is-drop'));
      if (!block || !payload.startsWith('sylvex-voice:')) return;
      event.preventDefault();
      const voiceId = payload.slice('sylvex-voice:'.length);
      if (block.id === 'qvBoard') { createBlockWithVoice(voiceId); return; }
      assignVoice(block.dataset.qvBlock || state.fullKey, voiceId);
    });

    // Fall back to the initials when a voice or model picture fails to load.
    root.addEventListener('error', (event) => {
      const image = event.target;
      if (!(image instanceof HTMLImageElement)) return;
      if (image.hasAttribute('data-fallback-hide')) { image.remove(); return; }
      const slot = image.parentElement;
      if (slot) slot.innerHTML = '<span>' + esc(((slot.closest('[data-qv-voice]') || slot.closest('.qv-slot') || {}).textContent || 'S').trim().slice(0, 2).toUpperCase()) + '</span>';
    }, true);

    const audio = $('#qvAudio');
    const playButton = $('[data-qv-play]');
    const updateTime = () => {
      const current = $('#qvCurrent');
      const duration = $('#qvDuration');
      const seek = $('#qvSeek');
      if (current) current.textContent = formatTime(audio.currentTime);
      if (duration) duration.textContent = formatTime(audio.duration);
      if (seek) seek.style.setProperty('--qv-progress', (audio.duration ? audio.currentTime / audio.duration * 100 : 0) + '%');
      if (seek && audio.duration) seek.value = String(Math.round(audio.currentTime / audio.duration * 1000));
    };
    audio.addEventListener('timeupdate', updateTime);
    audio.addEventListener('loadedmetadata', updateTime);
    audio.addEventListener('play', () => { playButton.textContent = '❚❚'; __svLocaleAttr(playButton,"aria-label",()=>(__svLocaleText("copy.pause",null,"Пауза"))); });
    audio.addEventListener('pause', () => { playButton.textContent = '▶'; __svLocaleAttr(playButton,"aria-label",()=>(__svLocaleText("copy.play",null,"Воспроизвести"))); });
    audio.addEventListener('ended', () => { playButton.textContent = '▶'; });
    preview.addEventListener('ended', () => state.root.querySelectorAll('[data-qv-preview].is-playing').forEach((node) => { node.classList.remove('is-playing'); node.textContent = '▶'; }));
    preview.addEventListener('pause', () => state.root.querySelectorAll('[data-qv-preview].is-playing').forEach((node) => { node.classList.remove('is-playing'); node.textContent = '▶'; }));
  }

  function restore(item) {
    if (!item) return;
    colorOf.clear();
    state.blocks = [];
    item.blocks.forEach((block) => {
      const added = addBlock({ voiceId: block.voiceId, voiceName: block.voiceName, text: block.text });
      if (added.voiceId) colorFor(added.voiceId);
      if (added.voiceId && !voiceById(added.voiceId)) {
        // A voice no longer in the library still shows by its saved name.
        state.voices.push({ id: added.voiceId, name: added.voiceName || 'Голос', avatar: '', previewUrl: '', gender: '', accent: '', missing: true });
      }
    });
    state.selectedKey = '';
    if (item.model && state.models.some((entry) => entry.id === item.model)) state.modelId = item.model;
    renderModel();
    renderBoard();
    renderVoices();
    loadAudio(item.audioUrl, item.title, false);
  }

  // ---------------------------------------------------------------- API

  function handle(message) {
    if (!state.root) return;
    if (message.action === 'voice-library') {
      const voices = (Array.isArray(message.voices) ? message.voices : [])
        .filter((voice) => voice && voice.id)
        .map((voice) => ({ id: String(voice.id), name: String(voice.name || 'Voice'), avatar: String(voice.avatar || ''), previewUrl: String(voice.previewUrl || ''), gender: String(voice.gender || '').toLowerCase(), accent: String(voice.accent || '') }));
      const missing = state.voices.filter((voice) => voice.missing && !voices.some((item) => item.id === voice.id));
      state.voices = voices.concat(missing);
      state.voicesLoaded = true;
      if (Array.isArray(message.models) && message.models.length) {
        state.models = message.models.map((item) => ({ id: String(item.id), label: String(item.label || item.id), icon: String(item.icon || ''), audioTags: Array.isArray(item.audioTags) ? item.audioTags.filter((tag) => Array.isArray(tag) && /^[a-z][a-z ]{0,30}$/.test(String(tag[0]))).map((tag) => [String(tag[0]), String(tag[1] || tag[0])]) : [] }));
        if (!state.models.some((item) => item.id === state.modelId)) state.modelId = state.models[0].id;
      }
      if (message.user) state.user = message.user;
      renderModel();
      renderVoices();
      renderBoard();
      renderHistory();
      return;
    }
    if (message.action === 'voice-history') {
      state.history = (Array.isArray(message.items) ? message.items : []).filter((item) => item && Array.isArray(item.blocks) && item.blocks.length);
      state.historyLoaded = true;
      if (message.user) state.user = message.user;
      renderHistory();
      return;
    }
    if (message.action === 'quick-voice-result' && message.clientId === state.job) {
      state.job = '';
      renderCounter();
      loadAudio(message.audioUrl, dialogueTitle(state.blocks), true);
      notice(__svLocaleText("ui.17ba93ac47ef3af1",null,"Диалог озвучен"));
      return;
    }
    if (message.action === 'quick-voice-error' && message.clientId === state.job) {
      state.job = '';
      renderCounter();
      setPlayerLoading(false);
      notice(String(message.message || 'Не удалось озвучить диалог'));
      return;
    }
    if (message.action === 'quick-voice-script-result' && message.clientId === state.scriptJob) {
      finishScript(true, Array.isArray(message.blocks) ? message.blocks : []);
      return;
    }
    if (message.action === 'quick-voice-script-error' && message.clientId === state.scriptJob) {
      finishScript(false, [], String(message.message || ''));
    }
  }

  function mount(root) {
    state.root = root;
    root.innerHTML = shell();
    loadLayout();
    renderModel();
    renderVoices();
    renderBoard();
    renderHistory();
    bind();
    bindCube();
    setZoom(state.zoom);
    if (state.collapsed) setCollapsed(true);
    post({ action: 'voice-library-request' });
  }

  window.SylvexQuickVoice = { mount, handle };
})();
