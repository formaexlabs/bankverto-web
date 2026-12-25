// Exercise the component's asynchronous upload flow with real request cancellation.
const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
global.crypto=require('node:crypto').webcrypto;
function compile(file,mocks={}){
 const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;
 mod.require=name=>mocks[name]||(name.endsWith('.module.css')?{default:{}}:require(name));
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return mod.exports;
}
const request=compile('lib/upload-request.ts');
const preparation=compile('lib/upload-preparation.ts',{'./upload-request':request});
const documentId='00000000-0000-4000-8000-000000000001';
async function scenario({timeout=false,unmount=false,expired=false,remaining=2}={}){
 const states=[],refs=[],effects=[];let index=0,refIndex=0,mounted=false,assignmentSignal,dispatches=0,preparations=0;
 const react={...require('react'),useState(initial){const n=index++;if(!(n in states))states[n]=initial;return [states[n],value=>{states[n]=typeof value==='function'?value(states[n]):value}]},useRef(initial){const n=refIndex++;return refs[n]??=( {current:initial})},useEffect(effect){if(!mounted)effects.push(effect)},useSyncExternalStore(_sub,getSnapshot){return getSnapshot()},useMemo(fn){return fn()}};
 global.window=new EventTarget();window.location={search:expired?'?resumeId=00000000-0000-4000-8000-000000000099':''};global.document={cookie:''};
 global.fetch=async(url,init={})=>{
  if(url==='/api/processing-readiness')return Response.json({ready:true});
  if(url==='/api/accounts')return Response.json({accounts:[{id:'account',name:'Everyday',active:true}]});
  if(url==='/api/upload/allowance')return Response.json({workspaceId:'workspace',planName:'Free',planCode:'personal_free',uploadLimit:2,uploadsUsed:2-remaining,uploadsRemaining:remaining});
  if(url==='/api/upload/prepare')return Response.json({documentId,workspaceId:'workspace',storagePath:'workspace/'+documentId+'/private.pdf',signedUrl:'https://signed.test/upload',token:'signed-token'});
  if(url==='/api/upload'){
   preparations++;
   if(expired&&preparations===1)return Response.json({code:'upload_session_expired',error:'Expired'},{status:409});
   assert.equal(JSON.parse(init.body).documentId,documentId,'retry must stop using the expired URL reference');
   return Response.json({uploaded:true,jobId:'job'});
  }
  if(url.startsWith('/api/documents/')){assignmentSignal=init.signal;return new Promise((_resolve,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason),{once:true}))}
  if(url==='/api/process'){dispatches++;return Response.json({ok:true})}
  throw Error('Unexpected request '+url);
 };
 const rpc=Promise.resolve({data:'workspace'});rpc.abortSignal=()=>rpc;
 const icons=new Proxy({},{get:()=>()=>null});
 const component=compile('app/(app)/upload/UploadClient.tsx',{
  react,'next/navigation':{useRouter:()=>({push(){throw Error('Cancelled upload must not navigate')}})},'next/link':{default:'a',__esModule:true},
  '@/app/components/PageHeader':{default:'header',__esModule:true},'@/lib/legal-policy':{PROCESSING_NOTICE_VERSION:'test',GRID_PROCESSING_NOTICE_VERSION:'grid-test'},'@/lib/statement-processing-formats':compile('lib/statement-processing-formats.ts'),
  '@/lib/ca-workspace-request':{workspaceCookieValue:()=>''},'lucide-react':icons,
  '@/lib/supabase/browser':{createClient:()=>({auth:{getUser:async()=>({data:{user:{id:'owner'}}})},rpc:()=>rpc})},
  '@/lib/upload-source':{sourceChecksum:async()=> 'a'.repeat(64),quickSourceFingerprint:async()=> 'b'.repeat(64),uploadMime:()=> 'application/pdf',transferSource:async()=>{throw Error('Existing saved source should be reused')},uploadToSignedStorageUrl:async()=>{}},
  '@/lib/upload-idempotency':{deriveUploadDocumentId:async()=>documentId},
  '@/lib/upload-resume':{UPLOAD_SESSION_ENDED:'session-ended',uploadResumeReference:async()=>({key:'opaque-key',id:documentId}),rememberUploadResume(){},forgetUploadResume(){}},
  '@/lib/upload-preparation':preparation,
  '@/lib/pdf-bounded-scan':compile('lib/pdf-bounded-scan.ts'),
  '@/lib/upload-allowance':compile('lib/upload-allowance.ts'),
  '@/lib/upload-request':{...request,uploadRequest:(url,init,signal,ms)=>request.uploadRequest(url,init,signal,timeout&&url.startsWith('/api/documents/')?5:ms)},
 }).default;
 let tree;const render=()=>{index=0;refIndex=0;tree=component({});return tree};
 const nodes=()=>{const out=[];function visit(node){if(!node||typeof node!=='object')return;if(Array.isArray(node)){node.forEach(visit);return}out.push(node);visit(node.props?.children)}visit(tree);return out};
 const find=predicate=>{const node=nodes().find(predicate);assert(node,'expected control is rendered');return node};
 const turn=()=>new Promise(setImmediate);
 const waitFor=async(predicate,label,timeoutMs=2000)=>{
  const deadline=Date.now()+timeoutMs;
  while(!predicate()){
   if(Date.now()>=deadline)throw new assert.AssertionError({message:label});
   await turn();
  }
 };
 render();const cleanups=effects.map(effect=>effect());mounted=true;
 try{
  await turn();render();
  assert(nodes().some(n=>n.props?.id==='upload-allowance'&&n.props.children.includes(`${remaining} uploads remaining`)));
  if(!expired){
   find(n=>n.type==='input'&&n.props.type==='file').props.onChange({target:{files:[new File(['a'],'a.pdf'),new File(['b'],'b.pdf'),new File(['c'],'c.pdf')],value:''}});render();
   assert.equal(states[0].length,0,'selection cannot exceed the current remaining allowance');
  }
  find(n=>n.type==='input'&&n.props.type==='file').props.onChange({target:{files:[new File(['synthetic'],'private.pdf')],value:''}});render();
  find(n=>n.type==='select').props.onChange({target:{value:'account'}});
  find(n=>n.type==='input'&&n.props.type==='password').props.onChange({target:{value:'private-password'}});render();
  const submit=()=>find(n=>n.type==='button'&&n.props.className==='btn primary').props.onClick();
  submit();await turn();
  if(expired){await waitFor(()=>!states[1],'expired resume attempt finishes');render();assert.equal(states[0][0].id,undefined);submit()}
  await waitFor(()=>Boolean(assignmentSignal),'reaches account assignment');render();
  if(unmount)cleanups.forEach(cleanup=>cleanup?.());
  else if(!timeout)find(n=>n.type==='button'&&n.props.children==='Stop transfer').props.onClick();
  if(timeout)await new Promise(resolve=>setTimeout(resolve,15));
  await waitFor(()=>!states[1],'upload stops cleanly');render();
  assert(assignmentSignal.aborted);assert.equal(dispatches,0);assert.equal(states[1],false);
  assert.equal(states[0][0].id,documentId,'uncertain account assignment preserves the saved statement ID');
  assert.equal(states[0][0].password,'');assert.equal(states[0][0].stage,timeout?'error':'cancelled');
  assert(nodes().some(n=>n.props?.href==='/statements/'+documentId),'saved statement remains available');
 }finally{
  if(!unmount)cleanups.forEach(cleanup=>cleanup?.());
 }
}
(async()=>{
 await scenario();await scenario({timeout:true});await scenario({unmount:true});await scenario({expired:true});await scenario({remaining:0});
 console.log('PASS component: stop, unmount and assignment timeout preserve saved IDs, clear passwords and prevent dispatch; expired resume URL recovers');
})().catch(error=>{console.error(error);process.exitCode=1});
