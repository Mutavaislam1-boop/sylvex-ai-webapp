// Run with: node --test tests/test_browser_home_keyboard.mjs
// Replay the real iPhone report against the production reference panel.
// This models Safari's panned fixed origin; it is not a native keyboard test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../webapp/js/reference-panel.js', import.meta.url), 'utf8');
const cabinet = readFileSync(new URL('../webapp/js/cabinet.js', import.meta.url), 'utf8');

class Events {
  listeners = new Map();
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  emit(type, event = {}) { for (const fn of this.listeners.get(type) || []) fn(event); }
}

function setup(followKeyboard = true) {
  let window, visible = true, naturalBottom = 458, formHeight = 86, fixedPan = true;
  const frames = [], observers = [], appended = [], scrolls = [];
  function node() {
    const result = Object.assign(new Events(), {
      style: { translate: '', position: '', zIndex: '', setProperty(k, v) { this[k] = v; } },
      classList: { toggle() {} }, dataset: {}, clientWidth: 408, clientHeight: 200,
      setAttribute() {}, querySelectorAll() { return []; }, remove() { this.removed = true; },
    });
    return result;
  }
  const input = { blur() { document.activeElement = null; } };
  const anchor = node();
  anchor.contains = (el) => el === input;
  anchor.getBoundingClientRect = () => {
    const bottom = naturalBottom - window.scrollY + (parseFloat(anchor.style.translate.split(' ')[1]) || 0);
    return { left: 16, right: 424, top: bottom - formHeight, bottom, width: 408, height: formHeight };
  };
  anchor.getClientRects = () => visible ? [anchor.getBoundingClientRect()] : [];
  const document = Object.assign(new Events(), {
    documentElement: { clientHeight: 796 }, activeElement: input,
    body: { appendChild(el) { appended.push(el); } },
    createElement(tag) {
      const el = node();
      if (tag === 'section') {
        const parts = { '.ref-panel-head h3': node(), '.ref-panel-x': node(), '.ref-panel-grid': node() };
        el.querySelector = (selector) => parts[selector];
      } else {
        el.clientWidth = 440; el.clientHeight = 796;
        el.getBoundingClientRect = () => ({ top: fixedPan ? -window.scrollY : 0, left: 0 });
      }
      return el;
    },
  });
  const viewport = Object.assign(new Events(), { height: 796, width: 440, offsetTop: 0 });
  window = Object.assign(new Events(), {
    document, visualViewport: viewport, innerWidth: 440, innerHeight: 796, scrollX: 0, scrollY: 0,
    matchMedia: () => ({ matches: true }), // No animations in the deterministic replay.
    getComputedStyle: () => ({ borderTopLeftRadius: '16px', overflowY: 'hidden' }),
    requestAnimationFrame(fn) { frames.push(fn); return frames.length; },
    scrollTo(x, y) { scrolls.push(y); window.scrollY = y; viewport.offsetTop = y; },
    ResizeObserver: class {
      constructor(fn) { this.fn = fn; observers.push(this); }
      observe() {} disconnect() { this.disconnected = true; }
    },
  });
  vm.runInNewContext(source, { window });
  const api = window.SylvexRefPanel;
  const opts = { anchor, followKeyboard, items: [], kind: 'video', title: 'Motion repeat', layout: 'grid' };
  const flush = () => { while (frames.length) frames.shift()(); };
  api.open(opts);
  return {
    api, anchor, input, document, window, viewport, appended, scrolls, opts, observers, flush,
    get shade() { return appended.at(-2); }, get panel() { return appended.at(-1); },
    keyboard(scrollY = 171, height = 449) {
      window.scrollY = scrollY; window.innerHeight = 796 - scrollY;
      viewport.offsetTop = fixedPan ? scrollY : 0; viewport.height = height;
      viewport.emit('resize'); viewport.emit('scroll'); flush();
    },
    grow(height) { naturalBottom += height - formHeight; formHeight = height; observers[0].fn(); flush(); },
    hide() { visible = false; window.emit('scroll'); flush(); },
    normalFixedOrigin() { fixedPan = false; },
  };
}

function assertDocked(h) {
  const box = h.anchor.getBoundingClientRect();
  const origin = h.shade.getBoundingClientRect();
  const floor = origin.top + h.viewport.offsetTop + h.viewport.height;
  assert.equal(floor - box.bottom, 8, 'composer stays 8px above the visible keyboard floor');
  assert.equal(origin.top + parseFloat(h.panel.style.top), floor - h.viewport.height + 8);
  assert.equal(origin.top + parseFloat(h.panel.style.top) + parseFloat(h.panel.style.height), box.top - 8,
    'reference panel ends just above the composer');
  const localTop = box.top - origin.top, localBottom = box.bottom - origin.top;
  assert.ok(h.shade.style.clipPath.includes(`M32 ${localTop}H408A16`), 'shade hole starts at composer top');
  assert.ok(h.shade.style.clipPath.includes(`H408A16 16 0 0 1 424 ${localTop + 16}`));
  assert.ok(h.shade.style.clipPath.includes(`V${localBottom - 16}`), 'shade hole reaches composer bottom');
  assert.ok(h.shade.style.clipPath.startsWith("path(evenodd, 'M0 0H440V796H0Z"), 'shade covers its full fixed box');
}

