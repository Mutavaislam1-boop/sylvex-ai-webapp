'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const mod={exports:{}};new Function('exports','module',process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'])(mod.exports,mod);
const acorn=mod.exports;
let passed=0;const failures=[];
async function test(name,run){try{await run();passed++;console.log('PASS '+name);}catch(error){failures.push({name,error:error.stack});console.error('FAIL '+name+' '+error.message);}}
function declarations(source){const nodes=new Map();function walk(n){if(!n||typeof n!=='object')return;if(n.type==='FunctionDeclaration')nodes.set(n.id.name,n);for(const v of Object.values(n))if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);}walk(acorn.parse(source,{ecmaVersion:'latest'}));return nodes;}
const names=['generationMessageJobId','generationRequestInputKey','generationMessageIndex','generationRecord','generationRecordVisible','persistActiveGeneration','activeGenerationStorageKey','activeGenerationPlaceholderIndex','adoptActiveGenerationPlaceholder','ensureActiveGenerationPlaceholder','transitionActiveGeneration','applyActiveProStudioJob','clearActiveProStudioJob','restoreLocalActiveGeneration','restoreActiveProStudioJob','restoreActiveGenerationJobs','applyPartialGenerationText','isActiveGenerationStatus','isRestorableServerJobStatus','isTextGenerationMode','newTextRequestId','generationLoadingThought','generationThoughtKind','createGenerationThought','applyGenerationThoughtProgress','finishGenerationThought','generationThoughtTarget','generationThoughtShown','generationThoughtSettled','generationThoughtDone','generationThoughtKey','bindGenerationThought','isLoadingChatMessage','waitGenerationJob'];
function fixture(source){
  const nodes=declarations(source),storage=new Map(),events=[],renders=[];
  const context={Map,Set,WeakSet,Promise,Number,String,Array,Object,JSON,Math,Date,Infinity,AbortController,DOMException,console,
    generationScopes:new Map(),activeGeneration:{},generationRequestsInFlight:new Set(),textRequestsInFlight:new Set(),submittedGenerationJobs:new Set(),activeGenerationWatchers:new Set(),activeGenerationWatchControllers:new Map(),
    generationThoughtJobs:new Map(),generationThoughtLines:new Map(),chatThoughtTracks:new Map(),chatMessages:[],chatSpaces:{text:{messages:[]},image:{messages:[]},video:{messages:[]}},studioMode:'text',currentConvId:null,
    GENERATION_THOUGHT_ORDER:['received','sent','accepted','processing','ready'],
    localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},localAccountStorageOwner:()=>1,getTelegramId:()=>1,
    document:{body:{classList:{remove(){},add(){}}}},window:{crypto:require('node:crypto').webcrypto,dispatchEvent:event=>events.push(event)},CustomEvent:class {constructor(type,options){this.type=type;this.detail=options.detail;}},
    chatTypeForMode:mode=>['chat','pro','lite'].includes(mode)?'text':mode||'text',currentChatType:()=>context.studioMode,pickStudioModel:()=>context.model||'same-model',
    updateSendButton(){},renderChat:()=>renders.push(context.chatMessages.map(m=>({...m}))),rememberCurrentChatSpace(){},disposeGenerationPlaceholder(){},
    generationKindForCurrentMode:()=>context.studioMode,noteGenerationJob(){},translateGenerationError:()=> 'synthetic error',
    setTimeout:fn=>{queueMicrotask(fn);return 1;},clearTimeout(){},
    __svLocaleText:(key,vars,fallback)=>fallback||key,
    fetch:async()=>{throw Error('Unexpected HTTP access');},
  };
  vm.createContext(context);
  vm.runInContext(names.map(name=>{const n=nodes.get(name);assert.ok(n,'missing '+name);return source.slice(n.start,n.end);}).join('\n'),context);
  context.add=name=>{const n=nodes.get(name);vm.runInContext(source.slice(n.start,n.end),context);};
  return {c:context,events,renders,storage,nodes};
}


