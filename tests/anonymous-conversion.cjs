const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const {NextResponse}=require('next/server');
function load(file,mocks={}){
 const p=path.resolve(file),m=new Module(p,module);m.filename=p;m.paths=module.paths;
 const req=m.require.bind(m);m.require=n=>n in mocks?mocks[n]:req(n);
 m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,p);return m.exports;
}
const contract=load('lib/anonymous-preview-contract.ts'),notice=contract.ANONYMOUS_PREVIEW_NOTICE;
const helpers=load('lib/anonymous-preview.ts',{'server-only':{},'./anonymous-preview-contract':contract});
const validEnv={BANKVERTO_ANONYMOUS_PREVIEW_ENABLED:'1',BANKVERTO_PREVIEW_SCOPE_CONFIRMED:notice,BANKVERTO_AI_PROCESSING_PERMISSION_CONFIRMED:'true',BANKVERTO_SECURITY_OPERATIONS_CONFIRMED:'true',BANKVERTO_PREVIEW_CAPACITY_CONFIRMED:'true',VERCEL:'1',VERCEL_ENV:'production',BANKVERTO_PREVIEW_HOST:'bankverto.com',BANKVERTO_PREVIEW_TURNSTILE_SITE_KEY:'synthetic-sitekey',BANKVERTO_PREVIEW_TURNSTILE_SECRET:'synthetic-secret-not-real',BANKVERTO_PREVIEW_HMAC_KEY:'a'.repeat(64),BANKVERTO_PREVIEW_VISION_ACCOUNT_ID:'b'.repeat(32),BANKVERTO_PREVIEW_VISION_TOKEN:'synthetic-token-not-real',NEXT_PUBLIC_SUPABASE_URL:'https://synthetic.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'synthetic-not-real'};
const cfg=helpers.anonymousPreviewConfig(validEnv);assert(cfg);
for(const key of ['BANKVERTO_ANONYMOUS_PREVIEW_ENABLED','BANKVERTO_PREVIEW_SCOPE_CONFIRMED','BANKVERTO_AI_PROCESSING_PERMISSION_CONFIRMED','BANKVERTO_SECURITY_OPERATIONS_CONFIRMED','BANKVERTO_PREVIEW_CAPACITY_CONFIRMED','VERCEL','VERCEL_ENV','BANKVERTO_PREVIEW_HOST','BANKVERTO_PREVIEW_TURNSTILE_SITE_KEY','BANKVERTO_PREVIEW_TURNSTILE_SECRET','BANKVERTO_PREVIEW_HMAC_KEY','BANKVERTO_PREVIEW_VISION_ACCOUNT_ID','BANKVERTO_PREVIEW_VISION_TOKEN','SUPABASE_SERVICE_ROLE_KEY']){
 const env={...validEnv};delete env[key];assert.equal(helpers.anonymousPreviewConfig(env),null,key);
}
assert.equal(helpers.anonymousPreviewConfig({...validEnv,BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32)}),null);
assert.equal(helpers.anonymousPreviewConfig({...validEnv,BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32)}),null);
assert.equal(helpers.anonymousPreviewConfig({...validEnv,BANKVERTO_DESIGN_PREVIEW:'1'}),null);
assert.equal(helpers.anonymousPreviewConfig({...validEnv,VERCEL_ENV:'preview',VERCEL_URL:'other.vercel.app'}),null);
const url='https://bankverto.com',headers={'origin':url,'sec-fetch-site':'same-origin','x-vercel-forwarded-for':'192.0.2.1'};
const ip=v=>helpers.previewVisitor(new Request(url,{headers:{'x-vercel-forwarded-for':v}}),cfg);
assert.equal(ip('192.0.2.1'),ip('::ffff:192.0.2.1'));assert.equal(ip('2001:db8:1:2:3:4:5:6'),ip('2001:0db8:0001:0002::99'));
assert.notEqual(ip('2001:db8:1:2::1'),ip('2001:db8:1:3::1'));assert.equal(ip('192.0.2.1, 8.8.8.8'),null);
assert.equal(helpers.previewVisitor(new Request(url,{headers:{'x-forwarded-for':'192.0.2.1'}}),cfg),null);
let enabled=true,allowed=true,consumed=false,dbError=false,verification=true,calls=0,providerCalls=0,rendered=0,providerFail=false,pages=1,auditArgs,turnstileCalls=0;
const mock={...helpers,anonymousPreviewConfig:()=>enabled?cfg:null,verifyPreviewChallenge:async()=>{turnstileCalls++;return verification}};
const db={rpc:async(name,args)=>{calls++;auditArgs=args;if(dbError)return{error:{message:'private'}};if(name==='reserve_anonymous_conversion')return{data:allowed};assert.equal(name,'consume_anonymous_conversion');if(!allowed||consumed)return{data:false};consumed=true;return{data:true}}};
const mocks={'next/server':require('next/server'),'@/lib/anonymous-preview':mock,'@/lib/anonymous-preview-contract':contract,'@/lib/supabase/service-admin':{createServiceAdmin:()=>db},'@/lib/processing/source-rendering':{readStatementPdf:async function*(_bytes,_source,max){assert.equal(max,5);if(pages>max)throw Error('statement_page_limit');for(let i=1;i<=pages;i++){rendered++;yield{pageNumber:i,pageCount:pages,jpeg:Buffer.from([255,216,255,1]),text:'synthetic'}}},readStatementImage:async()=>{rendered++;return {pageNumber:1,pageCount:1,jpeg:Buffer.from([255,216,255,1]),text:''}}},'@/lib/processing/workers-ai.mjs':{createStatementVision:env=>{assert.equal(env.BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID,cfg.account);assert.equal(env.BANKVERTO_VISION_CLOUDFLARE_API_TOKEN,cfg.token);return{extractPage:async()=>{providerCalls++;if(providerFail)throw Error('private provider data');return{rows:[[null,'Synthetic transaction','-12.50',null]],currency:null}}}}}};
const verify=load('app/api/anonymous-preview/verify/route.ts',mocks).POST;
const convert=load('app/(trial)/try-converter/upload/convert/route.ts',mocks).POST;
function form(extra={},h={}){
 const body=new URLSearchParams({adult:'yes',authority:'yes',consent:notice,'cf-turnstile-response':'fake-token',...extra}).toString();
 return new Request(url+'/api/anonymous-preview/verify',{method:'POST',body,headers:{...headers,'content-type':'application/x-www-form-urlencoded','content-length':Buffer.byteLength(body),...h}});
}
function upload(ticket='a'.repeat(64),extra={}){
 const body=Buffer.from('%PDF-1.7 synthetic');const r=new Request(url+'/try-converter/upload/convert',{method:'POST',body,headers:{...headers,'x-preview-notice':notice,'content-type':'application/pdf','content-length':body.length,...extra}});r.cookies={get:()=>ticket?{value:ticket}:undefined};return r;
}
(async()=>{
 // Test actual Turnstile verifier with a local fetch mock; no network.
 const originalFetch=global.fetch;
 try{
  global.fetch=async(_url,init)=>{assert.equal(_url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');assert.equal(init.redirect,'error');assert(!init.body.has('remoteip'));return Response.json({success:true,hostname:'bankverto.com',action:'statement_preview'})};
  assert.equal(await helpers.verifyPreviewChallenge(cfg,'test',new AbortController().signal),true);
  global.fetch=async()=>Response.json({success:true,hostname:'other.example',action:'statement_preview'});assert.equal(await helpers.verifyPreviewChallenge(cfg,'test',new AbortController().signal),false);
  global.fetch=async()=>Response.json({success:true,hostname:'bankverto.com',action:'other'});assert.equal(await helpers.verifyPreviewChallenge(cfg,'test',new AbortController().signal),false);
 }finally{global.fetch=originalFetch}
 enabled=false;assert.equal((await verify(form())).status,404);assert.equal((await convert(upload())).status,404);enabled=true;assert.equal(calls,0);
 assert.equal((await verify(form({}, {origin:'https://other.example'}))).status,403);
 assert.equal((await convert(upload('a'.repeat(64),{origin:'https://other.example'}))).status,403);
 assert.equal((await verify(form({adult:'no'}))).headers.get('location'),url+'/try-converter?status=verification');
 assert.equal((await verify(form({consent:'old'}))).headers.get('location'),url+'/try-converter?status=verification');assert.equal(calls,0);assert.equal(turnstileCalls,0);
 verification=false;assert.match((await verify(form())).headers.get('location'),/status=verification/);verification=true;
 allowed=false;assert.match((await verify(form())).headers.get('location'),/status=capacity/);allowed=true;
 dbError=true;assert.match((await verify(form())).headers.get('location'),/status=unavailable/);dbError=false;
 const v=await verify(form());assert.equal(v.status,303);assert.equal(v.headers.get('location'),url+'/try-converter/upload');
 assert.match(v.headers.get('set-cookie'),/Path=\/try-converter\/upload/);assert.match(v.headers.get('set-cookie'),/HttpOnly/);assert.match(v.headers.get('set-cookie'),/Secure/);assert.match(v.headers.get('set-cookie'),/SameSite=strict/i);
 assert.equal(auditArgs.p_notice,notice);assert.equal(auditArgs.p_visitor,ip('192.0.2.1'));assert.equal(auditArgs.p_challenge,helpers.previewDigest(cfg,'challenge','fake-token'));
 const ticket=v.cookies.get(helpers.PREVIEW_COOKIE).value;assert.equal(auditArgs.p_ticket,helpers.previewDigest(cfg,'ticket',ticket));assert.notEqual(auditArgs.p_ticket,ticket);
 assert.equal((await convert(upload(null))).status,403);assert.equal((await convert(upload(ticket,{'content-type':'text/plain'}))).status,400);assert.equal(providerCalls,0);
 dbError=true;assert.equal((await convert(upload(ticket))).status,503);dbError=false;assert.equal(providerCalls,0);
 pages=6;assert.equal((await convert(upload(ticket))).status,400);assert.equal(providerCalls,0);assert.equal(rendered,0);
 assert.equal((await convert(upload(ticket))).status,429);consumed=false;pages=5;
 const result=await convert(upload(ticket));assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'private, no-store, max-age=0');
 const body=await result.json();assert.equal(body.pages,5);assert.equal(body.rows.length,5);assert.deepEqual(body.rows[0],{page:1,date:null,narration:'Synthetic transaction',amount:'-12.50',balance:null,currency:null});assert.equal(providerCalls,5);
 assert.equal((await convert(upload(ticket))).status,429);assert.equal(providerCalls,5);
 consumed=false;providerFail=true;const failed=await convert(upload(ticket));assert.equal(failed.status,422);assert(!JSON.stringify(await failed.json()).includes('private provider data'));assert.equal(providerCalls,6);
 consumed=false;assert.equal((await convert(upload(ticket,{'content-length':'3000001'}))).status,400);assert.equal(providerCalls,6);
 // Native verification form must send a real Origin while preserving no
 // cross-origin referrer. The upload document retains the generic no-referrer.
 const rules=await load('next.config.ts').default.headers();
 assert.deepEqual(rules.find(r=>r.source==='/try-converter').headers,[{key:'Referrer-Policy',value:'same-origin'}]);
 assert(rules.find(r=>r.headers.some(h=>h.key==='Referrer-Policy'&&h.value==='no-referrer')).source.includes('try-converter'));
 const csp=load('lib/security-policy.ts').securityPolicy,nonce='a'.repeat(32);
 assert(csp(nonce,'https://synthetic.supabase.co',false,false,'challenge').includes('frame-src https://challenges.cloudflare.com'));
 const uploadPolicy=csp(nonce,'https://synthetic.supabase.co',false,false,'upload');assert(!uploadPolicy.includes('cloudflare.com'));assert(!uploadPolicy.includes('posthog.com'));assert(uploadPolicy.includes("connect-src 'self'"));assert(uploadPolicy.includes("frame-src 'none'"));
 console.log('PASS anonymous preview config, trusted network digest, origin, consent, actual challenge validation, ticket scope/replay, no AI on rejection, 5-page/null-field handling, no retry, isolated CSP and private response');
})().catch(e=>{console.error(e);process.exitCode=1});
