// Run with: node --test tests/video-reference-parity.test.mjs
//
// The backend (validate_video_feature_request in sylvex-ai-webapp) rejects
// video reference inputs the selected model cannot take. Pro Studio reads
// the same capability registry (/api/public/prostudio/model-capabilities)
// and leaves those inputs out, reporting what it did not send, instead of
// sending a request that fails with HTTP 400.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const api = existsSync(new URL('../webapp/js/cabinet.js', import.meta.url));
const prefix = api ? 'webapp/' : '';
const cabinet = readFileSync(new URL(api ? '../webapp/js/cabinet.js' : '../studio/js/website-studio.js', import.meta.url), 'utf8');
const bridge = readFileSync(new URL(api ? '../webapp/js/language.js' : '../studio/js/website-language.js', import.meta.url), 'utf8');
const catalog = JSON.parse(readFileSync(new URL(`../${prefix}js/locale-catalog.js`, import.meta.url), 'utf8').split('window.SylvexLocaleCatalog=')[1].trim().replace(/;$/, ''));
const require = createRequire(import.meta.url);
const {createRuntime} = require(new URL(`../${prefix}js/locale.js`, import.meta.url).pathname);
const packs = Object.fromEntries(catalog.languages.map(({code}) => [code, JSON.parse(readFileSync(new URL(`../${prefix}js/locales/${catalog.version}/${code}.json`, import.meta.url), 'utf8'))]));

function extractFunction(name) {
  const match = new RegExp(`^([ \\t]*)(?:async )?function ${name}\\(`, 'm').exec(cabinet);
  assert.ok(match, `declaration not found: ${name}`);
  let depth = 0;
  let i = cabinet.indexOf('{', match.index);
  for (; i < cabinet.length; i++) {
    if (cabinet[i] === '{') depth++;
    else if (cabinet[i] === '}') { depth--; if (depth === 0) break; }
  }
  return cabinet.slice(match.index, i + 1);
}

function dictionary(lang) {
  const pack = packs[lang];
  assert.equal(pack.language, lang);
  assert.equal(pack.version, catalog.version);
  const out = Object.fromEntries(Object.entries(pack.messages).filter(([key]) => key.startsWith('video_ref_')));
  assert.equal(Object.keys(out).length, 8, `video reference UI messages for ${lang}`);
  return out;
}
const EN = dictionary('en');

const plain = (value) => JSON.parse(JSON.stringify(value));

function buildContext(videoState, entry, extra = {}) {
  const sandbox = Object.assign({
    fetchedModelCapabilities: entry ? {version: 'v1', models: {[videoState.modelId]: entry}} : null,
    videoState,
    t: (key) => EN[key] || key,
    normalizeVideoStateForModel: () => {},
    currentVideoConfig: () => ({}),
    currentVideoReferenceImages: () => [],
    currentVideoEditInputUrl: () => '',
    currentVideoReferenceUrl: () => '',
  }, extra);
  const context = vm.createContext(sandbox);
  for (const name of [...(api ? [] : ['fetchedVideoModelEntry','videoReferenceInputs']), 'getVideoModelCapabilities', 'formatT',
    'videoDroppedReferenceNotice', 'videoOptionsPayload', 'referenceVideoMetadataError']) {
    vm.runInContext(extractFunction(name), context);
  }
  return context;
}

const visual = (mode, max) => ({
  character: {text_conditioning: true, visual_reference: {visual_mode: mode, max_count: max}},
  object: {text_conditioning: true, visual_reference: {visual_mode: mode, max_count: max}},
});

test('model without visual references: Character images are not sent, the Character still is, no 400-causing field', () => {
  const state = {modelId: 'sora_2', startImage: '', advanced: {},
    characterVisual: {id: 'c1', name: 'Ann', references: ['https://x/c.png']},
    objectVisual: {id: 'o1', name: 'Hat', references: ['https://x/o.png']}, referenceVisual: null};
  const entry = Object.assign({reference_inputs: {image_slots: 0, accepts_video: false}}, visual('unsupported', 0));
  const payload = plain(vm.runInContext('videoOptionsPayload()', buildContext(state, entry)));
  assert.deepEqual(payload.characterReferences, []);
  assert.deepEqual(payload.objectReferences, []);
  assert.equal(payload.characterId, 'c1');
  assert.equal(payload.characterName, 'Ann');
  assert.equal(payload.objectName, 'Hat');
  assert.deepEqual(payload.reference_inputs_dropped, []);
});

