'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const runtimeRoot = process.env.SYLVEX_LOCALE_BASE || root;
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const api = fs.existsSync(path.join(root,'webapp/js/knowledge-workspace.js'));
const source = read((api?'webapp':'studio')+'/js/knowledge-workspace.js');
const catalog = JSON.parse(read((api?'webapp/':'')+'js/locale-catalog.js').split('window.SylvexLocaleCatalog=')[1].trim().replace(/;$/, ''));
const packs = Object.fromEntries(catalog.languages.map(info=>[info.code, JSON.parse(read((api?'webapp':'')+catalog.loadBase+info.code+'.json'))]));
const {createRuntime} = require(path.join(runtimeRoot, (api?'webapp/':'')+'js/locale.js'));
const mod = {exports:{}};
new Function('exports','module',process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'])(mod.exports,mod);
const ast = mod.exports.parse(source, {ecmaVersion:'latest'});
const functions = new Map(), declarations = new Map();
let pickerHandler;
function walk(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'FunctionDeclaration') functions.set(node.id.name, source.slice(node.start,node.end));
  if (node.type === 'VariableDeclaration') for (const d of node.declarations) if (d.id.type === 'Identifier' && !declarations.has(d.id.name)) declarations.set(d.id.name, source.slice(node.start,node.end));
  if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && node.callee.property.name === 'addEventListener' && node.arguments[0]?.value === 'click') {
    const text = source.slice(node.start,node.end);
    if (text.includes("const mic=e.target.closest('.quick-mic')")) pickerHandler = text;
  }
  for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === 'object') walk(value);
}
walk(ast);
const helperNames = ['__svLocaleText','quickDisplay','quickKeyBinding','quickBinding','quickAltBinding','head','quickPicker','catalogLane','imageCatalog','musicStage','quickTextLinks','initPhotoPrompt','currentOptions','openStudio'];
const helperSource = helperNames.map(name=>{assert.ok(functions.has(name),name);return functions.get(name);}).join('\n');
const titleKeys = {image:'tool_image',video:'ui.2cf1088c141464b5',music:'heading.music_creation',voice:'ui.307690373ef60429'};
const decode = text => text.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const escape = text => text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function setup(mode, lazy=false) {
  const nodes=[], timers=[], handlers={}, requests=[], messages=[], musicCalls=[], textCalls=[];
  const field={value:'',addEventListener(){}},hint={textContent:''};
  const controls=[{dataset:{controlValue:'vocal'},value:'Инструментал'},{dataset:{controlValue:'duration'},value:'60'}];
  const model={value:'provider-model-id'},ratio={value:'16:9'};
  const document={readyState:'loading',documentElement:{dataset:{}},activeElement:null,
    addEventListener:(type,handler)=>{handlers[type]=handler;},
    getElementById:id=>({knowledgePrompt:field,photoAnimatedPlaceholder:hint,knowledgeModel:model,knowledgeRatio:ratio}[id]||null),
    querySelector:()=>null,
    querySelectorAll:selector=>selector==='[data-control-value]'?controls:selector==='[data-i18n-text]'?nodes:[],
  };
  const env={document,addEventListener(){},fetch:async url=>{
    requests.push(url);
    const code=decodeURIComponent(url.match(/\/([^/]+)\.json/)[1]);
    return {ok:true,json:async()=>packs[code]};
  }};
  const data=JSON.parse(JSON.stringify(catalog));
  if(!lazy)data.messages=Object.fromEntries(Object.entries(packs).map(([code,pack])=>[code,JSON.parse(JSON.stringify(pack.messages))]));
  const runtime=createRuntime(data,env);
  let recognition;
  class Recognition {constructor(){recognition=this;} start(){this.started=true;}}
  const window={SylvexLocale:runtime,SpeechRecognition:Recognition,parent:{postMessage:(body,origin)=>messages.push({body,origin})}};
  const context=vm.createContext({window,SylvexLocale:runtime,document,mode,location:{origin:'https://local-check.invalid'},
    selectedMedia:'opaque-user-reference',selectedStyle:'opaque-style',qtFile:null,quickTextState:{catalog:{}},
    setTimeout:callback=>{timers.push(callback);return timers.length;},updatePhotoGenerate(){},
    quickMusicGenerate:(...args)=>musicCalls.push(args),quickTextSend:(...args)=>{textCalls.push(args);return true;},
    Event:class {},String,Number,Math});
  vm.runInContext([declarations.get('esc'),declarations.get('ratioIcon'),declarations.get('QUICK_COPY_KEYS'),helperSource,declarations.get('data'),declarations.get('musicSlides'),pickerHandler].join('\n'),context);
  return {context,runtime,field,hint,controls,model,nodes,timers,handlers,requests,messages,musicCalls,textCalls,getRecognition:()=>recognition};
}

