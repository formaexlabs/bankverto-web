const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const {NextResponse} = require('next/server');
const route = new Module('readiness-route',module);
const requireRoute = route.require.bind(route);
let authResult = {data:{user:null},error:null};
let probeCalls = 0;
const legal=new Module('legal-policy',module);
legal._compile(ts.transpileModule(fs.readFileSync('lib/legal-policy.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,'legal-policy');
const routeImports = {
  '@/lib/legal-policy':legal.exports,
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
const formats = new Module('statement-processing-formats',module);
formats._compile(ts.transpileModule(fs.readFileSync('lib/statement-processing-formats.ts','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,'statement-processing-formats');
mod.require = name => name === './statement-processing-formats.ts' ? formats.exports
  : name==='./processing/workers-ai.mjs'
    ? {createStatementVision:()=>{if(!visionConfigured)throw Error('missing');}} : originalRequire(name);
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
  const config={enabled:process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT,version:process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION};
  assert.deepEqual(await authenticated.json(),{ready:true,semanticEnrichmentAvailable:legal.exports.unifiedSemanticScopeConfigured(config.enabled,config.version)});
  try {
    process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT='1';
    process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION=legal.exports.PROCESSING_NOTICE_VERSION;
    assert.equal((await (await route.exports.GET()).json()).semanticEnrichmentAvailable,false);
    process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION=legal.exports.UNIFIED_SEMANTIC_NOTICE_VERSION;
    assert.equal((await (await route.exports.GET()).json()).semanticEnrichmentAvailable,true);
    process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT='0';
    assert.equal((await (await route.exports.GET()).json()).semanticEnrichmentAvailable,false);
  } finally {
    for(const [key,value] of [['BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT',config.enabled],['BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION',config.version]])if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
  assert.equal(probeCalls,4);
  const originalFetch=global.fetch;
  const configKeys=['BANKVERTO_PROCESSING_INPUT_KEY','NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'];
  const prior=Object.fromEntries(configKeys.map(key=>[key,process.env[key]]));
  try {
    for(const key of configKeys)delete process.env[key];
    assert.equal((await mod.exports.processingReadiness()).ready,false);
    Object.assign(process.env,{BANKVERTO_PROCESSING_INPUT_KEY:'a'.repeat(64),
      NEXT_PUBLIC_SUPABASE_URL:'https://db.example',SUPABASE_SERVICE_ROLE_KEY:'fixture'});
    assert.equal((await mod.exports.processingReadiness('image/png')).ready,true);
    assert.equal((await mod.exports.processingReadiness('text/csv')).ready,true);
    assert.equal((await mod.exports.processingReadiness('application/octet-stream')).ready,false);
    assert.equal((await mod.exports.processingReadiness()).ready,true);
    visionConfigured=false;
    assert.equal((await mod.exports.processingReadiness('application/pdf')).ready,false);
    assert.equal((await mod.exports.processingReadiness('text/csv')).ready,false);
    assert.equal((await mod.exports.processingReadiness('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')).ready,false);
    assert.equal((await mod.exports.processingReadiness('application/x-ofx')).ready,true);
    console.log('PASS authenticated readiness, independent visual and native readiness, and safe outage handling');
  } finally {
    global.fetch=originalFetch;
    for(const [key,value] of Object.entries(prior)){
      if(value===undefined)delete process.env[key];
      else process.env[key]=value;
    }
  }
})().catch(error=>{console.error(error);process.exitCode=1});
