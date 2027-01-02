const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');

class ResponseMock{
  constructor(_body=null,options={}){this.status=options.status||200;this.headers=new Headers(options.headers||{});this.cookies={set:()=>{}};}
  static next(options){const result=new ResponseMock();result.requestHeaders=options?.request?.headers;return result}
  static redirect(url,status=307){return new ResponseMock(null,{status,headers:{location:String(url)}})}
  static rewrite(url){return new ResponseMock(null,{status:200,headers:{'x-rewrite-url':String(url)}})}
  static json(_body,options={}){return new ResponseMock(null,{status:options.status||200,headers:options.headers||{}})}
}
const policyModule=new Module('policy',module);policyModule._compile(ts.transpileModule(fs.readFileSync('lib/security-policy.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,'policy');
const priorUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;
const priorKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
process.env.NEXT_PUBLIC_SUPABASE_URL='https://synthetic.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='synthetic-publishable-key';
const path='proxy.ts',mod=new Module(path,module);
mod.filename=path;mod.paths=module.paths;
let sessionLookups=0;
const imports={
  'next/server':{NextResponse:ResponseMock},
  '@/lib/security-policy':policyModule.exports,
  '@supabase/ssr':{createServerClient:()=>({auth:{getUser:async()=>{sessionLookups++;return {data:{user:null}}}}})},
  '@/lib/supabase/cookie-options':{AUTH_COOKIE_OPTIONS:{}},
  '@/lib/supabase/service-fetch':{serviceFetch:fetch},
  '@/lib/machine-routes':{isMachineRoute:()=>false},
  '@/lib/device-lock':{DEVICE_LOCK_COOKIE:'bankverto_device_token',clearSingleDeviceCookie:()=>{},getActiveDeviceToken:async()=>null},
  '@/lib/navigation':{
    isProtectedPage:pathname=>/^\/(admin|dashboard|ca\/.+|transactions|settings|statements)(\/|$)/.test(pathname),
    safeReturnTo:()=>'/workspaces'
  }
};
const original=mod.require.bind(mod);
mod.require=name=>imports[name]||original(name);
mod._compile(ts.transpileModule(fs.readFileSync(path,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,path);
function request(route,host='bankverto.com'){
 const url=new URL('https://'+host+route);
 return{
  nextUrl:{pathname:url.pathname,search:url.search,hostname:url.hostname,origin:url.origin,clone:()=>new URL(url)},
  url:String(url),method:'GET',headers:new Headers(),
  cookies:{getAll:()=>[],get:()=>undefined,set:()=>{}}
 };
}
(async()=>{
 try{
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
   const policy=response.headers.get('Content-Security-Policy')||'';
   assert(policy.includes("'strict-dynamic'")&&policy.includes('nonce-'),'protected route keeps per-request nonce CSP');
   assert.match(response.headers.get('Cache-Control'),/no-store/);
  }
  // All 7 allowlisted public pages bypass auth lookup and emit cacheable non-nonce CSP.
  const beforePublic=sessionLookups;
  for(const publicPath of ['/','/personal','/ca','/pricing','/privacy','/terms','/security']){
   const fastPage=await mod.exports.proxy(request(publicPath));
   assert.equal(fastPage.status,200,'public page stays accessible: '+publicPath);
   const expectedCache=publicPath==='/pricing'?'public, s-maxage=300, stale-while-revalidate=3600':'public, s-maxage=3600, stale-while-revalidate=86400';
   assert.equal(fastPage.headers.get('Cache-Control'),expectedCache,'public cache TTL matches route: '+publicPath);
   const csp=fastPage.headers.get('Content-Security-Policy')||'';
   assert(!csp.includes('nonce-'),'public route uses non-nonce CSP: '+publicPath);
   assert(!csp.includes("'strict-dynamic'"),'public route must not emit strict-dynamic without nonce: '+publicPath);
   assert(csp.includes("script-src 'self' 'unsafe-inline'"),'public route allows static Next.js scripts: '+publicPath);
  }
  const headRequest=request('/pricing');headRequest.method='HEAD';
  assert.equal((await mod.exports.proxy(headRequest)).status,200);
  assert.equal(sessionLookups,beforePublic,'public GET and HEAD requests must bypass Supabase auth network calls');

  // Protected/auth routes keep session lookup and fresh per-request nonces.
  const loginReq1=request('/login');loginReq1.headers.set('x-nonce','attacker-supplied-nonce');
  const loginRes1=await mod.exports.proxy(loginReq1);
  assert.equal(loginRes1.status,200);
  assert.equal(sessionLookups,beforePublic+1,'login keeps session lookup for signed-in redirects');
  const loginCsp1=loginRes1.headers.get('Content-Security-Policy')||'';
  assert(!loginCsp1.includes('attacker-supplied-nonce'));
  assert(loginCsp1.includes("'strict-dynamic'")&&loginCsp1.includes('nonce-'));
  const loginRes2=await mod.exports.proxy(request('/login'));
  assert.notEqual(loginRes2.headers.get('Content-Security-Policy'),loginCsp1,'protected routes must rotate nonce per request');

  const api=await mod.exports.proxy(request('/api/check'));
  assert.equal(api.status,200);
  assert.equal(sessionLookups,beforePublic+3,'ordinary APIs keep the existing user and quota gate');

  // Attacker-supplied x-nonce is ignored on /pricing and public CSP remains deterministic.
  const publicRequest=request('/pricing');publicRequest.headers.set('x-nonce','attacker-supplied-nonce');
  const publicPage=await mod.exports.proxy(publicRequest);
  assert.equal(publicPage.status,200,'public pages stay accessible without login');
  const policy=publicPage.headers.get('Content-Security-Policy')||'';
  assert(policy.includes('https://synthetic.storage.supabase.co'));
  assert(!policy.includes('attacker-supplied-nonce'));
  assert(!policy.includes('nonce-'));
  assert.equal(publicPage.requestHeaders.get('Content-Security-Policy'),policy);
  const second=await mod.exports.proxy(request('/pricing'));
  assert.equal(second.headers.get('Content-Security-Policy'),policy,'public non-nonce CSP is identical across requests');

  const redirected=await mod.exports.proxy(request('/pricing?currency=INR','bankverto.vercel.app'));
  assert.equal(redirected.status,308);
  assert.equal(redirected.headers.get('location'),'https://bankverto.com/pricing?currency=INR');
  for(const p of ['/api/check','/auth/callback']){
   assert.equal((await mod.exports.proxy(request(p,'bankverto.vercel.app'))).headers.get('location'),null);
  }
  console.log('PASS anonymous access boundary, non-nonce public CSP, /pricing TTL, and per-request nonce CSP on protected/auth routes');
 }finally{
  if(priorUrl===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=priorUrl;
  if(priorKey===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=priorKey;
 }
})().catch(error=>{console.error(error);process.exitCode=1});
