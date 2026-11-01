const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const {webcrypto}=require('node:crypto');global.crypto=webcrypto;
const cache=new Map();
function compile(file,mocks={}){
 const full=path.resolve(file);if(cache.has(full))return cache.get(full);
 const mod=new Module(full,module);mod.filename=full;mod.paths=module.paths;
 mod.require=name=>mocks[name]||((name.startsWith('.')&&fs.existsSync(path.resolve(path.dirname(full),name+'.ts')))?compile(path.resolve(path.dirname(full),name+'.ts'),mocks):require(name));
 mod._compile(ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,full);
 cache.set(full,mod.exports);return mod.exports;
}
class Storage{constructor(){this.data=new Map()}get length(){return this.data.size}key(i){return [...this.data.keys()][i]??null}getItem(k){return this.data.get(k)??null}setItem(k,v){this.data.set(k,v)}removeItem(k){this.data.delete(k)}}
global.localStorage=new Storage();global.window=new EventTarget();
(async()=>{
 const resume=compile('lib/upload-resume.ts');
 const context={userId:'private-user',workspaceId:'private-workspace',clientId:'private-client',checksum:'a'.repeat(64),filename:'PRIVATE ACCOUNT 123.pdf'};
 const first=await resume.uploadResumeReference(context);
 assert.equal((await resume.uploadResumeReference(context)).id,first.id);
 const stored=JSON.stringify([...localStorage.data]);
 for(const value of Object.values(context))assert(!stored.includes(value),'raw identifying metadata must not be persisted');
 assert.notEqual((await resume.uploadResumeReference({...context,workspaceId:'another-workspace'})).id,first.id,'workspaces have independent opaque references');
 localStorage.setItem('bankverto-upload:private-name.pdf',JSON.stringify({expiresAt:Date.now()+1000}));
 localStorage.setItem('tus::bankverto:private-workspace',JSON.stringify({expiresAt:Date.now()+1000}));
 localStorage.setItem('bankverto-resume:v3:malformed','not-json');
 resume.pruneUploadResumeState();
 for(const key of localStorage.data.keys())assert(!key.includes('private-name')&&!key.includes('private-workspace')&&!key.includes('malformed'));
 const originalNow=Date.now;Date.now=()=>originalNow()+25*60*60*1000;
 assert.notEqual((await resume.uploadResumeReference(context)).id,first.id,'expired references do not resume');Date.now=originalNow;
 const second=await resume.uploadResumeReference(context);
 const urls=resume.uploadUrlStorage(second.key);
 const opaqueURL='https://synthetic.storage.supabase.co/storage/v1/upload/resumable/upload-id';
 await urls.addUpload(second.key,{uploadUrl:opaqueURL,size:10,metadata:{objectName:'private-workspace/private.pdf'},creationTime:new Date().toISOString()});
 assert(!JSON.stringify([...localStorage.data]).includes(opaqueURL),'TUS URL is opaque at rest');
 assert.equal((await urls.findUploadsByFingerprint(second.key))[0].uploadUrl,opaqueURL);
 resume.clearUploadResumeState();assert.equal(localStorage.length,0);
 assert.equal((await urls.findUploadsByFingerprint(second.key)).length,0,'old transfer cannot restore resume metadata after logout');
 await urls.addUpload(second.key,{uploadUrl:opaqueURL,size:10,metadata:{},creationTime:new Date().toISOString()});
 assert.equal(localStorage.length,0,'late TUS callbacks cannot recreate state after logout');
 let authChange;
 const authClient={auth:{onAuthStateChange(callback){authChange=callback}}};
 const browser=compile('lib/supabase/browser.ts',{'@supabase/ssr':{createBrowserClient:()=>authClient}});
 browser.createClient();authChange('INITIAL_SESSION',{user:{id:'owner'}});
 await resume.uploadResumeReference(context);
 const entriesBefore=localStorage.length;authChange('SIGNED_IN',{user:{id:'owner'}});
 assert.equal(localStorage.length,entriesBefore,'same-user session confirmation must not interrupt transfers');
 authChange('SIGNED_OUT',null);assert.equal(localStorage.length,0);
 authChange('SIGNED_IN',{user:{id:'different-owner'}});
 assert.notEqual((await resume.uploadResumeReference({...context,userId:'different-owner'})).id,second.id);
 resume.clearUploadResumeState();
 const availableStorage=localStorage;
 global.localStorage={get length(){throw Error('blocked')},getItem(){throw Error('blocked')},setItem(){throw Error('blocked')},removeItem(){throw Error('blocked')}};
 const memoryOnly=await resume.uploadResumeReference(context);
 assert.equal((await resume.uploadResumeReference(context)).id,memoryOnly.id,'blocked storage uses a bounded in-memory resume reference');
 resume.clearUploadResumeState();global.localStorage=availableStorage;
 const request=compile('lib/upload-request.ts');
 global.fetch=(_url,options)=>new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true}));
 await assert.rejects(()=>request.uploadRequest('/synthetic',{},undefined,5),error=>error.name==='TimeoutError');
 const controller=new AbortController();const pending=request.uploadRequest('/synthetic',{},controller.signal,1000);controller.abort();
 await assert.rejects(()=>pending,error=>error.name==='AbortError');
 global.fetch=async()=>new Response(new ReadableStream({start(){}}));
 await assert.rejects(()=>request.uploadRequest('/synthetic',{},undefined,5),error=>error.name==='TimeoutError');
 let instances=[];
 class FakeUpload{
  constructor(file,options){this.options=options;this.aborts=[];instances.push(this)}
  async findPreviousUploads(){return []}
  resumeFromPreviousUpload(){}
  start(){this.started=true}
  async abort(terminate){this.aborts.push(terminate)}
 }
 const source=compile('lib/upload-source.ts',{'tus-js-client':{Upload:FakeUpload,DefaultHttpStack:class{getName(){return 'synthetic'}}}});
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://synthetic.supabase.co';
 const stop=new AbortController(),file=new File(['synthetic'],'PRIVATE.csv');
 const transfer=source.transferSource({},file,'private-workspace/private.csv','text/csv',()=>{},{signal:stop.signal,timeoutMs:1000});
 await new Promise(setImmediate);assert(instances[0].started);stop.abort();
 await assert.rejects(()=>transfer,error=>error.name==='AbortError');assert.deepEqual(instances[0].aborts,[false]);
 const timeout=source.transferSource({},file,'private-workspace/private.csv','text/csv',()=>{},{timeoutMs:5});
 await assert.rejects(()=>timeout,error=>error.name==='TimeoutError');assert.deepEqual(instances[1].aborts,[false]);
 const preaborted=new AbortController();preaborted.abort();
 await assert.rejects(()=>source.transferSource({},file,'path','text/csv',()=>{},{signal:preaborted.signal}),error=>error.name==='AbortError');
 assert.equal(instances.length,2,'pre-aborted transfer never starts TUS');
 let releasePrevious;
 FakeUpload.prototype.findPreviousUploads=()=>new Promise(resolve=>{releasePrevious=resolve});
 const pendingStop=new AbortController();
 const waiting=source.transferSource({},file,'path','text/csv',()=>{},{signal:pendingStop.signal,timeoutMs:1000});
 await new Promise(setImmediate);pendingStop.abort();await assert.rejects(()=>waiting,error=>error.name==='AbortError');
 releasePrevious([]);await new Promise(setImmediate);
 assert(!instances[2].started,'late resume storage response cannot start a cancelled transfer');
 assert.deepEqual(instances[2].aborts,[false]);
 console.log('PASS opaque expiring upload/TUS metadata, logout erasure, request timeout and cancellation');
})().catch(error=>{console.error(error);process.exitCode=1});