test('model without reference slots or video input: uploads and a stale video are not sent and are reported', () => {
  const state = {modelId: 'runway_gen4_5', startImage: 'https://x/start.png', advanced: {}, characterVisual: null, objectVisual: null, referenceVisual: null};
  const entry = Object.assign({reference_inputs: {image_slots: 0, accepts_video: false}}, visual('unsupported', 0));
  const context = buildContext(state, entry, {
    currentVideoReferenceImages: () => ['https://x/u.png'],
    currentVideoEditInputUrl: () => 'https://x/stale.mp4',
  });
  const payload = plain(vm.runInContext('videoOptionsPayload()', context));
  assert.equal(payload.start_image, 'https://x/start.png');
  assert.deepEqual(payload.reference_images, []);
  assert.deepEqual(payload.referenceImageUrls, []);
  assert.equal(payload.input_video, '');
  assert.equal(payload.video_url, '');
  assert.equal(payload.video_input, false);
  assert.deepEqual(payload.reference_inputs_dropped, ['reference_images', 'video']);
  const notice = vm.runInContext(`videoDroppedReferenceNotice(${JSON.stringify(payload.reference_inputs_dropped)})`, context);
  assert.equal(notice, 'The selected model does not accept: uploaded reference photos, reference video. They will not be sent; the character and object are applied from their description.');
});

test('Seedance: 9 image slots shared by start frame, uploads, Character then Object', () => {
  const uploads = Array.from({length: 5}, (_, i) => `https://x/u${i}.png`);
  const state = {modelId: 'seedance_2_0', startImage: 'https://x/start.png', advanced: {},
    characterVisual: {id: 'c1', name: 'Ann', references: ['https://x/c1.png', 'https://x/c2.png']},
    objectVisual: {id: 'o1', name: 'Hat', references: ['https://x/o1.png', 'https://x/o2.png']}, referenceVisual: null};
  const entry = Object.assign({reference_inputs: {image_slots: 9, start_frame_uses_image_slot: true, accepts_video: true}}, visual('real_multi_image', 4));
  const payload = plain(vm.runInContext('videoOptionsPayload()', buildContext(state, entry, {
    currentVideoReferenceImages: () => uploads,
    currentVideoReferenceUrl: () => 'https://x/ref.mp4',
  })));
  assert.equal(payload.reference_images.length, 5);
  assert.deepEqual(payload.characterReferences, ['https://x/c1.png', 'https://x/c2.png']);
  assert.deepEqual(payload.objectReferences, ['https://x/o1.png']);
  assert.equal(payload.reference_video, 'https://x/ref.mp4');
  assert.deepEqual(payload.reference_inputs_dropped, ['object_images']);
});

test('no capability data loaded: payload unchanged and nothing reported', () => {
  const state = {modelId: 'sora_2', startImage: 'https://x/start.png', advanced: {},
    characterVisual: {id: 'c1', name: 'Ann', references: ['https://x/c.png']}, objectVisual: null, referenceVisual: null};
  const context = buildContext(state, null, {currentVideoReferenceImages: () => ['https://x/u.png']});
  const payload = plain(vm.runInContext('videoOptionsPayload()', context));
  assert.deepEqual(payload.characterReferences, ['https://x/c.png']);
  assert.deepEqual(payload.reference_images, ['https://x/u.png']);
  assert.deepEqual(payload.reference_inputs_dropped, []);
  assert.equal(vm.runInContext('videoDroppedReferenceNotice([])', context), '');
});

test('reference video limits come from the registry entry, not one global rule', () => {
  const context = buildContext({modelId: 'seedance_2_0'}, null);
  const seedance = {video_min_seconds: 2, video_max_seconds: 15};
  const omni = {video_min_seconds: 3, video_max_seconds: 15.5, video_min_px: 700, video_max_px: 4553, video_min_ratio: 0.4, video_max_ratio: 2, video_max_area: 8294400};
  const short = JSON.stringify({duration: 2.5, width: 480, height: 854});
  assert.equal(vm.runInContext(`referenceVideoMetadataError(${short}, ${JSON.stringify(seedance)}, 'Seedance 2.0')`, context), '');
  assert.equal(vm.runInContext(`referenceVideoMetadataError(${short}, ${JSON.stringify(omni)}, 'Kling Omni')`, context),
    'For Kling Omni, choose a video 3–15.5 seconds long');
  const long = JSON.stringify({duration: 16, width: 1280, height: 720});
  assert.equal(vm.runInContext(`referenceVideoMetadataError(${long}, ${JSON.stringify(seedance)}, 'Seedance 2.0')`, context),
    'For Seedance 2.0, choose a video 2–15 seconds long');
});

