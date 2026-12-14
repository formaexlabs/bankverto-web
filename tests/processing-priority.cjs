const assert=require('node:assert/strict');
const fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
const file='lib/processing-priority.ts',m=new Module(file,module);
m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,file);
const {processingTopic}=m.exports;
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
 assert(route.includes('await processingTopic(supabase,user.id,job.workspace_id,nativeSource||genericTable)'));
 assert(route.includes('await send(topic,'));
 assert(!route.includes('body?.priority'),'user cannot request priority');
 const consumer=fs.readFileSync('app/api/queues/process-priority/route.ts','utf8');
 assert(consumer.includes("runCloudflarePdfJob")&&consumer.includes("undefined,true"),'shared worker implementation with priority relay');
 assert.equal(await processingTopic(db,"owner","workspace",true),"bankverto-native-statements-priority");
 assert.equal(await processingTopic({rpc:async()=>({data:false})},"owner","workspace",true),"bankverto-native-statements");
 console.log('PASS priority topic entitlement gate, default fallback, no client spoof and separate queue trigger');
})().catch(e=>{console.error(e);process.exitCode=1});
