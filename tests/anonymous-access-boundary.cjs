const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');

class ResponseMock{
  constructor(_body=null,options={}){this.status=options.status||200;this.headers=new Headers(options.headers||{});this.cookies={set:()=>{}};}
  static next(options){const result=new ResponseMock();result.requestHeaders=options?.request?.headers;return result}
  static redirect(url,status=307){return new ResponseMock(null,{status,headers:{location:String(url)}})}
  static rewrite(url){return new ResponseMock(null,{status:200,headers:{'x-rewrite-url':String(url)}})}
}
const policyModule=new Module('policy',module);policyModule._compile(ts.transpileModule(fs.readFileSync('lib/security-policy.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,'policy');
const previewEnvKeys=['VERCEL_ENV','BANKVERTO_DESIGN_PREVIEW','NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','SUPABASE_SERVICE_ROLE_KEY'];
const priorEnv=Object.fromEntries(previewEnvKeys.map(key=>[key,process.env[key]]));
delete process.env.BANKVERTO_DESIGN_PREVIEW;
process.env.NEXT_PUBLIC_SUPABASE_URL='https://synthetic.supabase.co';
const path='proxy.ts',mod=new Module(path,module);
mod.filename=path;mod.paths=module.paths;
let sessionLookups=0;
const converterModule=new Module('converter-catalog',module);converterModule._compile(ts.transpileModule(fs.readFileSync('lib/bank-converter-guides.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,'converter-catalog');
const importGuidesModule=new Module('guide-catalog',module);importGuidesModule._compile(ts.transpileModule(fs.readFileSync('lib/statement-import-guides.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,'guide-catalog');
const imports={
  './lib/anonymous-preview':{anonymousPreviewConfig:()=>null},
  './lib/statement-import-guides':importGuidesModule.exports,
  './lib/bank-converter-guides':converterModule.exports,
  'next/server':{NextResponse:ResponseMock},
  '@/lib/security-policy':policyModule.exports,
  '@supabase/ssr':{createServerClient:()=>({auth:{getUser:async()=>{sessionLookups++;return {data:{user:null}}}}})},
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
function request(route,host='bankverto.com'){
 const url=new URL('https://'+host+route);
 return{
  nextUrl:{pathname:url.pathname,search:url.search,hostname:url.hostname,origin:url.origin,clone:()=>new URL(url)},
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
 // All allowlisted public pages must return without a network-backed Supabase
 // session lookup. Private routes, API requests and login still retain that check.
 const beforePublic=sessionLookups;
 for(const route of ['/try-converter','/try-converter/upload','/api/anonymous-preview/verify','/try-converter/upload/convert']){const response=await mod.exports.proxy(request(route));assert.equal(response.status,404);assert.equal(response.headers.get('X-Robots-Tag'),'noindex, nofollow')}
 assert.equal(sessionLookups,beforePublic,'disabled trial routes must not consult auth');
 for(const publicPath of [
  '/','/features','/personal-finance','/features/password-protected-bank-statement-converter','/features/credit-card-statement-converter',
  '/accountant-workspace','/pricing','/terms','/privacy','/refunds',
  '/cookies','/contact','/subprocessors','/converters',...converterModule.exports.bankConverterGuides.map(g=>'/converters/'+g.slug),...importGuidesModule.exports.statementImportGuides.map(g=>'/guides/'+g.slug),
 ]){
  const fastPage=await mod.exports.proxy(request(publicPath));
  assert.equal(fastPage.status,200,'public page stays accessible: '+publicPath);
  assert.match(fastPage.headers.get('Cache-Control'),/no-store/,'nonce HTML remains private');
  assert(fastPage.headers.get('Content-Security-Policy')?.includes("'strict-dynamic'"),'nonce CSP still applies');
 }
 const headRequest=request('/features');headRequest.method='HEAD';
 assert.equal((await mod.exports.proxy(headRequest)).status,200);
 assert.equal(sessionLookups,beforePublic,'public GET and HEAD requests must bypass Supabase auth network calls');
 const login=await mod.exports.proxy(request('/login'));
 assert.equal(login.status,200);
 assert.equal(sessionLookups,beforePublic+1,'login keeps session lookup for signed-in redirects');
 const api=await mod.exports.proxy(request('/api/check'));
 assert.equal(api.status,200);
 assert.equal(sessionLookups,beforePublic+2,'ordinary APIs keep the existing user and quota gate');
 const publicRequest=request('/pricing');publicRequest.headers.set('x-nonce','attacker-supplied-nonce');
 const publicPage=await mod.exports.proxy(publicRequest);
 assert.equal(publicPage.status,200,'public pages stay accessible without login');
 const policy=publicPage.headers.get('Content-Security-Policy');assert(policy.includes('https://synthetic.storage.supabase.co'));assert(!policy.includes('attacker-supplied-nonce'));
 assert.equal(publicPage.requestHeaders.get('Content-Security-Policy'),policy);
 const second=await mod.exports.proxy(request('/pricing'));assert.notEqual(second.headers.get('Content-Security-Policy'),policy);
 const redirected=await mod.exports.proxy(request('/pricing?currency=INR','bankverto.vercel.app'));
 assert.equal(redirected.status,308);
 assert.equal(redirected.headers.get('location'),'https://bankverto.com/pricing?currency=INR');
 for(const path of ['/api/check','/auth/callback']){
  assert.equal((await mod.exports.proxy(request(path,'bankverto.vercel.app'))).headers.get('location'),null);
 }
 // Credential-free design previews permit only explicit public reads; no auth or machine path runs.
 process.env.VERCEL_ENV='preview';process.env.BANKVERTO_DESIGN_PREVIEW='1';
 for(const key of previewEnvKeys.slice(2))delete process.env[key];
 const beforePreview=sessionLookups;
 for(const path of ['/','/features','/personal-finance','/accountant-workspace','/pricing','/robots.txt','/sitemap.xml']){
  const result=await mod.exports.proxy(request(path));
  assert.equal(result.status,200,path+' renders read-only in design preview');
  assert.equal(result.headers.get('X-Robots-Tag'),'noindex, nofollow');
  assert.match(result.headers.get('Content-Security-Policy'),/connect-src 'self';/);
 }
 for(const path of ['/login','/signup','/dashboard','/ca','/upload','/api/upload','/api/queues/process','/api/cron/exports','/auth/callback','/unknown']){
  assert.equal((await mod.exports.proxy(request(path))).status,503,path+' cannot execute in design preview');
 }
 assert.equal((await mod.exports.proxy(request('/admin'))).status,404);
 const mutation=request('/features');mutation.method='POST';
 assert.equal((await mod.exports.proxy(mutation)).status,503);
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://synthetic.supabase.co';
 assert.equal((await mod.exports.proxy(request('/'))).status,503,'credentialed design preview fails closed');
 assert.equal(sessionLookups,beforePreview,'design mode cannot access auth');
 process.env.VERCEL_ENV='production';
 assert.equal((await mod.exports.proxy(request('/dashboard'))).status,307,'production ignores preview flag and enforces normal auth');
 for(const [key,value] of Object.entries(priorEnv)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
 console.log('PASS anonymous private-route redirects, owner-only /admin 404, noindex and no-store');
})().catch(error=>{console.error(error);process.exitCode=1});
