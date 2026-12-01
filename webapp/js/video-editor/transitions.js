
function __svLocaleText(key,values,source){var l=globalThis.SylvexLocale;return l?l.copy(key,values,source):String(source).replace(/\{([A-Za-z_][A-Za-z_0-9]*)\}/g,function(m,k){return values&&Object.prototype.hasOwnProperty.call(values,k)?String(values[k]):m;});}
// SYLVEX transition library. A transition in the project is one of these
// ids; each describes an effect in engine-neutral terms (kind + direction /
// colour). An engine adapter lists the kinds it can draw and maps them to
// its own effects, so the library and its previews belong to SYLVEX, not to
// the engine. Ids equal to a bare kind ('cross-fade', 'push', ...) are kept
// for projects saved before the library existed.

const DIRS = { left: 'влево', right: 'вправо', up: 'вверх', down: 'вниз' };

function directional(kind, label, group, dirs = ['left', 'right', 'up', 'down']) {
  return dirs.map((dir) => ({ id: kind + '-' + dir, kind, dir, group, label: label + ' ' + DIRS[dir] }));
}

export const TRANSITIONS = [
  { id: 'cross-fade', kind: 'cross-fade', group: 'Плавные', get label(){return __svLocaleText("ui.01879d1cab8ac604",null,"Наплыв");} },
  { id: 'fade-to-black', kind: 'fade-to-black', group: 'Плавные', get label(){return __svLocaleText("ui.f349e4c9acb89064",null,"Через чёрный");} },
  { id: 'fade-to-white', kind: 'fade-to-white', group: 'Плавные', get label(){return __svLocaleText("ui.cc233789e2d782e8",null,"Через белый");} },
  { id: 'fade', kind: 'fade', group: 'Плавные', get label(){return __svLocaleText("ui.21a2d4e3acf3d984",null,"Через цвет");}, color: '#5572f5', colorable: true },
  { id: 'cross-blur', kind: 'cross-blur', group: 'Плавные', get label(){return __svLocaleText("ui.ca0f7a86af4cadb1",null,"Размытие");} },
  { id: 'gradient-fade', kind: 'gradient-fade', dir: 'right', group: 'Плавные', get label(){return __svLocaleText("ui.d6ec39034d2757f0",null,"Градиент");} },
  { id: 'cross-zoom', kind: 'cross-zoom', group: 'Движение', get label(){return __svLocaleText("ui.ed190476b7c0a116",null,"Зум");} },
  { id: 'cross-warp', kind: 'cross-warp', group: 'Движение', get label(){return __svLocaleText("ui.39fd2c7b4fe48947",null,"Деформация");} },
  { id: 'cross-spin', kind: 'cross-spin', dir: 'clockwise', group: 'Движение', get label(){return __svLocaleText("ui.67629d164881bb49",null,"Вращение");} },
  { id: 'cross-spin-ccw', kind: 'cross-spin', dir: 'counterclockwise', group: 'Движение', get label(){return __svLocaleText("ui.69ee752c395f600f",null,"Вращение назад");} },
  ...directional('push', 'Сдвиг', 'Движение'),
  ...directional('slide', 'Наезд', 'Движение'),
  ...directional('stack', 'Стопка', 'Движение', ['left', 'right']),
  ...directional('wipe', 'Шторка', 'Шторки'),
  ...directional('color-wipe', 'Цветная шторка', 'Шторки', ['left', 'right']).map((item) => Object.assign(item, { color: '#ffffff', colorable: true })),
  { id: 'line-wipe', kind: 'line-wipe', group: 'Шторки', get label(){return __svLocaleText("ui.d637da5ece159b43",null,"Линия");} },
  { id: 'clock-wipe', kind: 'clock-wipe', group: 'Шторки', get label(){return __svLocaleText("ui.7e6da98020ac2053",null,"Часы");} },
  { id: 'two-stripes', kind: 'two-stripes', dir: 'horizontal', group: 'Шторки', get label(){return __svLocaleText("ui.8872f18776818ee0",null,"Две полосы");} },
  { id: 'two-stripes-vertical', kind: 'two-stripes', dir: 'vertical', group: 'Шторки', get label(){return __svLocaleText("ui.400cc16e1d4c01eb",null,"Две полосы вертикально");} },
  { id: 'splice', kind: 'splice', dir: 'left', group: 'Графика', get label(){return __svLocaleText("ui.b34f0e64a208e5cb",null,"Разрез");} },
  { id: 'diagonal-splice', kind: 'diagonal-splice', group: 'Графика', get label(){return __svLocaleText("ui.8fba6855367edcfd",null,"Диагональ");} },
  { id: 'chop', kind: 'chop', group: 'Графика', get label(){return __svLocaleText("ui.d9166982b8b86c45",null,"Нарезка");} },
];

const LEGACY = { push: 'push-left', slide: 'slide-left', stack: 'stack-right', wipe: 'wipe-left', 'color-wipe': 'color-wipe-left' };

export function transitionById(id) {
  const key = LEGACY[id] || id;
  return TRANSITIONS.find((item) => item.id === key) || null;
}

// Library entries the current engine can draw, in library order.
export function availableTransitions(kinds) {
  const supported = new Set(kinds || []);
  return TRANSITIONS.filter((item) => supported.has(item.kind));
}

// Small looping preview: clip A gives way to clip B with the effect's own
// motion. `a`/`b` are { url, key } of frames of the real neighbouring clips
// (`key` lets a frame that is still being made appear later) or empty for
// the neutral preview colours.
export function transitionPreview(item, a = {}, b = {}) {
  const layer = (frame, cls) => {
    const url = frame && frame.url ? String(frame.url).replace(/"/g, '') : '';
    return '<i class="' + cls + '"' + (frame && frame.key ? ' data-frame="' + String(frame.key).replace(/"/g, '') + '"' : '') + (url ? ' style="background-image:url(&quot;' + url + '&quot;)"' : '') + '></i>';
  };
  const color = item.color ? ' style="--tp-color:' + item.color + '"' : '';
  return '<span class="ve-tp ve-tp-' + item.kind + (item.dir ? ' ve-tp-' + item.dir : '') + '"' + color + '>' + layer(a, 've-tp-a') + layer(b, 've-tp-b') + '<i class="ve-tp-fx"></i></span>';
}
