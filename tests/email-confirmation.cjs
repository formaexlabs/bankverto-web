const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
function compile(path,overrides={}){
 const mod=new Module(path,module);mod.filename=path;mod.paths=module.paths;
 const original=mod.require.bind(mod);mod.require=name=>overrides[name]||original(name);
 mod._compile(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,path);
 return mod.exports;
}
const {safeReturnTo}=compile('lib/navigation.ts');
const bodyReader=compile('lib/request-body.ts');
const {NextRequest,NextResponse}=require('next/server');
const {match}=require('next/dist/compiled/path-to-regexp');
let calls=[],failure=null,unavailable=false,mailUsers=[];
let currentUser=null,sessionError=null,sessionless=false;
const route=compile('app/auth/confirm/route.ts',{
 'next/server':{NextResponse},
 '@supabase/ssr':{createServerClient:(_url,_key,options)=>({auth:{
  getUser:async()=>({data:{user:currentUser},error:sessionError}),
  verifyOtp:async value=>{
   calls.push(value);
   if(unavailable)throw Error('private provider text');
   if(failure)return {error:failure,data:{user:null,session:null}};
   if(sessionless)return {error:null,data:{user:null,session:null}};
   options.cookies.setAll([{name:'session',value:'test',options:{httpOnly:true}}]);
   return {error:null,data:{session:{},user:{id:'verified-user',email_confirmed_at:'2026-10-24'}}};
  },
 }})},
 '@supabase/supabase-js':{isAuthSessionMissingError:error=>error.name==='AuthSessionMissingError'},
 '@/lib/transactional-mail':{scheduleTransactionalMail:id=>mailUsers.push(id)},
 '@/lib/device-lock':{activateSingleDeviceSession:async()=>undefined},
 '@/lib/supabase/cookie-options':{AUTH_COOKIE_OPTIONS:{}},
 '@/lib/supabase/service-fetch':{serviceFetch:()=>{throw Error('Provider calls must be mocked')}},
 '@/lib/navigation':{safeReturnTo},
 '@/lib/request-body':bodyReader,
});
const origin='https://bankverto.invalid';
const get=path=>route.GET(new NextRequest(origin+path));
const post=(data,formOrigin=origin)=>route.POST(new NextRequest(origin+'/auth/confirm',{
 method:'POST',headers:{origin:formOrigin},body:new URLSearchParams(data),
}));
const location=response=>new URL(response.headers.get('location'));
(async()=>{
 const {default:nextConfig}=compile('next.config.ts');
 const headerRules=await nextConfig.headers();
 const referrerRules=headerRules.filter(rule=>rule.headers.some(header=>header.key==='Referrer-Policy'));
 assert(referrerRules.some(rule=>match(rule.source)('/login')));
 assert(referrerRules.every(rule=>!match(rule.source)('/auth/confirm')));
 for(const path of ['/auth/confirm','/auth/confirm?token_hash=x&type=invite','/auth/confirm?token_hash=%3Cscript%3E&type=signup']){
  const response=await get(path);
  assert.equal(location(response).pathname,'/login');
  assert.equal(calls.length,0);
 }
 for(const type of ['signup','email','recovery','email_change']){
  calls=[];
  const hash='a'.repeat(56);
  const link={token_hash:hash,type,next:'https://external.invalid/'};
  const landing=await get('/auth/confirm?'+new URLSearchParams(link));
  assert.equal(landing.status,200);
  assert.match(await landing.text(),/<form method="post" action="\/auth\/confirm">/);
  assert.equal(landing.headers.get('Cache-Control'),'private, no-store');
  assert.equal(landing.headers.get('Referrer-Policy'),'strict-origin');
  assert.equal(landing.headers.has('set-cookie'),false);
  assert.equal(calls.length,0);
  const response=await post(link);
  assert.equal(response.status,303);
  assert.equal(location(response).pathname,type==='recovery'?'/reset-password':'/dashboard');
  assert.deepEqual(calls,[{token_hash:hash,type}]);
  assert.match(response.headers.get('set-cookie'),/session=test/);
  assert.equal(location(response).search,'');
  assert.equal(response.headers.get('Referrer-Policy'),'no-referrer');
 }
 assert.deepEqual(mailUsers,Array(4).fill('verified-user'));
 const link={token_hash:'confirmation_fixture',type:'signup'};
 calls=[];
 assert.equal((await post(link,'https://external.invalid')).status,403);
 assert.equal(calls.length,0);
 currentUser={id:'other-user'};
 let response=await post(link);
 assert.equal(response.status,409);
 assert.equal(response.headers.has('set-cookie'),false);
 assert.equal(mailUsers.length,4);
 currentUser={id:'verified-user'};
 response=await post({...link,type:'recovery'});
 assert.equal(location(response).pathname,'/reset-password');
 assert.equal(response.headers.has('set-cookie'),true);
 sessionless=true;
 response=await post({...link,type:'email_change'});
 assert.equal(response.status,200);
 assert.equal(response.headers.has('set-cookie'),false);
 sessionless=false;
 currentUser=null;
 sessionError={name:'AuthSessionMissingError'};
 response=await post(link);
 assert.equal(response.status,303);
 sessionError={name:'AuthRetryableFetchError'};
 calls=[];
 response=await post(link);
 assert.equal(location(response).search,'?error=verification-unavailable');
 assert.equal(calls.length,0);
 sessionError=null;
 failure={message:'private provider text'};
 response=await post(link);
 assert.equal(location(response).search,'?error=expired-link');
 assert.equal(response.headers.has('set-cookie'),false);
 unavailable=true;failure=null;
 response=await post(link);
 assert.equal(location(response).search,'?error=verification-unavailable');
 assert.match(fs.readFileSync('app/components/AuthForm.tsx','utf8'),/<form method="post" onSubmit={submit}/);
 for(const name of ['confirmation','recovery','email-change','magic-link']){
  const html=fs.readFileSync('supabase/templates/'+name+'.html','utf8');
  assert(html.includes('Bankverto')&&html.includes('{{ .TokenHash }}')&&html.includes('{{ .SiteURL }}'));
  assert(!/<script|<link|https?:\/\//.test(html),'email contains no third-party tracking assets');
  assert.deepEqual([...html.matchAll(/<img[^>]+src="([^"]+)"/g)].map(match=>match[1]),['{{ .SiteURL }}/icon-192.png'],'only a shared first-party brand asset is allowed');
 }
 {
  const inviteHtml=fs.readFileSync('supabase/templates/invite.html','utf8');
  assert(inviteHtml.includes('Bankverto')&&inviteHtml.includes('{{ .ConfirmationURL }}')&&inviteHtml.includes('{{ .SiteURL }}'));
  assert(!inviteHtml.includes('type=invite'),'invite template must keep {{ .ConfirmationURL }} until /auth/confirm supports invite');
  assert(!/<script|<link|https?:\/\//.test(inviteHtml),'email contains no third-party tracking assets');
  assert.deepEqual([...inviteHtml.matchAll(/<img[^>]+src="([^"]+)"/g)].map(match=>match[1]),['{{ .SiteURL }}/icon-192.png'],'only a shared first-party brand asset is allowed');
 }
 {
  const reauthHtml=fs.readFileSync('supabase/templates/reauthentication.html','utf8');
  assert(reauthHtml.includes('Bankverto')&&reauthHtml.includes('{{ .Token }}')&&reauthHtml.includes('{{ .SiteURL }}'));
  assert(!/<script|<link|https?:\/\//.test(reauthHtml),'email contains no third-party tracking assets');
  assert.deepEqual([...reauthHtml.matchAll(/<img[^>]+src="([^"]+)"/g)].map(match=>match[1]),['{{ .SiteURL }}/icon-192.png'],'only a shared first-party brand asset is allowed');
 }
 let resendError=null,resendCalls=[];
 const resend=compile('app/api/auth/resend/route.ts',{
  'next/server':{NextResponse:{json:(body,init={})=>({body,status:init.status||200})}},
  '@/lib/disposable-email':compile('lib/disposable-email.ts'),
  '@/lib/request-body':bodyReader,
  '@/lib/request-validation':compile('lib/request-validation.ts'),
  '@/lib/supabase/server':{createClient:async()=>({auth:{resend:async value=>{resendCalls.push(value);return {error:resendError}}}})},
 });
 const postResend=email=>resend.POST(new Request('https://bankverto.vercel.app/api/auth/resend',{method:'POST',body:JSON.stringify({email})}));
 assert.equal((await postResend('invalid')).status,400);assert.equal(resendCalls.length,0);
 const success=await postResend('member@example.test');assert.equal(success.status,200);
 resendError={status:400,message:'Email does not exist'};assert.deepEqual((await postResend('other@example.test')).body,success.body);
 resendError={status:429};assert.equal((await postResend('member@example.test')).status,429);
 resendError={status:500,message:'private smtp secret'};assert.equal((await postResend('member@example.test')).status,503);
 console.log('PASS cross-device confirmation, safe destinations, cookie persistence, expired tokens, private resend responses and branded email templates');
})().catch(error=>{console.error(error);process.exitCode=1});
