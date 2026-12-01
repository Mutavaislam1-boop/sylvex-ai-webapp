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

(async()=>{
for(const [role,file] of [fs.existsSync(path.join(__dirname,'../webapp/js/cabinet.js')) ? ['api','webapp/js/cabinet.js'] : ['site','studio/js/website-studio.js']]){
 const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 await test(role+' independent requests, same model and unrelated categories',()=>{
   const {c}=fixture(source);
   const first=c.transitionActiveGeneration('begin',{mode:'text',model:'same-model',requestId:'request-one'});
   const second=c.transitionActiveGeneration('begin',{mode:'text',model:'same-model',requestId:'request-two'});
   assert.notEqual(first,second);assert.equal(c.generationScopes.size,2);
   c.transitionActiveGeneration('job',{id:'job-one',mode:'text',requestId:'request-one',status:'processing'});
   c.transitionActiveGeneration('job',{id:'job-two',mode:'text',requestId:'request-two',status:'queued'});
   c.transitionActiveGeneration('job',{id:'job-video',mode:'video',model:'other-model',requestId:'request-three',status:'provider_processing'});
   assert.equal(c.generationScopes.size,3);c.clearActiveProStudioJob('job-one');
   assert.ok(c.generationRecord('job-two'));assert.ok(c.generationRecord('job-video'));assert.equal(c.generationScopes.size,2);
 });
 await test(role+' completion animations stay with their job when result rows move',()=>{
   const {c}=fixture(source);c.add('adoptReplacedGenerationThoughts');c.chatThoughtSeen=new WeakSet();
   const thoughtA=c.createGenerationThought('image'),thoughtB=c.createGenerationThought('video');
   const pendingA={role:'ai',generationLoading:true,generationJobId:'a',thought:thoughtA};
   const pendingB={role:'ai',generationLoading:true,generationJobId:'b',thought:thoughtB};
   const resultB={role:'ai',metadata:{job_id:'b'}},resultA={role:'ai',metadata:{job_id:'a'}};
   c.chatMessages.push(resultB,resultA);
   c.chatThoughtTracks.set('a',{list:c.chatMessages,index:0,message:pendingA});
   c.chatThoughtTracks.set('b',{list:c.chatMessages,index:1,message:pendingB});
   c.adoptReplacedGenerationThoughts();assert.equal(resultA.thought,thoughtA);assert.equal(resultB.thought,thoughtB);
 });
 await test(role+' one restored indicator per job; other unassigned request retained',()=>{
   const {c}=fixture(source);const unassigned={role:'ai',generationLoading:true,...c.generationLoadingThought('image')};
   c.studioMode='image';c.chatMessages.push(unassigned);
   c.applyActiveProStudioJob({id:'same-id',mode:'image',model:'same-model',status:'processing'});
   c.applyActiveProStudioJob({id:'same-id',mode:'image',model:'same-model',status:'processing'});
   assert.equal(c.chatMessages.filter(m=>m.generationJobId==='same-id').length,1);
   assert.ok(c.chatMessages.includes(unassigned));assert.equal(c.generationScopes.size,1);
 });
 await test(role+' restoring a background video does not switch current tool',()=>{
   const {c}=fixture(source);c.updateComposerMode=()=>{throw Error('forced tool switch');};
   c.applyActiveProStudioJob({id:'video-id',mode:'video',model:'video-model',status:'processing'});
   assert.equal(c.studioMode,'text');assert.equal(c.chatMessages.length,0);assert.ok(c.generationRecord('video-id'));
 });
 await test(role+' refresh restores timer and confirmed stage without replay',()=>{
   const {c,storage}=fixture(source);const now=Date.now();
   storage.set(c.activeGenerationStorageKey(),JSON.stringify([{jobId:'restore',mode:'text',model:'same-model',status:'processing',startedAt:now-60000,thought:{kind:'text',stages:{received:now-60000,sent:now-59000,accepted:now-58000,processing:now-57000},shown:3,startedAt:now-60000,outcome:'working',closed:false}}]));
   c.restoreLocalActiveGeneration();c.applyActiveProStudioJob({id:'restore',mode:'text',model:'same-model',status:'processing'});
   const thought=c.chatMessages[0].thought;
   assert.equal(thought.startedAt,now-60000);assert.equal(thought.shown,3);assert.equal(c.chatMessages.length,1);
   c.applyGenerationThoughtProgress(thought,{server_time:1000,stages:{received:940,sent:941,accepted:942,processing:943}});
   assert.ok(Math.abs(thought.startedAt-(Date.now()-60000))<100);assert.equal(thought.shown,3);
 });
 await test(role+' text completes immediately; media retains its short finish transition',()=>{
   const {c}=fixture(source);const text=c.createGenerationThought('text'),media=c.createGenerationThought('video');
   c.finishGenerationThought(text);assert.equal(c.generationThoughtDone(text),true);assert.equal(text.shown,5);
   c.finishGenerationThought(media);assert.equal(media.closed,false);assert.equal(c.generationThoughtTarget(media),5);
 });
 await test(role+' media remains on actual processing stage however long provider takes',()=>{
   const {c}=fixture(source);const thought=c.createGenerationThought('video');thought.restored=true;
   c.applyGenerationThoughtProgress(thought,{server_time:Date.now()/1000,stages:{received:1,sent:2,accepted:3,processing:4}});
   assert.equal(thought.outcome,'working');assert.equal(c.generationThoughtTarget(thought),3);assert.equal(thought.shown,3);assert.equal(c.generationThoughtDone(thought),false);
 });
 await test(role+' partial text updates the right row and never marks it complete',()=>{
   const {c}=fixture(source);const a=c.applyActiveProStudioJob({id:'a',mode:'text',model:'same-model',status:'processing'});
   c.applyActiveProStudioJob({id:'b',mode:'text',model:'same-model',status:'processing'});
   c.applyPartialGenerationText('a','A growing answer');
   assert.equal(a.placeholderMessage.partialText,'A growing answer');assert.ok(a.placeholderMessage.textLoading);
   assert.equal(c.generationRecord('b').placeholderMessage.partialText,undefined);
 });
 await test(role+' network interruption and long processing keep polling, then return complete text',async()=>{
   const {c,events,renders}=fixture(source);
   c.applyActiveProStudioJob({id:'poll',mode:'text',model:'same-model',status:'processing'});
   let calls=0;
   c.fetch=async()=>{calls++;if(calls===1)throw Error('synthetic offline');return {ok:true,json:async()=>({ok:true,job_id:'poll',mode:'text',status:calls===4?'completed':'provider_processing',progress:{},result:calls===4?{ok:true,text:'Final'}:{partial_text:'Partial '+calls}})};};
   const result=await c.waitGenerationJob('poll');assert.equal(calls,4);assert.equal(result.text,'Final');
   assert.ok(renders.some(rows=>rows.some(row=>row.partialText==='Partial 2')));assert.ok(events.every(event=>event.type==='sylvex:generation-progress'));
 });
 await test(role+' escaped streamed output uses the existing text bubble',()=>{
   const {c,nodes}=fixture(source);const render=nodes.get('renderChat');let arrow;
   function walk(n){if(!n||typeof n!=='object')return;if(n.type==='VariableDeclarator'&&n.id.name==='messageHtml')arrow=n.init;for(const v of Object.values(n))if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);}walk(render);
   c.S={escapeHtml:s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')};
   vm.runInContext('globalThis.renderPartial='+source.slice(arrow.start,arrow.end),c);
   const html=c.renderPartial({textLoading:true,partialText:'<script>\nhello'},0);
   assert.ok(html.includes('&lt;script&gt;<br>hello'));assert.ok(!html.includes('<script>'));
 });
 await test(role+' completed while offline is displayed once without a new submission',()=>{
   const {c}=fixture(source);c.add('renderRestoredActiveGenerationResult');
   c.restoreChatSpace=()=>{};c.loadConversations=()=>{};c.toast=()=>{};
   const job={id:'offline-ready',mode:'text',model:'same-model',status:'completed',result:{ok:true,text:'Saved answer',storage_status:'completed'}};
   c.chatMessages.push({role:'ai',textLoading:true,generationJobId:job.id,...c.generationLoadingThought('text')});
   c.restoreActiveGenerationJobs([job]);c.restoreActiveGenerationJobs([job]);
   assert.equal(c.chatMessages.length,1);assert.equal(c.chatMessages[0].text,'Saved answer');assert.equal(c.chatMessages[0].generationJobId,job.id);
 });
 await test(role+' status restoration uses only GET and all known active jobs',async()=>{
   const {c}=fixture(source);const watched=[];
   c.watchGenerationJob=(id)=>watched.push(id);c.fetch=async(url,options)=>{assert.ok(url.includes('/generation-jobs?'));assert.ok(!options.method||options.method==='GET');return {ok:true,json:async()=>({ok:true,jobs:[{id:'a',mode:'text',model:'same-model',status:'processing'},{id:'b',mode:'video',status:'provider_processing'}]})};};
   await c.restoreActiveProStudioJob();assert.deepEqual(watched,['a','b']);assert.equal(c.studioMode,'text');
 });
 await test(role+' global generation locks removed; server queue owns capacity',()=>{
   assert.ok(!/activeGenerationLocked|generationSubmitting|textRequestInFlight/.test(source));
   assert.ok(source.includes('textRequestsInFlight.has(requestId)'));assert.ok(source.includes('generationRequestsInFlight.has(requestId)'));
 });
 await test(role+' duplicate identity follows actual inputs, not request id or model alone',()=>{
   const {c}=fixture(source);
   const a={mode:'image',model:'same-model',prompt:'First',image_options:{count:1,style:'auto'},client_request_id:'one',price_snapshot:{final_credits:7}};
   const same={...a,image_options:{style:'auto',count:1},client_request_id:'two',price_snapshot:{final_credits:8}};
   assert.equal(c.generationRequestInputKey(a),c.generationRequestInputKey(same));
   assert.notEqual(c.generationRequestInputKey(a),c.generationRequestInputKey({...a,prompt:'Independent'}));
   assert.notEqual(c.generationRequestInputKey(a),c.generationRequestInputKey({...a,image_options:{count:2,style:'auto'}}));
 });
 await test(role+' identical active input is stopped before a second POST',async()=>{
   const {c}=fixture(source);c.add('callGenerateCore');let posts=0,complete;
   Object.assign(c,{generationInputsUploading:()=>false,isVoiceMode:()=>false,isImageMode:()=>false,isVideoMode:()=>false,isMusicMode:()=>false,
     pickProviderHint:()=> 'grok',textOptionsPayload:()=>({}),sylvexModelCatalog:()=>[],mediaGenerationRequest:null,
     buildGenerationRequest:async state=>{
       const payload={telegram_id:1,prompt:state.prompt,mode:state.mode,model:state.model,provider:state.provider,text_options:state.textOptions,
         history:state.history,conversation_id:state.conversationId,client_request_id:state.clientRequestId,language:'en'};
       return {payload,serialized:JSON.stringify(payload)};
     },
     fetch:async()=>{posts++;return {ok:true,status:200,json:async()=>({ok:true,job_id:'existing-job',status:'queued'})};},
     waitGeneration:async()=>new Promise(resolve=>{complete=resolve;})});
   const firstOptions={clientRequestId:'one'};
   const first=c.callGenerateCore('Same prompt',null,[],null,firstOptions);
   while(!complete)await new Promise(setImmediate);
   await assert.rejects(c.callGenerateCore('Same prompt',null,[],null,{clientRequestId:'two'}),error=>error.duplicateGeneration===true);
   assert.equal(posts,1);assert.ok(c.generationRequestsInFlight.has(firstOptions.inputKey));
   complete({ok:true,text:'Answer',job_id:'existing-job'});await first;
 });
 await test(role+' request wrapper accepts concurrent jobs and coalesces an identical request id',async()=>{
   const {c}=fixture(source);c.add('callGenerate');const pending=new Map();
   c.loadConversations=()=>{};c.toast=()=>{};c.emitGenerationResultOnce=()=>{};
   c.callGenerateCore=(prompt,attachment,refs,video,options)=>{
     const job=c.transitionActiveGeneration('job',{id:options.clientRequestId,requestId:options.clientRequestId,mode:'text',model:'same-model',status:'processing'});
     job.placeholderMessage=options.requestPlaceholder;job.placeholderMessage.generationJobId=job.jobId;
     return new Promise(resolve=>pending.set(options.clientRequestId,resolve));
   };
   c.chatMessages.push({role:'ai',textLoading:true,...c.generationLoadingThought('text')},{role:'ai',textLoading:true,...c.generationLoadingThought('text')});
   const first=c.callGenerate('one',null,[],null,{loadingIndex:0,clientRequestId:'one'});
   const second=c.callGenerate('two',null,[],null,{loadingIndex:1,clientRequestId:'two'});
   assert.equal(c.generationScopes.size,2);assert.equal(pending.size,2);
   await assert.rejects(c.callGenerate('one',null,[],null,{loadingIndex:0,clientRequestId:'one'}),error=>error.activeGeneration===true);
   pending.get('two')({job_id:'two',result:{ok:true,text:'second',job_id:'two'}});assert.equal((await second).result.text,'second');
   pending.get('one')({job_id:'one',result:{ok:true,text:'first',job_id:'one'}});assert.equal((await first).result.text,'first');
   assert.equal(c.generationRequestsInFlight.size,0);assert.equal(c.chatMessages[0].generationJobId,'one');assert.equal(c.chatMessages[1].generationJobId,'two');
 });
 await test(role+' removing an earlier row does not redirect a tool result to another job',async()=>{
   const {c}=fixture(source);c.add('generateLogoTool');let resolve;
   Object.assign(c,{activePhotoTool:'logo',logoState:{},guestNeedsAccount:()=>false,logoReferenceById:()=>null,photoToolPrompt:()=> 'Synthetic logo',renderPhotoToolModal(){},
      generatedUrlsFromResponse:()=>['/synthetic.png'],generatedThumbsFromResponse:()=>[],addGeneratedImages(){},imageGenerationMetadata:()=>({job_id:'logo-job'}),toast(){},loadConversations(){}});
   c.chatMessages.push({role:'user',text:'Earlier row'});
   c.callGenerate=async()=>new Promise(done=>{resolve=done;});
   const toolState={files:[]};const result=c.generateLogoTool(null,toolState,'Synthetic brief');
   const placeholder=c.chatMessages[1];c.chatMessages.splice(0,1);
   resolve({job_id:'logo-job',result:{ok:true,svg_url:'/synthetic.svg',job_id:'logo-job'}});await result;
   assert.equal(c.chatMessages.length,1);assert.ok(c.chatMessages[0].imageResultMini);assert.equal(c.chatMessages[0].metadata.job_id,'logo-job');assert.equal(toolState.generating,false);
   assert.notEqual(c.chatMessages[0],placeholder);
 });
 await test(role+' text requests have independent completion and failure rows',async()=>{
   const {c}=fixture(source);c.add('runTextGeneration');const pending=new Map();
   Object.assign(c,{stopTextListen(){},loadConversations(){},toast(){},buildGenerationErrorMessage:()=>({role:'ai',isError:true})});
   c.callGenerate=(prompt,attachment,refs,video,options)=>new Promise((resolve,reject)=>pending.set(options.clientRequestId,{resolve,reject}));
   const a=c.runTextGeneration({prompt:'A',requestId:'a'}),b=c.runTextGeneration({prompt:'B',requestId:'b'});
   assert.equal(c.textRequestsInFlight.size,2);assert.equal(pending.size,2);
   pending.get('a').reject(new Error('Synthetic failure'));await a;
   pending.get('b').resolve({ok:true,text:'B answer',job_id:'b'});await b;
   assert.equal(c.chatMessages.length,2);assert.ok(c.chatMessages[0].isError);assert.equal(c.chatMessages[1].text,'B answer');assert.equal(c.textRequestsInFlight.size,0);
 });
 await test(role+' late result cannot enter a different signed-in account',async()=>{
   const {c}=fixture(source);c.add('callGenerate');let owner=1,resolve;
   c.localAccountStorageOwner=()=>owner;
   c.callGenerateCore=async()=>new Promise(done=>{resolve=done;});
   c.chatMessages.push({role:'ai',textLoading:true,...c.generationLoadingThought('text')});
   const pending=c.callGenerate('Old account',null,[],null,{loadingIndex:0,clientRequestId:'old'});
   owner=2;c.chatMessages=[{role:'user',text:'New account draft'}];
   resolve({job_id:'old',result:{ok:true,text:'Private old account result'}});
   await assert.rejects(pending,error=>error.activeGeneration===true);
   assert.equal(c.chatMessages.length,1);assert.equal(c.chatMessages[0].text,'New account draft');
 });

}
const result={passed,failed:failures.length,failures};
console.log(JSON.stringify({passed,failed:failures.length}));if(failures.length)process.exitCode=1;
})();
