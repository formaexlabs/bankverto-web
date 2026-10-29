const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');

class ResponseMock{
  constructor(_body=null,options={}){this.status=options.status||200;this.headers=new Headers(options.headers||{});this.cookies={set:()=>{}};}
  static next(options){const result=new ResponseMock();result.requestHeaders=options?.request?.headers;return result}
  static redirect(url){return new ResponseMock(null,{status:307,headers:{location:String(url)}})}
  static rewrite(url){return new ResponseMock(null,{status:200,headers:{'x-rewrite-url':String(url)}})}
}
const policyModule=new Module('policy',module);policyModule._compile(ts.transpileModule(fs.readFileSync('lib/security-policy.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,'policy');
const priorSupabase=process.env.NEXT_PUBLIC_SUPABASE_URL;process.env.NEXT_PUBLIC_SUPABASE_URL='https://synthetic.supabase.co';
const path='proxy.ts',mod=new Module(path,module);
mod.filename=path;mod.paths=module.paths;
const imports={
  'next/server':{NextResponse:ResponseMock},
  '@/lib/security-policy':policyModule.exports,
  '@supabase/ssr':{createServerClient:()=>({auth:{getUser:async()=>({data:{user:null}})}})},
  '@/lib/supabase/cookie-options':{AUTH_COOKIE_OPTIONS:{}},
  '@/lib/supabase/service-fetch':{serviceFetch:fetch},
  '@/lib/machine-routes':{isMachineRoute:()=>false},
  '@/lib/navigation':{
    isProtectedPage:pathname=>/^\/(admin|dashboard|ca|transactions|settings|statements)(\/|$)/.test(pathname),
    safeReturnTo:()=>'/workspaces'
  }
};
const original=mod.require.bind(mod);
mod.require=name=>imports[name]||original(name);
mod._compile(ts.transpileModule(fs.readFileSync(path,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,path);
function request(route){
 const url=new URL('https://bankverto.vercel.app'+route);
 return{
  nextUrl:{pathname:url.pathname,search:url.search,origin:url.origin,clone:()=>new URL(url)},
  url:String(url),method:'GET',headers:new Headers(),
  cookies:{getAll:()=>[],get:()=>undefined,set:()=>{}}
 };
}
(async()=>{
 for(const pathname of ['/admin','/admin/coverage','/admin/unknown']){
  const response=await mod.exports.proxy(request(pathname));
  assert.equal(response.status,404,'admin paths must be indistinguishable from missing pages');
  assert.equal(response.headers.get('location'),null,'admin path cannot leak in sign-in redirect');
  assert.match(response.headers.get('Cache-Control'),/no-store/);
  assert.equal(response.headers.get('X-Robots-Tag'),'noindex, nofollow');
 }
 for(const pathname of ['/dashboard','/transactions','/settings','/ca/clients']){
  const response=await mod.exports.proxy(request(pathname));
  assert.equal(response.status,307,'ordinary private pages continue to redirect to login');
  const location=new URL(response.headers.get('location'));
  assert.equal(location.pathname,'/login');
  assert.equal(location.searchParams.get('next'),pathname);
 }
 const publicRequest=request('/pricing');publicRequest.headers.set('x-nonce','attacker-supplied-nonce');
 const publicPage=await mod.exports.proxy(publicRequest);
 assert.equal(publicPage.status,200,'public pages stay accessible without login');
 const policy=publicPage.headers.get('Content-Security-Policy');assert(policy.includes('https://synthetic.storage.supabase.co'));assert(!policy.includes('attacker-supplied-nonce'));
 assert.equal(publicPage.requestHeaders.get('Content-Security-Policy'),policy);
 const second=await mod.exports.proxy(request('/pricing'));assert.notEqual(second.headers.get('Content-Security-Policy'),policy);
 if(priorSupabase===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=priorSupabase;
 console.log('PASS anonymous private-route redirects, owner-only /admin 404, noindex and no-store');
})().catch(error=>{console.error(error);process.exitCode=1});
