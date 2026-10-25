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
let calls=[],failure=null,unavailable=false,mailUsers=[];
const route=compile('app/auth/confirm/route.ts',{
 'next/server':{NextResponse:{redirect:url=>({url:new URL(url),headers:new Headers(),cookies:{set:(...value)=>calls.push({cookie:value})}})}},
 '@supabase/ssr':{createServerClient:(_url,_key,options)=>({auth:{verifyOtp:async value=>{calls.push(value);if(unavailable)throw Error('private provider text');if(!failure)options.cookies.setAll([{name:'session',value:'test',options:{httpOnly:true}}]);return {error:failure,data:failure?null:{user:{id:'verified-user',email_confirmed_at:'2026-10-24'}}}}}})},
 '@/lib/transactional-mail':{scheduleTransactionalMail:id=>mailUsers.push(id)},
 '@/lib/supabase/cookie-options':{AUTH_COOKIE_OPTIONS:{}},'@/lib/navigation':{safeReturnTo},
});
const request=path=>({url:'https://bankverto.vercel.app'+path,cookies:{getAll:()=>[]}});
(async()=>{
 for(const path of ['/auth/confirm','/auth/confirm?token_hash=x&type=invite','/auth/confirm?token_hash=%3Cscript%3E&type=signup']){
  calls=[];const r=await route.GET(request(path));assert.equal(r.url.pathname,'/login');assert.equal(calls.length,0);
 }
 for(const type of ['signup','email','recovery','email_change']){
  calls=[];const hash='a'.repeat(56);
  const r=await route.GET(request('/auth/confirm?token_hash='+hash+'&type='+type+'&next=https://evil.test/'));
  assert.equal(r.url.pathname,type==='recovery'?'/reset-password':'/workspaces');
  assert.deepEqual(calls[0],{token_hash:hash,type});assert(calls.some(x=>x.cookie));
  assert.equal(r.url.search,'');assert.equal(r.headers.get('Cache-Control'),'private, no-store');
  assert.equal(r.headers.get('Referrer-Policy'),'no-referrer');
 }
 assert.deepEqual(mailUsers,Array(4).fill('verified-user'));
 failure={message:'private provider text'};calls=[];
 let r=await route.GET(request('/auth/confirm?token_hash=used&type=signup'));
 assert.equal(r.url.search,'?error=expired-link');assert(!calls.some(x=>x.cookie));
 unavailable=true;failure=null;
 r=await route.GET(request('/auth/confirm?token_hash=x&type=signup'));
 assert.equal(r.url.search,'?error=verification-unavailable');
 for(const name of ['confirmation','recovery','email-change','magic-link']){
  const html=fs.readFileSync('supabase/templates/'+name+'.html','utf8');
  assert(html.includes('Bankverto')&&html.includes('{{ .TokenHash }}')&&html.includes('{{ .SiteURL }}'));
  assert(!/<script|<link|https?:\/\//.test(html),'email contains no third-party tracking assets');
  assert.deepEqual([...html.matchAll(/<img[^>]+src="([^"]+)"/g)].map(match=>match[1]),['{{ .SiteURL }}/icon-192.png'],'only a shared first-party brand asset is allowed');
 }
 let resendError=null,resendCalls=[];
 const resend=compile('app/api/auth/resend/route.ts',{
  'next/server':{NextResponse:{json:(body,init={})=>({body,status:init.status||200})}},
  '@/lib/supabase/server':{createClient:async()=>({auth:{resend:async value=>{resendCalls.push(value);return {error:resendError}}}})},
 });
 const post=email=>resend.POST(new Request('https://bankverto.vercel.app/api/auth/resend',{method:'POST',body:JSON.stringify({email})}));
 assert.equal((await post('invalid')).status,400);assert.equal(resendCalls.length,0);
 const success=await post('member@example.test');assert.equal(success.status,200);
 resendError={status:400,message:'Email does not exist'};assert.deepEqual((await post('other@example.test')).body,success.body);
 resendError={status:429};assert.equal((await post('member@example.test')).status,429);
 resendError={status:500,message:'private smtp secret'};assert.equal((await post('member@example.test')).status,503);
 console.log('PASS cross-device confirmation, safe destinations, cookie persistence, expired tokens, private resend responses and branded email templates');
})().catch(error=>{console.error(error);process.exitCode=1});