for(const {code} of catalog.languages) test(code+': quick-generator headers, hints and fixed choices use the selected language',async()=>{
  for(const mode of ['image','video','music','voice','text']){
    const s=setup(mode);await s.runtime.set(code,{persist:false});
    if(mode!=='text'){
      const html=vm.runInContext('head(data[mode])',s.context);
      assert.ok(html.includes(escape(packs[code].messages[titleKeys[mode]])),mode);
      assert.ok(html.includes(escape(packs[code].messages['quick.'+mode+'_lead'])),mode);
      assert.match(html,/data-i18n-text/);
    }
    s.context.initPhotoPrompt();
    const expectedFirst=vm.runInContext("quickDisplay(({image:'Опишите изображение…',video:'Опишите видео…',music:'Опишите музыку…',voice:'Введите текст для озвучки…',text:'Напишите сообщение…'})[mode])",s.context);
    for(let i=0;i<expectedFirst.length+2 && s.hint.textContent!==expectedFirst;i++){assert.equal(s.timers.length,1);s.timers.shift()();}
    assert.equal(s.hint.textContent,expectedFirst,mode);
    assert.equal(s.field.value,'');
  }
  const s=setup('music');await s.runtime.set(code,{persist:false});
  const html=s.context.quickPicker('vocal',['Инструментал','Женский вокал','Мужской вокал'],false);
  for(const [raw,key] of [['Инструментал','detail.instrumental'],['Женский вокал','quick.female_vocals'],['Мужской вокал','quick.male_vocals']]){
    assert.ok(html.includes('data-quick-option="'+raw+'"'));
    assert.ok(html.includes('data-label="'+raw+'"'),'canonical label retained for future switches');
    assert.ok(html.includes(escape(packs[code].messages[key])));
  }
  const duration=s.context.quickPicker('duration',['5 сек','10 сек','15 сек'],false);
  for(const seconds of [5,10,15]){
    assert.ok(duration.includes('data-quick-option="'+seconds+' сек"'));
    assert.ok(duration.includes(escape(packs[code].messages['quick.duration_'+seconds+'s'])));
  }
  assert.ok(s.context.imageCatalog().includes(escape(packs[code].messages['tools.references'])));
});

test('headers update after asynchronous pack loading without recreating a form or its draft',async()=>{
  const s=setup('image',true),html=vm.runInContext('head(data.image)',s.context);
  for(const tag of ['h1','p']){
    const found=html.match(new RegExp('<'+tag+' data-i18n-text="([^"]+)"[^>]*>([\\s\\S]*?)</'+tag+'>'));
    assert.ok(found,tag);
    const attr=decode(found[1]);s.nodes.push({getAttribute:()=>attr,childNodes:[{nodeType:3,nodeValue:decode(found[2])}]});
  }
  s.field.value='User draft {value0} لا تغيّر';
  for(const code of ['ar','zh-CN','ru','en']){
    await s.runtime.set(code,{persist:false});
    assert.equal(s.nodes[0].childNodes[0].nodeValue,packs[code].messages.tool_image);
    assert.equal(s.nodes[1].childNodes[0].nodeValue,packs[code].messages['quick.image_lead']);
    assert.equal(s.field.value,'User draft {value0} لا تغيّر');
  }
});

test('animated hints restart cleanly on language change, with one timer and no changes to typed text',async()=>{
  const s=setup('music');await s.runtime.set('ru',{persist:false});s.context.initPhotoPrompt();
  for(let i=0;i<50;i++)s.timers.shift()();
  await s.runtime.set('ar',{persist:false});s.timers.shift()();
  assert.equal(s.hint.textContent,packs.ar.messages['quick.hint_music'].slice(0,1));
  assert.equal(s.timers.length,1);
  s.field.value='Original prompt Ж مرحبا';
  await s.runtime.set('en',{persist:false});for(let i=0;i<5;i++)s.timers.shift()();
  assert.equal(s.field.value,'Original prompt Ж مرحبا');assert.equal(s.hint.textContent,'');assert.equal(s.timers.length,1);
});

