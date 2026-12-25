const assert=require('node:assert/strict');
const fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
const file='lib/processing-priority.ts',m=new Module(file,module);
m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,file);
const {processingTopic,resolveProcessingPriorityClass,classUsesPriorityLane,normalizePriorityClass,PROCESSING_PRIORITY_CLASSES}=m.exports;
(async()=>{
 let requests=[];
 const db={rpc:async(name,params)=>{requests.push({name,params});return {data:true,error:null}}};
 assert.equal(await processingTopic(db,'owner','workspace'),'bankverto-ocr-standalone-priority');
 assert.deepEqual(requests,[{name:'has_plan_feature',params:{
  p_user_id:'owner',p_workspace_id:'workspace',p_feature_key:'priority_processing',
 }}]);
 assert.equal(await processingTopic({rpc:async()=>({data:false,error:null})},'owner','workspace'),'bankverto-ocr-standalone');
 assert.equal(await processingTopic({rpc:async()=>({data:true,error:{message:'unavailable'}})},'owner','workspace'),'bankverto-ocr-standalone');
 assert.equal(await processingTopic({rpc:async()=>{throw Error('offline')}},'owner','workspace'),'bankverto-ocr-standalone');
 let calls=0;
 assert.equal(await processingTopic({rpc:async()=>{calls++;return {data:true,error:null}}},'','workspace'),'bankverto-ocr-standalone');
 assert.equal(calls,0);
 const config=JSON.parse(fs.readFileSync('vercel.json','utf8')).functions;
 const standard=config['app/api/queues/process/route.ts'];
 const premium=config['app/api/queues/process-priority/route.ts'];
 assert.equal(standard.experimentalTriggers[0].topic,'bankverto-ocr-standalone');
 assert.equal(premium.experimentalTriggers[0].topic,'bankverto-ocr-standalone-priority');
 assert.equal(premium.maxDuration,300);
 const route=fs.readFileSync('app/api/process/route.ts','utf8');
 assert(route.includes('await processingTopic(supabase,user.id,job.workspace_id,nativeSource||genericTable,job.id)'));
 assert(route.includes('await send(topic,'));
 assert(!route.includes('body?.priority'),'user cannot request priority');
 const consumer=fs.readFileSync('app/api/queues/process-priority/route.ts','utf8');
 assert(consumer.includes("runCloudflarePdfJob")&&consumer.includes("undefined,true"),'shared worker implementation with priority relay');
 assert.equal(await processingTopic(db,"owner","workspace",true),"bankverto-native-statements-priority");
 assert.equal(await processingTopic({rpc:async()=>({data:false})},"owner","workspace",true),"bankverto-native-statements");

 // Tiered classes: the database resolves the class from the caller's plan; every tier maps as specified.
 assert.deepEqual({...PROCESSING_PRIORITY_CLASSES},{standard:0,plus_or_practice:10,pro_or_firm:20,admin_or_reserved:30});
 const tiers={personal_free:0,personal_plus:10,personal_pro:20,ca_free:0,ca_solo:0,ca_practice:10,ca_firm:20,platform_admin:30};
 for(const [plan,cls] of Object.entries(tiers)){
  const seen=[];
  const tierDb={rpc:async(name,params)=>{seen.push({name,params});return name==='set_processing_job_priority_class'?{data:cls,error:null}:{data:false,error:null}}};
  assert.equal(await resolveProcessingPriorityClass(tierDb,'owner','workspace','job-1'),cls,plan+' class');
  assert.deepEqual(seen,[{name:'set_processing_job_priority_class',params:{p_job_id:'job-1'}}],plan+' sends only the job id');
  assert.equal(await processingTopic(tierDb,'owner','workspace',false,'job-1'),cls>=10?'bankverto-ocr-standalone-priority':'bankverto-ocr-standalone',plan+' lane');
  assert.equal(await processingTopic(tierDb,'owner','workspace',true,'job-1'),cls>=10?'bankverto-native-statements-priority':'bankverto-native-statements',plan+' native lane');
 }
 // Anti-spoofing: a class returned outside the four known values, or a failed RPC, never raises priority.
 for(const bogus of [5,15,99,-1,'30',null,undefined,NaN]){
  const spoof={rpc:async(name)=>name==='set_processing_job_priority_class'?{data:bogus,error:null}:{data:false,error:null}};
  assert.equal(await resolveProcessingPriorityClass(spoof,'owner','workspace','job-1'),0,'unknown class '+String(bogus)+' is standard');
 }
 assert.equal(normalizePriorityClass(30),30);assert.equal(normalizePriorityClass('30'),0);assert.equal(normalizePriorityClass(25),0);
 assert.equal(classUsesPriorityLane(0),false);assert.equal(classUsesPriorityLane(10),true);assert.equal(classUsesPriorityLane(30),true);assert.equal(classUsesPriorityLane(7),false);
 const failing={rpc:async()=>({data:30,error:{message:'denied'}})};
 assert.equal(await resolveProcessingPriorityClass(failing,'owner','workspace','job-1'),0,'an erroring RPC never trusts its data');
 // Rolling deploy: when the class RPC is not installed yet, the legacy entitlement decides the lane.
 const legacy={rpc:async(name)=>name==='set_processing_job_priority_class'?{data:null,error:{code:'PGRST202'}}:{data:true,error:null}};
 assert.equal(await resolveProcessingPriorityClass(legacy,'owner','workspace','job-1'),10);
 assert.equal(await resolveProcessingPriorityClass({rpc:async()=>{throw Error('offline')}},'owner','workspace','job-1'),0);
 // Neither routes nor workers accept a client-supplied class.
 for(const f of ['app/api/process/route.ts','app/api/queues/process/route.ts','app/api/queues/process-priority/route.ts']){
  const text=fs.readFileSync(f,'utf8');
  assert(!/body\??\.(priority|priority_class|priorityClass|p_priority)/.test(text),f+' reads no class from the request');
 }
 const worker=fs.readFileSync('lib/processing/statement-job.ts','utf8');
 assert(worker.includes('p_fallback_class')&&worker.includes('p_workspace_cap')&&worker.includes('p_max_active'),'worker uses the weighted scheduler gate');
 assert(worker.includes("'PGRST202', '42883'"),'worker falls back to the legacy gate until the migration is applied');
 const sql=fs.readFileSync('database/supabase/migrations/20261220162835_phase4_ca_scale_and_priority_classes.sql','utf8');
 assert(/set_processing_job_priority_class\(p_job_id uuid\)/.test(sql),'class setter takes no class argument');
 assert(/higher_processing_priority/.test(sql)&&/priority_processing/.test(sql),'class resolution consumes both entitlements');
 console.log('PASS priority classes for every tier, anti-spoofing, scheduler wiring and rolling-deploy fallback');
 console.log('PASS priority topic entitlement gate, default fallback, no client spoof and separate queue trigger');
})().catch(e=>{console.error(e);process.exitCode=1});
