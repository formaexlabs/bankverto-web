const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const path=require('node:path');
const Module=require('node:module');
function load(file,mocks){
 const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 new Function('require','module','exports',out)(name=>name in mocks?mocks[name]:require(name),mod,mod.exports);
 return mod.exports;
}
(async()=>{
 const neuron=await import('../lib/processing/neuron-budget.mjs');
 let usage={vision:0,semantic:0},recorded=[],sink=null,rpcFail=false;
 const admin={rpc:async(name,args)=>{
  if(rpcFail)return {data:null,error:{message:'missing'}};
  if(name==='get_provider_neurons')return {data:usage[args.p_slot],error:null};
  recorded.push(args);return {data:null,error:null};
 }};
 const mod=load('lib/processing/ai-accounts.ts',{
  'server-only':{},
  '../supabase/service-admin':{createServiceAdmin:()=>admin},
  './config':{PROCESSING_CONFIG:{dailyNeuronLimitPerAccount:10000,failoverNeuronThreshold:9500}},
  './neuron-budget.mjs':neuron,
  './workers-ai.mjs':{setProviderUsageSink:fn=>{sink=fn}},
 });
 const V='a'.repeat(32),D='b'.repeat(32);
 const env={BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID:V,BANKVERTO_VISION_CLOUDFLARE_API_TOKEN:'vt',BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID:D,BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN:'dt'};
 // Own account while under the threshold.
 let r=await mod.accountEnv('vision',env);
 assert.equal(r.slot,'vision');assert.equal(r.env.BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID,V);
 r=await mod.accountEnv('semantic',env);assert.equal(r.slot,'semantic');assert.equal(r.env.BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN,'dt');
 // Failover both ways at 9,500.
 usage={vision:9500,semantic:100};
 r=await mod.accountEnv('vision',env);assert.deepEqual([r.slot,r.failedOver],['semantic',true]);
 assert.equal(r.env.BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID,D,'extraction runs on the spare account');
 usage={vision:100,semantic:9700};
 r=await mod.accountEnv('semantic',env);assert.deepEqual([r.slot,r.failedOver],['vision',true]);
 // Both exhausted: clean pause until the UTC reset.
 usage={vision:9600,semantic:9600};
 await assert.rejects(()=>mod.accountEnv('vision',env),e=>e.message==='daily_ai_quota_paused'&&e instanceof mod.DailyAiQuotaPaused&&e.retryAfterSeconds>=1&&e.retryAfterSeconds<=86400);
 // Only one account configured: no failover target, so the pause is immediate.
 usage={vision:9600,semantic:0};
 const solo={BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID:V,BANKVERTO_VISION_CLOUDFLARE_API_TOKEN:'vt'};
 await assert.rejects(()=>mod.accountEnv('vision',solo),/daily_ai_quota_paused/);
 // Metering is advisory: an unreadable meter never blocks paid work.
 rpcFail=true;usage={vision:9999,semantic:9999};
 r=await mod.accountEnv('vision',env);assert.equal(r.slot,'vision');rpcFail=false;
 // Semantic enrichment never throws on a full quota.
 usage={vision:9600,semantic:9600};
 assert.equal(await mod.semanticEnv(env),env);
 // The meter bills the account that actually served the call, lower-case ids included.
 recorded=[];
 mod.installNeuronMeter(env);
 await sink({account:D,model:'m',usage:{inputTokens:1000,outputTokens:100}});
 assert.deepEqual(recorded[0],{p_slot:'semantic',p_neurons:neuron.estimateNeurons({inputTokens:1000,outputTokens:100})});
 await sink({account:V,model:'m',usage:null});assert.deepEqual(recorded[1],{p_slot:'vision',p_neurons:1});
 await sink({account:'c'.repeat(32),model:'m',usage:{inputTokens:5,outputTokens:5}});assert.equal(recorded.length,2,'unknown accounts are not metered');
 // Static wiring contracts.
 const job=fs.readFileSync('lib/processing/statement-job.ts','utf8');
 assert(job.includes("createStatementVision((await accountEnv('vision')).env)"),'extraction uses the vision account selector');
 assert(!/createStatementWorkersAi\(\)/.test(job),'no unmetered description client in the job');
 assert(job.includes("'daily_ai_quota_paused'")&&job.includes('ai_rate_limit_unavailable'),'pause defers with a migration-safe fallback');
 const migration=fs.readFileSync('database/supabase/migrations/20261202120000_daily_ai_quota_pause.sql','utf8');
 assert(migration.includes("'daily_ai_quota_paused'")&&migration.includes('05:30 AM IST'));
 console.log('PASS dual-account selection, symmetric failover, UTC pause, metering and migration-safe deferral');
})().catch(e=>{console.error(e);process.exit(1)});
