const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const {NextResponse} = require('next/server');
const route = new Module('readiness-route',module);
const requireRoute = route.require.bind(route);
let authResult = {data:{user:null},error:null};
let probeCalls = 0;
const routeImports = {
  'next/server': {NextResponse},
  '@/lib/supabase/server': {createClient: async()=>({auth:{getUser:async()=>authResult}})},
  '@/lib/processing-readiness': {processingReadiness:async()=>{
    probeCalls++;
    return {ready:true};
  }},
};
route.require = name => routeImports[name] ?? requireRoute(name);
route._compile(ts.transpileModule(fs.readFileSync('app/api/processing-readiness/route.ts','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,'readiness-route');
const mod = new Module('readiness',module);
const originalRequire = mod.require.bind(mod);
const configuration = {base:'https://test-worker.modal.run',headers:{'Modal-Key':'fixture'}};
let bridge = configuration;
mod.require = name => name === './billing-readiness.ts'
  ? {serviceBridgeConfiguration: () => bridge} : name==='./processing-workers-ai.mjs'
  ? {createStatementWorkersAi:()=>{if(!visionConfigured)throw Error('missing');}} : originalRequire(name);
let visionConfigured=true;
mod._compile(ts.transpileModule(fs.readFileSync('lib/processing-readiness.ts','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,'readiness');

(async()=>{
  const anonymous = await route.exports.GET();
  assert.equal(anonymous.status,401);
  assert.equal(anonymous.headers.get('cache-control'),'private, no-store');
  authResult = {data:{user:{id:'fixture'}},error:new Error('unverified session')};
  assert.equal((await route.exports.GET()).status,401);
  assert.equal(probeCalls,0);
  authResult = {data:{user:{id:'fixture'}},error:null};
  const authenticated = await route.exports.GET();
  assert.equal(authenticated.status,200);
  assert.deepEqual(await authenticated.json(),{ready:true});
  assert.equal(probeCalls,1);
  const originalFetch=global.fetch;
  const configKeys=['BANKVERTO_CLOUDFLARE_PDF_PROCESSING','BANKVERTO_PROCESSING_INPUT_KEY','NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'];
  const prior=Object.fromEntries(configKeys.map(key=>[key,process.env[key]]));
  try {
    process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING='false';
    for (const [data,expected] of [
      [{processor:'modal',version:1},true],
      [{processor:'modal',version:2},false],
      [{processor:'another-service',version:1},false],
      [{},false],
    ]) {
      global.fetch=async(url,options)=>{
        assert.equal(url,configuration.base+'/v1/internal/processing-readiness');
        assert.equal(options.headers,configuration.headers);
        assert.equal(options.cache,'no-store');
        assert.equal(options.redirect,'error');
        return Response.json(data);
      };
      assert.equal((await mod.exports.processingReadiness()).ready,expected);
    }
    global.fetch=async()=>{throw Error('offline')};
    assert.equal((await mod.exports.processingReadiness()).ready,false);
    bridge=null;
    assert.equal((await mod.exports.processingReadiness()).reason,'processing_setup_pending');
    Object.assign(process.env,{BANKVERTO_CLOUDFLARE_PDF_PROCESSING:'true',BANKVERTO_PROCESSING_INPUT_KEY:'a'.repeat(64),
      NEXT_PUBLIC_SUPABASE_URL:'https://db.example',SUPABASE_SERVICE_ROLE_KEY:'fixture'});
    assert.equal((await mod.exports.processingReadiness('image/png')).ready,true);
    assert.equal((await mod.exports.processingReadiness('text/csv')).ready,false);
    assert.equal((await mod.exports.processingReadiness()).ready,true);
    visionConfigured=false;
    assert.equal((await mod.exports.processingReadiness('application/pdf')).ready,false);
    console.log('PASS authenticated readiness, independent visual and native readiness, and safe outage handling');
  } finally {
    global.fetch=originalFetch;
    for(const [key,value] of Object.entries(prior)){
      if(value===undefined)delete process.env[key];
      else process.env[key]=value;
    }
  }
})().catch(error=>{console.error(error);process.exitCode=1});
