const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const parser={exports:{}};
new Function('exports','module',process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'])(parser.exports,parser);
const file=process.env.HISTORY_REFERENCE_CLIENT_SOURCE || ['../webapp/js/cabinet.js','../studio/js/website-studio.js']
 .map(name=>path.join(__dirname,name)).find(name=>fs.existsSync(name));
const source=fs.readFileSync(file,'utf8'),functions=new Map();
(function walk(node){if(!node||typeof node!=='object')return;if(node.type==='FunctionDeclaration')functions.set(node.id.name,node);for(const value of Object.values(node)){if(Array.isArray(value))value.forEach(walk);else if(value&&typeof value==='object')walk(value);}})(parser.exports.parse(source,{ecmaVersion:'latest'}));
function harness(){
 const uploads=[];
 const context={Blob,File,atob,console:{info(){}},imageState:{referenceSourceByUrl:{}},currentConvId:'same-chat',
  getTelegramId:()=>101,uiLang:()=> 'en',imageStyleSheetItem:()=>null,
  uploadProStudioMediaFile:async file=>{uploads.push(file);return 'https://api.test/api/public/storage/generated/video-inputs/upload.png?media_exp=9999999999&media_sig=test';},
  fetch:async()=>assert.fail('History URLs must not be downloaded or re-uploaded by the browser')};
 vm.createContext(context);
 for(const name of ['generationReferenceType','generationReferenceDiagnostics','normalizeGenerationImageReference','buildGenerationRequest']){
  const node=functions.get(name);if(node)vm.runInContext(source.slice(node.start,node.end),context);
 }
 return {context,uploads,build:urls=>context.buildGenerationRequest({mode:'image',model:'seedream_4_5',provider:'bytedance',prompt:'same prompt',userReferences:urls,imageOptions:{referenceImageUrls:urls},clientRequestId:'same-request'})};
}
const key='generated/images/jobs/'+'a'.repeat(64)+'/'+'b'.repeat(64)+'.jpeg';
for(const [name,url] of [
 ['recent direct R2 output','https://account.r2.cloudflarestorage.com/private/'+key+'?X-Amz-Signature=signature#media_exp=9999999999&media_sig=capability'],
 ['recent proxy output','https://api.test/api/public/storage/'+key+'?media_exp=9999999999&media_sig=capability'],
 ['old output with an expired capability','https://api.test/api/public/storage/'+key+'?media_exp=1&media_sig=expired'],
])test(name+' reaches API payload preparation without being mistaken for base64',async()=>{
 const h=harness();const result=await h.build([url]);
 assert.equal(result.payload.image_options.referenceImageUrls[0],url);
 assert.equal(result.payload.image_options.referenceImages[0],url);
 assert.equal(result.payload.client_request_id,'same-request');
 assert.equal(result.payload.prompt,'same prompt');assert.equal(h.uploads.length,0);
 assert.equal(JSON.parse(result.serialized).image_options.referenceImageUrls[0],url);
});
test('inline image bytes still go through the validated upload before entering the payload',async()=>{
 const h=harness(),result=await h.build(['A'.repeat(256)]);
 assert.equal(h.uploads.length,1);
 assert.equal(result.payload.image_options.referenceImageUrls.length,1);
 assert.match(result.payload.image_options.referenceImageUrls[0],/^https:\/\//);
 assert(!result.serialized.includes('A'.repeat(256)));
});
test('a failed conversion/upload cannot silently discard a reference or dispatch generation',async()=>{
 const h=harness();h.context.uploadProStudioMediaFile=async()=>{throw Error('synthetic upload rejected');};
 await assert.rejects(h.build(['A'.repeat(256)]),/synthetic upload rejected/);
});
