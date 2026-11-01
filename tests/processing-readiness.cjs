const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const mod=new Module('readiness',module);
mod._compile(ts.transpileModule(fs.readFileSync('lib/processing-readiness.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,'readiness');
(async()=>{
 const original=global.fetch;
 try{
  for(const [data,expected] of [
   [{service:'bankverto-processing',ai_enrichment:{provider:'cloudflare_workers_ai',configured:true}},true],
   [{service:'bankverto-processing',ai_enrichment:{provider:'cloudflare_workers_ai',configured:false}},false],
   [{service:'bankverto-processing',ai_enrichment:{provider:'nvidia_nim',configured:true}},false],
   [{service:'another-service',ai_enrichment:{provider:'cloudflare_workers_ai',configured:true}},false],
   [{},false],
  ]){
   global.fetch=async(url,options)=>{assert.equal(options.cache,'no-store');assert.ok(String(url).endsWith('/health'));return {ok:true,json:async()=>data}};
   assert.equal((await mod.exports.processingReadiness()).ready,expected);
  }
  global.fetch=async()=>{throw Error('offline')};assert.equal((await mod.exports.processingReadiness()).ready,false);
  global.fetch=async()=>({ok:false});assert.equal((await mod.exports.processingReadiness()).ready,false);
  for(const version of [undefined,0,1,2,'1']){
   global.fetch=async()=>({ok:true,json:async()=>({service:'bankverto-processing',ai_enrichment:{provider:'cloudflare_workers_ai',configured:true},statement_interpretation:{version}})});
   assert.equal((await mod.exports.processingReadiness()).statementInterpretationVersion,version===1?1:0);
  }
  console.log('PASS Cloudflare-only configuration readiness, nonfinancial health requests and safe outage behavior');
 }finally{global.fetch=original}
})().catch(e=>{console.error(e);process.exitCode=1});