test('all active language packs preserve the bundled UI key set', () => {
  const expected = Object.keys(catalog.messages.en).sort();
  for (const {code} of catalog.languages) {
    assert.deepEqual(Object.keys(packs[code].messages).sort(), expected, code);
    assert.ok(Object.values(packs[code].messages).every(value => typeof value === 'string' && value.length));
    const source = JSON.parse(readFileSync(new URL(`../${prefix}js/locales/${code}.json`, import.meta.url),'utf8'));
    assert.deepEqual(source,packs[code],code + ': source and active version stay synchronized');
  }
});

const interpolate = (text, vars) => text.replace(/\{(\w+)\}/g, (match, key) => key in vars ? String(vars[key]) : match);
const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();

for (const {code} of catalog.languages) test(code + ': active lazy catalog and real bridge translate only visible reference messages', async () => {
  const fetched = [];
  const runtime = createRuntime(JSON.parse(JSON.stringify(catalog)), {
    fetch: async url => {
      fetched.push(url);
      const lang = decodeURIComponent(url.match(/\/([^/]+)\.json/)[1]);
      return {ok:true, json:async()=>packs[lang]};
    },
  });
  const browser = {SylvexLocale:runtime};
  vm.runInNewContext(bridge, {window:browser});
  await browser.SYLVEX.setLang(code, {persist:false});
  const messages = dictionary(code);
  const used = new Set([...cabinet.matchAll(/\b(?:t|formatT)\('(video_ref_[a-z_]+)'/g)].map(match=>match[1]));
  assert.equal(used.size, 8);
  for (const key of used) {
    assert.ok(messages[key], key);
    assert.deepEqual(placeholders(messages[key]), placeholders(EN[key]), key);
    assert.equal(browser.t(key), messages[key], key);
    if (code !== 'en') assert.notEqual(messages[key], EN[key], 'no English fallback: ' + key);
  }
  if (code !== 'en') assert.ok(fetched.some(url => url.includes(catalog.version + '/' + code + '.json')));
  const state = {modelId:'runway_gen4_5', startImage:'https://x/start.png', advanced:{}, characterVisual:null, objectVisual:null, referenceVisual:null};
  const entry = Object.assign({reference_inputs:{image_slots:0, accepts_video:false}}, visual('unsupported',0));
  const context = buildContext(state, entry, {t:browser.t, currentVideoReferenceImages:()=>['https://x/user.png'], currentVideoEditInputUrl:()=> 'https://x/user.mp4'});
  const payload = plain(vm.runInContext('videoOptionsPayload()',context));
  assert.deepEqual(payload, plain(vm.runInContext('videoOptionsPayload()',buildContext(state,entry,{currentVideoReferenceImages:()=>['https://x/user.png'],currentVideoEditInputUrl:()=> 'https://x/user.mp4'}))), 'locale never changes model parameters or references');
  const notice = vm.runInContext("videoDroppedReferenceNotice(['reference_images','character_images','object_images','video'])",context);
  const labels = ['uploads','character','object','video'].map(name => messages['video_ref_dropped_'+name]);
  assert.equal(notice, interpolate(messages.video_ref_dropped_notice, {inputs:labels.join(', ')}));
  const cases = [
    [{duration:16,width:1280,height:720},{video_min_seconds:2,video_max_seconds:15},'video_ref_limit_duration',{min:2,max:15}],
    [{duration:4,width:100,height:720},{video_min_px:700,video_max_px:4553},'video_ref_limit_px',{min:700,max:4553}],
    [{duration:4,width:1920,height:1080},{video_min_ratio:0.4,video_max_ratio:2,video_max_area:1000000},'video_ref_limit_ratio',{min:0.4,max:2,area:1000000}],
  ];
  for (const [meta,limits,key,values] of cases) {
    const result = vm.runInContext(`referenceVideoMetadataError(${JSON.stringify(meta)},${JSON.stringify(limits)},'Kling 3.0 Omni')`,context);
    assert.equal(result,interpolate(messages[key],{model:'Kling 3.0 Omni',...values}));
    assert.ok(result.includes('Kling 3.0 Omni'));
    assert.doesNotMatch(result,/video_ref_|\{\w+\}/);
  }
});