test('iPhone report: scrollY=171 and manual scrollY=10 both dock without a hardcoded pan', () => {
  const h = setup();
  assert.equal(h.anchor.style.translate, '', 'resting layout stays in flow');
  h.keyboard(); assertDocked(h);
  assert.equal(h.anchor.getBoundingClientRect().bottom, 441);
  assert.equal(h.anchor.style.position, 'relative');
  assert.equal(h.anchor.style.zIndex, '1', 'composer stays above following home content');
  h.keyboard(10); assertDocked(h);
  h.keyboard(83); assertDocked(h);
  assert.deepEqual(h.scrolls, [], 'no scroll fight while the keyboard is open');
  assert.equal(h.document.activeElement, h.input, 'same focused input is retained');
});

test('typing, reference attachment and photo/video mode changes retain the dock and hole', () => {
  const h = setup(); h.keyboard();
  for (const height of [108, 184, 86]) { h.grow(height); assertDocked(h); }
  for (const kind of ['photo', 'video']) {
    h.api.update({ kind, title: kind, items: [] });
    assert.equal(h.panel.querySelector('.ref-panel-head h3').textContent, kind);
    assertDocked(h);
  }
});

test('close keyboard, reopen, and close panel restore styles and document pan', () => {
  const h = setup();
  for (let cycle = 0; cycle < 3; cycle++) {
    h.keyboard(); assertDocked(h);
    h.input.blur(); h.keyboard(171, 796);
    assert.equal(h.anchor.style.translate, '');
    assert.equal(h.anchor.style.position, '');
    assert.equal(h.anchor.style.zIndex, '');
    assert.equal(h.window.scrollY, 0);
    assert.equal(h.anchor.getBoundingClientRect().bottom, 458);
    h.document.activeElement = h.input;
  }
  h.keyboard();
  const shade = h.shade, panel = h.panel;
  h.api.close(); h.flush();
  assert.equal(h.anchor.style.translate, '');
  assert.equal(h.document.activeElement, null);
  assert.equal(h.window.scrollY, 0);
  assert.ok(shade.removed && panel.removed && h.observers[0].disconnected);
  h.api.open(h.opts); h.keyboard(35); assertDocked(h);
});

test('rotation, a resized viewport and a non-panned fixed origin use the current geometry', () => {
  const h = setup(); h.keyboard();
  h.viewport.width = 796; h.document.documentElement.clientHeight = 440; h.window.innerHeight = 440;
  h.viewport.height = 240; h.viewport.emit('resize'); h.flush(); assertDocked(h);
  h.viewport.height = 440; h.viewport.emit('resize'); h.flush();
  assert.equal(h.anchor.style.translate, '', 'rotation does not leave a stale keyboard baseline');
  const other = setup(); other.normalFixedOrigin(); other.keyboard(0); assertDocked(other);
  other.viewport.offsetTop = 171; other.viewport.emit('scroll'); other.flush(); assertDocked(other);
});

test('navigation away releases the home panel and its temporary layout', () => {
  const h = setup(); h.keyboard(); h.hide();
  assert.equal(h.api.isOpen(), false);
  assert.equal(h.anchor.style.translate, '');
});

test('without opt-in the shared Telegram/website panel never moves or blurs its anchor', () => {
  const h = setup(false); h.keyboard();
  assert.equal(h.anchor.style.translate, '');
  assert.equal(h.anchor.getBoundingClientRect().bottom, 287, 'legacy geometry is unchanged');
  h.api.close();
  assert.equal(h.document.activeElement, h.input);
  assert.deepEqual(h.scrolls, []);
});

test('only standalone browser home on virtual-keyboard devices opts in', async () => {
  const between = (a, b) => cabinet.slice(cabinet.indexOf(a), cabinet.indexOf(b, cabinet.indexOf(a)));
  for (const [telegram, embed, mobile, expected] of [
    [false, false, true, true], [true, false, true, false],
    [false, true, true, false], [false, false, false, false],
  ]) {
    let options;
    const panel = { isOpen: () => false, open: (opts) => { options = opts; } };
    const context = {
      S: { device: { usesVirtualKeyboard: mobile } },
      window: { Telegram: { WebApp: { initData: telegram ? 'real-tg-session' : '' } },
        location: { search: embed ? '?embed=web' : '' }, SylvexRefPanel: panel },
      document: { querySelector: () => null, getElementById: () => ({}) },
      SylvexRefPanel: panel, URLSearchParams, homeIdeaMode: 'video', homeIdeaRefItems: { video: [] },
      __svLocaleText: (_key, _params, fallback) => fallback,
      homeIdeaPanelOptions: (items) => ({ items }), pickHomeIdeaRef() {},
    };
    vm.createContext(context);
    vm.runInContext([
      between('function isWebEmbed()', 'const WEBSITE_STUDIO_ENGLISH'),
      between('function hasTelegramContext()', '// Website iframe embed'),
      between('function isBrowserApp()', 'S.isBrowserApp ='),
      between('async function openHomeIdeaPanel()', 'function pickHomeIdeaRef('),
    ].join('\n'), context);
    await vm.runInContext('openHomeIdeaPanel()', context);
    assert.equal(options.followKeyboard, expected, JSON.stringify({ telegram, embed, mobile }));
  }
});

test('the production entry point loads both updated keyboard scripts', () => {
  const index = readFileSync(new URL('../webapp/index.html', import.meta.url), 'utf8');
  assert.match(index, /js\/cabinet\.js\?v=browser-home-keyboard-20261202/);
  assert.match(index, /js\/reference-panel\.js\?v=browser-home-keyboard-20261202/);
});