test('all language switches preserve generation payloads, model ids and canonical option values',async()=>{
  for(const code of catalog.languages.map(x=>x.code))for(const mode of ['image','video','music','text']){
    const s=setup(mode);await s.runtime.set(code,{persist:false});s.field.value='Opaque user prompt Ж العربية';s.context.openStudio();
    if(mode==='music'){
      const call=s.musicCalls[0];assert.equal(call[0],'Opaque user prompt Ж العربية');assert.equal(call[1],'provider-model-id');
      assert.deepEqual(JSON.parse(JSON.stringify(call[2])),{vocal:'Инструментал',duration:'60',ratio:'16:9'});
    }else if(mode==='text')assert.deepEqual(s.textCalls[0],['Opaque user prompt Ж العربية','provider-model-id']);
    else assert.deepEqual(JSON.parse(JSON.stringify(s.messages[0])),{body:{source:'sylvex-knowledge',action:'generate',mode,prompt:'Opaque user prompt Ж العربية',model:'provider-model-id',reference:'opaque-user-reference',style:'opaque-style',options:{vocal:'Инструментал',duration:'60',ratio:'16:9'}},origin:'https://local-check.invalid'});
  }
});

test('microphone input uses the selected language without starting a real recording',async()=>{
  const s=setup('text');
  for(const {code} of catalog.languages){
    await s.runtime.set(code,{persist:false});
    const mic={classList:{add(){},remove(){}}};s.handlers.click({target:{closest:selector=>selector==='.quick-mic'?mic:null}});
    assert.equal(s.getRecognition().lang,code);assert.equal(s.getRecognition().started,true);
  }
});

test('selected control display is localized while the submitted choice remains canonical',async()=>{
  const s=setup('music');await s.runtime.set('ar',{persist:false});
  const input={value:'old'},trigger={innerHTML:''};
  const picker={querySelector:selector=>selector==='input'?input:trigger,querySelectorAll:()=>[]};
  const choice={dataset:{quickOption:'Женский вокал',label:'Женский вокал',controlName:'vocal'},closest:()=>picker};
  s.context.closePhotoMenus=()=>{};
  s.handlers.click({target:{closest:selector=>selector==='[data-quick-option]'?choice:null}});
  assert.equal(input.value,'Женский вокал');assert.ok(trigger.innerHTML.includes(packs.ar.messages['quick.female_vocals']));
  assert.ok(trigger.innerHTML.includes('data-i18n-text'));
});

test('new packs have complete translations, consistent versions and a versioned cache path',()=>{
  assert.equal(Object.keys(packs).length,14);assert.ok(catalog.loadBase.includes(catalog.version));
  for(const [code,pack] of Object.entries(packs)){
    assert.equal(pack.version,catalog.version);assert.equal(pack.language,code);
    for(const key of Object.keys(packs.en.messages))assert.equal(typeof pack.messages[key],'string',code+':'+key);
  }
});

test('default mood cards follow the language while user-supplied track titles remain unchanged',async()=>{
  const s=setup('music',true);
  const before=s.context.musicStage();
  assert.ok(before.includes('data-i18n-text'));
  await s.runtime.set('ar',{persist:false});
  assert.ok(s.context.musicStage().includes(packs.ar.messages['ui.7fb5dd31de6845b7']));
  vm.runInContext("musicSlides=[{title:'Original user title Ж العربية',genre:'Pop',cover:'opaque-cover'}]",s.context);
  const user=s.context.musicStage();
  assert.ok(user.includes('Original user title Ж العربية'));
  assert.ok(!user.includes('data-i18n-text'),'user titles are never reinterpreted as interface keys');
});

test('studio navigation buttons follow the language without rewriting conversation text or destinations',async()=>{
  const s=setup('text');
  for(const {code} of catalog.languages){
    await s.runtime.set(code,{persist:false});
    for(const mode of ['image','video','music','voice']){
      const input='Original response Ж [Открыть студию](sylvex://open/'+mode+')';
      const html=s.context.quickTextLinks(input);
      assert.ok(html.startsWith('Original response Ж '));
      assert.ok(html.includes('data-qt-link="'+mode+'"'));
      assert.ok(html.includes(escape(packs[code].messages['wf.open_in_studio'])+' →'));
      assert.ok(html.includes('data-i18n-text'));
    }
    assert.equal(s.context.quickTextLinks('Original plain response Ж العربية'),'Original plain response Ж العربية');
  }
});
