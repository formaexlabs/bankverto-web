const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
function compile(file,overrides={}){const mod=new Module(file,module);mod.paths=module.paths;const original=mod.require.bind(mod);mod.require=name=>overrides[name]||original(name);mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return mod.exports}
const support=compile('lib/format-support.ts');
for(const extension of ['pdf','csv','png','jpg','jpeg','xls','xlsx','ofx','qfx','xml','mt940','sta'])assert(support.formatSupportMime('statement.'+extension));
assert.equal(support.formatSupportMime('statement.html'),null);
const id='11111111-1111-4111-8111-111111111111',doc='22222222-2222-4222-8222-222222222222';
let calls=[],tokens=0,transferred=false,actor=true;
const client={auth:{getUser:async()=>({data:{user:actor?{id}:null}})},rpc:async(name,args)=>{calls.push({name,args});if(name==='prepare_format_support_upload')return {data:{id,storagePath:'synthetic/source.pdf',uploaded:false}};if(name==='finish_format_support_upload')return transferred?{data:doc}:{error:{message:'format_support_transfer_incomplete'}};return {data:false}},storage:{from:()=>({createSignedUploadUrl:async()=>{tokens++;return {data:{token:'synthetic-only-token'}}}})}};
const response={NextResponse:{json:(body,init={})=>({body,status:init.status||200,headers:init.headers})}};
const route=compile('app/api/format-support/route.ts',{'next/server':response,'@/lib/supabase/server':{createClient:async()=>client},'@/lib/format-support':support});
const body={action:'prepare',id,documentId:doc,filename:'synthetic.pdf',mimeType:'application/pdf',byteSize:100,sha256:'a'.repeat(64),consented:true,noticeVersion:support.FORMAT_SUPPORT_NOTICE};
const request=value=>new Request('https://synthetic.invalid/api/format-support',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
(async()=>{
 for(const patch of [{consented:false},{consented:'true'},{noticeVersion:'old'},{filename:'source.exe'},{byteSize:0}]){assert.equal((await route.POST(request({...body,...patch}))).status,400);assert.equal(calls.length,0);assert.equal(tokens,0)}
 actor=false;assert.equal((await route.POST(request(body))).status,401);actor=true;
 const prepared=await route.POST(request(body));assert.equal(prepared.status,200);assert.equal(tokens,1);assert.equal(prepared.body.token,'synthetic-only-token');assert(calls[0].args.p_consented===true);assert(prepared.headers['Cache-Control'].includes('no-store'));
 transferred=true;const resumed=await route.POST(request(body));assert.equal(resumed.body.uploaded,true);assert.equal(resumed.body.requestId,doc);assert.equal(tokens,1,'lost transfer response recovers without minting another token');
 const Uploader=compile('app/components/FormatSupportUpload.tsx',{'@/lib/supabase/browser':{createClient:()=>{throw Error('unexpected transfer')}},'@/lib/upload-source':{sourceChecksum:()=>{throw Error('unexpected file read')}},'@/lib/format-support':support}).default;
 const html=renderToStaticMarkup(React.createElement(Uploader,{documentId:doc}));assert.match(html,/type="checkbox"/);assert.doesNotMatch(html,/type="checkbox"[^>]*checked/);assert.match(html,/disabled=""[^>]*>Upload consented copy/);assert.match(html,/does not grant permission for training/);
 console.log('PASS no file/token before explicit consent, authenticated validation, response-loss recovery and unchecked upload UI');
})().catch(error=>{console.error(error.message);process.exitCode=1});