function clock(c, now){ c.Date=class extends Date {static now(){return now;}}; }
function snapshot(now){return {id:'reload-video',mode:'video',model:'same-model',status:'provider_processing',conversation_id:'video-chat',created_at:new Date(now-26200).toISOString(),progress:{server_time:now/1000,stages:{received:(now-26200)/1000,sent:(now-26150)/1000,accepted:(now-21600)/1000}}};}
function videoFixture(source,now){const f=fixture(source);clock(f.c,now);f.c.studioMode='video';f.c.currentConvId='video-chat';return f;}
(async()=>{
const role=fs.existsSync(path.join(__dirname,'../webapp/js/cabinet.js'))?'api':'site';
const file=role==='api'?'webapp/js/cabinet.js':'studio/js/website-studio.js';const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
await test(role+' server snapshot immediately restores all three confirmed ticks',()=>{
 const now=Date.now(),{c}=videoFixture(source,now);const record=c.applyActiveProStudioJob(snapshot(now));
 assert.equal(record.placeholderMessage.thought.shown,3);assert.equal(c.generationThoughtTarget(record.placeholderMessage.thought),3);
 assert.equal(record.placeholderMessage.thought.startedAt,now-26200);assert.equal(record.placeholderMessage.thought.outcome,'working');
});
await test(role+' immediate reload and two minutes away retain saved stages and elapsed time',()=>{
 const now=Date.now(),before=videoFixture(source,now);before.c.applyActiveProStudioJob(snapshot(now));
 const after=videoFixture(source,now+120000);for(const [key,value] of before.storage)after.storage.set(key,value);
 after.c.restoreLocalActiveGeneration();const job=snapshot(now);delete job.progress;const record=after.c.applyActiveProStudioJob(job);
 assert.equal(record.placeholderMessage.thought.shown,3);assert.equal(record.placeholderMessage.thought.startedAt,now-26200);
 assert.equal(after.c.Date.now()-record.placeholderMessage.thought.startedAt,146200);assert.equal(after.c.chatMessages.length,1);
});
await test(role+' async conversation history cannot detach the live progress row',async()=>{
 const now=Date.now(),{c}=videoFixture(source,now);const record=c.applyActiveProStudioJob(snapshot(now));const thought=record.placeholderMessage.thought;const key=record.placeholderMessage.thoughtKey;
 c.add('openConv');c.openingConversations=new Set();c.stopTextListen=()=>{};c.renderConvList=()=>{};c.toggleHistory=()=>{};
 c.fetch=async(url,options)=>{assert.ok(url.includes('/conversations?'));assert.ok(!options||!options.method||options.method==='GET');return {json:async()=>({ok:true,messages:[{role:'user',prompt:'Synthetic scene'}]})};};
 await c.openConv('video-chat','video',{silent:false});
 const row=c.chatMessages.find(m=>m.generationJobId==='reload-video');assert.ok(row,'active row disappeared after history response');
 assert.equal(row.thought,thought);assert.equal(row.thoughtKey,key);assert.equal(row.thought.shown,3);
 c.applyActiveProStudioJob(snapshot(now));assert.equal(c.chatMessages.filter(m=>m.generationJobId==='reload-video').length,1);
});
await test(role+' provider-complete media still waits for confirmed R2 without a ready tick',()=>{
 const now=Date.now(),{c}=videoFixture(source,now);const job=snapshot(now);job.progress.stages.ready=now/1000;
 const record=c.applyActiveProStudioJob(job);assert.equal(record.placeholderMessage.thought.outcome,'working');
 assert.equal(record.placeholderMessage.thought.stages.ready,undefined);assert.equal(record.placeholderMessage.thought.shown,3);
});
await test(role+' restored successful completion explicitly uses success in every language',()=>{
 for(const message of ['Generation finished','Генерация завершена','اكتمل التوليد','生成已完成']){
  const {c}=fixture(source);c.add('renderRestoredActiveGenerationResult');const notices=[];c.loadConversations=()=>{};c.toast=(text,tone)=>notices.push({text,tone});c.__svLocaleText=()=>message;
  c.renderRestoredActiveGenerationResult({job_id:'finished',ok:true,type:'video',video_url:'https://example.invalid/synthetic.mp4'},{id:'finished',mode:'video',model:'same-model'});
  assert.equal(notices.length,1);assert.equal(notices[0].tone,'success','wrong notice tone: '+message);
 }
});
await test(role+' visible restored result also uses success and completes the same row',()=>{
 const now=Date.now(),{c}=videoFixture(source,now);c.add('renderRestoredActiveGenerationResult');c.applyActiveProStudioJob(snapshot(now));
 c.restoreChatSpace=()=>{};c.loadConversations=()=>{};c.generatedUrlsFromResponse=()=>['https://example.invalid/synthetic.mp4'];c.generationResultMetadata=()=>({job_id:'reload-video'});
 const notices=[];c.toast=(text,tone)=>notices.push(tone);
 c.renderRestoredActiveGenerationResult({job_id:'reload-video',ok:true,type:'video',video_url:'https://example.invalid/synthetic.mp4'},{id:'reload-video',mode:'video',model:'same-model',conversation_id:'video-chat'});
 assert.deepEqual(notices,['success']);assert.equal(c.chatMessages.filter(m=>m.generationJobId==='reload-video').length,1);assert.equal(c.generationScopes.size,0);
});

await test(role+' page-cache return resumes only status GETs without submitting another generation',async()=>{
 const now=Date.now(),{c}=videoFixture(source,now),handlers=new Map();c.applyActiveProStudioJob(snapshot(now));
 c.window.addEventListener=(name,fn)=>handlers.set(name,fn);c.stopTextListen=()=>{};
 const start=source.indexOf("window.addEventListener('pagehide', () => {\n    stopTextListen(false);");
 const end=source.indexOf('function renderRestoredActiveGenerationResult',start);assert.ok(start>=0&&end>start);
 vm.runInContext(source.slice(start,end),c);
 let calls=0;const watched=[];c.watchGenerationJob=id=>watched.push(id);
 c.fetch=async(url,options)=>{calls++;assert.ok(url.includes('/generation-jobs?'));assert.ok(!options.method||options.method==='GET');return {ok:true,json:async()=>({ok:true,jobs:[snapshot(now)]})};};
 handlers.get('pagehide')();assert.ok(handlers.has('pageshow'),'page-cache restore has no generation resume handler');
 handlers.get('pageshow')({persisted:false});await new Promise(setImmediate);assert.equal(calls,0);
 handlers.get('pageshow')({persisted:true});await new Promise(setImmediate);assert.equal(calls,1);assert.deepEqual(watched,['reload-video']);
 assert.equal(c.chatMessages.filter(m=>m.generationJobId==='reload-video').length,1);assert.equal(c.chatMessages.find(m=>m.generationJobId==='reload-video').thought.shown,3);
});

console.log(JSON.stringify({passed,failed:failures.length,failures}));if(failures.length)process.exitCode=1;
})();
