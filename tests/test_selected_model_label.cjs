'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),api=fs.existsSync(path.join(root,'webapp/cabinet.html'));
const codeBase=process.env.SYLVEX_MODEL_CODE_BASE||root;
const catalogFile=process.env.SYLVEX_MODEL_CATALOG||path.join(root,api?'webapp/js/locale-catalog.js':'js/locale-catalog.js');
const html=fs.readFileSync(path.join(root,api?'webapp/cabinet.html':'studio/website-studio.html'),'utf8');
const js=fs.readFileSync(path.join(codeBase,api?'webapp/js/cabinet.js':'studio/js/website-studio.js'),'utf8');
const catalog=JSON.parse(fs.readFileSync(catalogFile,'utf8').split('window.SylvexLocaleCatalog=')[1].trim().replace(/;$/,''));
const catalogDir=path.dirname(catalogFile);
const packs=Object.fromEntries(catalog.languages.map(x=>[x.code,JSON.parse(fs.readFileSync(path.join(catalogDir,'locales',catalog.version,x.code+'.json'),'utf8'))]));
const {createRuntime}=require(path.join(codeBase,api?'webapp/js/locale.js':'js/locale.js'));
const acornModule={exports:{}};new Function('exports','module',process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'])(acornModule.exports,acornModule);
const wanted=new Map();function walk(n){if(!n||typeof n!=='object')return;if(n.type==='FunctionDeclaration'&&['updateComposerModelDisplay','pickModelKey'].includes(n.id.name))wanted.set(n.id.name,js.slice(n.start,n.end));for(const x of Object.values(n))if(Array.isArray(x))x.forEach(walk);else if(x&&typeof x==='object')walk(x);}walk(acornModule.exports.parse(js,{ecmaVersion:'latest'}));assert.equal(wanted.size,2);
const decode=s=>s.replace(/&quot;/g,'"').replace(/&amp;/g,'&');
function node(id,tag,initial){const attrs={};for(const m of tag.matchAll(/([\w-]+)="([^"]*)"/g))attrs[m[1]]=decode(m[2]);const n={id,attrs,childNodes:[{nodeType:3,nodeValue:initial}],getAttribute:key=>attrs[key]??null,setAttribute:(key,value)=>{attrs[key]=value;}};Object.defineProperty(n,'textContent',{get:()=>n.childNodes[0].nodeValue,set:value=>{n.childNodes[0].nodeValue=value;}});return n;}
function setup(lazy=false,baseline=false){
 const nodes={};for(const id of ['modelValComposer','modelVal']){const match=html.match(new RegExp('<span\\b[^>]*\\bid="'+id+'"[^>]*>([^<]*)</span>'));assert.ok(match,id);nodes[id]=node(id,match[0],match[1]);}
 if(baseline)nodes.modelValComposer.attrs['data-i18n-text']=JSON.stringify({'0':{key:'ui.52f5fd9290c1e4f1',before:'',after:''}});
 const staticLabel=node('static-label','<span data-i18n-text="{&quot;0&quot;:&quot;language&quot;}">','');
 const draft={value:'User draft Ж العربية'},icon={innerHTML:''};
 const document={readyState:'loading',documentElement:{dataset:{}},addEventListener(){},querySelector:()=>null,
  getElementById:id=>nodes[id]||(id==='modelIconComposer'?icon:id==='chatInput'?draft:null),
  querySelectorAll:selector=>selector==='[data-i18n-text]'?[...Object.values(nodes),staticLabel].filter(n=>n.attrs['data-i18n-text']):[],};
 const data=JSON.parse(JSON.stringify(catalog));if(!lazy)data.messages=Object.fromEntries(Object.entries(packs).map(([k,v])=>[k,JSON.parse(JSON.stringify(v.messages))]));
 const runtime=createRuntime(data,{document,addEventListener(){},fetch:async url=>({ok:true,json:async()=>packs[decodeURIComponent(url.match(/\/([^/]+)\.json/)[1])]})});
 const context=vm.createContext({document,imageModelIconHtml:model=>'<i>'+model.id+'</i>',renderModelPop(){},S:{haptic:{select(){}}}});
 vm.runInContext("let currentModelLabel='',studioMode='',activeCat='';\n"+[...wanted.values()].join('\n'),context);
 return {nodes,runtime,context,draft,staticLabel};
}
const models=[{id:'seedream_5_0_pro',label:'Seedream 5.0 Pro'},{id:'kling_3_0',label:'Kling 3.0'},{id:'suno_chirp_5_5',label:'Suno Chirp v5.5'},{id:'elevenlabs_eleven_v3',label:'ElevenLabs Eleven v3'},{id:'gpt-5.6',label:'GPT-5.6'}];
for(const {code} of catalog.languages)test(code+': selected model names survive translation and repeated selections',async()=>{
 const s=setup();await s.runtime.set(code,{persist:false});
 for(const model of models){s.context.updateComposerModelDisplay(model);s.runtime.apply();assert.equal(s.nodes.modelValComposer.textContent,model.label);
  s.context.pickModelKey({stopPropagation(){}},'pro',model.label);s.runtime.apply();assert.equal(s.nodes.modelVal.textContent,model.label);assert.equal(s.nodes.modelValComposer.textContent,model.label);assert.equal(s.draft.value,'User draft Ж العربية');}
 assert.equal(s.staticLabel.textContent,packs[code].messages.language,'ordinary interface labels still translate');
});
test('asynchronous language loading cannot replace an already selected model',async()=>{
 const s=setup(true);s.context.updateComposerModelDisplay(models[0]);for(const code of ['ar','ru','zh-CN','en']){await s.runtime.set(code,{persist:false});assert.equal(s.nodes.modelValComposer.textContent,models[0].label);}
});
test('the former static binding reproduces the reported generic-label overwrite',async()=>{
 const s=setup(false,true);s.context.updateComposerModelDisplay(models[0]);s.runtime.apply();assert.notEqual(s.nodes.modelValComposer.textContent,models[0].label);assert.equal(s.nodes.modelValComposer.textContent,packs.en.messages['ui.52f5fd9290c1e4f1']);
});
test('only the two controller-owned labels are excluded from static translation',()=>{
 for(const id of ['modelValComposer','modelVal']){const tag=html.match(new RegExp('<span\\b[^>]*\\bid="'+id+'"[^>]*>'))[0];assert.ok(!tag.includes('data-i18n'));}
 assert.ok(html.includes('data-i18n-text='),'other interface bindings are retained');
});
test('the updated template is fetched without keeping the old cached model label',()=>{
 if(api){const crypto=require('node:crypto'),index=fs.readFileSync(path.join(root,'webapp/index.html'),'utf8'),hash=crypto.createHash('sha256').update(html).digest('hex').slice(0,12);assert.ok(index.includes('cabinet.html?v=i18n14-model-label-'+hash));}
 else {const parent=fs.readFileSync(path.join(codeBase,'pro-studio.html'),'utf8');assert.match(parent,/fetch\('\/studio\/website-studio\.html[^\n]+cache:\s*'no-store'/);}
});
