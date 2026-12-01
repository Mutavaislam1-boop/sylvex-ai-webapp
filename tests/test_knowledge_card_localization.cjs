'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
// The same deployed runtime is used by Browser and Telegram Mini Apps.
const runtimeRoot = process.env.SYLVEX_LOCALE_BASE || root;
const {createRuntime} = require(path.join(runtimeRoot, 'webapp/js/locale.js'));
const catalog = JSON.parse(read('webapp/js/locale-catalog.js').split('window.SylvexLocaleCatalog=')[1].trim().replace(/;$/, ''));
const categories = ['video', 'image', 'voice', 'music', 'general', 'text'];
const section = {image:'images', text:'text', voice:'voice', video:'video', music:'music', general:'general'};
const labels = {image:'cat_image', text:'cat_text', voice:'pill_voice', video:'docs.video_title', music:'cat_music', general:'general'};
const descriptions = {image:'docs.images_guide', text:'docs.text_guide', voice:'docs.voice_guide', video:'docs.video_guide', music:'docs.music_guide', general:'docs.about_platform'};
const escape = value => value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function setup(telegram) {
  const calls = [], env = {
    fetch: async (url, options) => {
      calls.push({url, options});
      assert.match(url, /^\/js\/locales\/[A-Za-z-]+\.json\?v=/);
      assert.equal(options.credentials, 'omit');
      const code = decodeURIComponent(url.match(/\/([^/]+)\.json/)[1]);
      return {ok:true, json:async()=>JSON.parse(read('webapp/js/locales/' + code + '.json'))};
    }
  };
  const runtime = createRuntime(JSON.parse(JSON.stringify(catalog)), env);
  const window = {SylvexLocale:runtime, SYLVEX:telegram ? {tg:{initData:'synthetic-test-only'}} : {}};
  const context = vm.createContext({window, document:{querySelector:()=>null}, t:runtime.t});
  vm.runInContext(fs.readFileSync(path.join(runtimeRoot, 'webapp/js/language.js'), 'utf8'), context);
  vm.runInContext(read('webapp/js/ui.js'), context);
  env.SYLVEX = window.SYLVEX;
  const html = [];
  window.SYLVEX.renderDynamic = () => html.splice(0, html.length, ...categories.map(k=>window.SYLVEX.toolCard({k})));
  return {runtime, window, html, calls};
}

for (const info of catalog.languages) {
  test(info.code + ': all six documentation cards translate in both Mini App contexts', async () => {
    for (const telegram of [false, true]) {
      const s = setup(telegram);
      await s.runtime.set(info.code, {persist:false});
      assert.equal(s.html.length, 6);
      const pack = JSON.parse(read('webapp/js/locales/' + info.code + '.json'));
      assert.equal(pack.version, catalog.version);
      for (const [index, k] of categories.entries()) {
        assert.ok(pack.messages[labels[k]]);
        assert.ok(pack.messages[descriptions[k]]);
        assert.ok(s.html[index].includes('<h4>' + escape(pack.messages[labels[k]]) + '</h4>'));
        assert.ok(s.html[index].includes('<p>' + escape(pack.messages[descriptions[k]]) + '</p>'));
        const skeleton = s.html[index].replace(/<h4>[\s\S]*?<\/h4>/, '<h4></h4>').replace(/<p>[\s\S]*?<\/p>/, '<p></p>');
        assert.equal(skeleton, '<div class="tool" onclick="SYLVEX.openKnowledgeWorkspace(\'' + section[k] + '\')"><img class="knowledge-card-image" src="assets/knowledge-center/' + (k === 'image' ? 'images' : k) + '.png" alt="" loading="eager" decoding="async" fetchpriority="high"><div class="knowledge-card-copy"><h4></h4><p></p></div></div>');
        if (info.code !== 'ru') assert.ok(!s.html[index].includes('Руководство по'));
      }
    }
  });
}

test('repeated language changes replace existing card text without reload or account requests', async () => {
  const s = setup(true);
  for (const language of ['ru', 'ar', 'zh-CN', 'en', 'ar', 'ru']) {
    await s.runtime.set(language, {persist:false});
    const pack = JSON.parse(read('webapp/js/locales/' + language + '.json'));
    assert.ok(s.html[0].includes(escape(pack.messages['docs.video_guide'])));
    assert.equal(s.runtime.get(), language);
  }
  assert.ok(s.calls.every(call=>call.url.startsWith('/js/locales/')));
  assert.equal(s.window.SYLVEX.LANG_META.ar.dir, 'rtl');
});

test('translated card labels are escaped before insertion into HTML', async () => {
  const s = setup(false);
  s.runtime.messages.en['docs.video_title'] = '<img src=x onerror="bad()">';
  s.runtime.messages.en['docs.video_guide'] = "A & B's guide";
  await s.runtime.set('en', {persist:false});
  assert.ok(s.html[0].includes('&lt;img src=x onerror=&quot;bad()&quot;&gt;'));
  assert.ok(s.html[0].includes('A &amp; B&#39;s guide'));
  assert.ok(!s.html[0].includes('<img src=x'));
});

test('entry point invalidates both changed scripts in existing browser caches', () => {
  const crypto = require('node:crypto');
  const html = read('webapp/index.html');
  for (const script of ['/js/locale-catalog.js', 'js/ui.js']) {
    const source = read('webapp/' + script.replace(/^\//, ''));
    const hash = crypto.createHash('sha256').update(source).digest('hex').slice(0, 12);
    assert.ok(html.includes(script + '?v=i18n14-' + hash));
  }
});
