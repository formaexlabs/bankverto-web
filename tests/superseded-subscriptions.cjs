// The webhook post-step must stop provider billing for replaced subscriptions, or be retried.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
function compile(file,mocks){
 const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;const original=mod.require.bind(mod);
 mod.require=name=>mocks[name]||original(name);
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
 return mod.exports;
}
(async()=>{
 let stale,cancels=[],updates=[],remote='active',fail=false;
 const db={from:()=>{
  let patch,single=false;
  const q={select:()=>q,eq:()=>q,is:()=>q,update:value=>{patch=value;return q},
   maybeSingle:()=>{single=true;return q},
   abortSignal:()=>{const result=patch?(updates.push(patch),{}):single?{data:{user_id:'user_one',workspace_id:null}}:{data:stale};
    const promise=Promise.resolve({error:null,...result});promise.maybeSingle=()=>q.maybeSingle();return promise;}};
  return q;
 }};
 // supabase-js builders stay chainable after abortSignal(); model that for maybeSingle().
 const chain=db.from;
 db.from=()=>{const q=chain();const abort=q.abortSignal;let signalled=false;
  q.abortSignal=()=>{signalled=true;return q};
  q.then=(done,reject)=>{const run=abort();return run.then(done,reject)};
  return q;};
 const {releaseSupersededSubscriptions:release}=compile('lib/billing/superseded-subscriptions.ts',{
  'server-only':{},
  '../supabase/service-admin':{createServiceAdmin:()=>db},
  '../razorpay':{fetchRazorpaySubscription:async()=>({status:remote}),
   razorpayCancelSubscription:async(...args)=>{if(fail)throw Error('provider busy');cancels.push(args)}},
 });
 stale=[{id:'old',razorpay_subscription_id:'sub_old',metadata:{superseded_by:'new',provider_cancel:'required'}}];
 await release('sub_new');
 assert.deepEqual(cancels,[['sub_old',{atCycleEnd:false}]]);
 assert.deepEqual(updates,[{metadata:{superseded_by:'new'}}]);
 cancels=[];updates=[];remote='cancelled';await release('sub_new');
 assert.equal(cancels.length,0,'an ended subscription is not cancelled twice');
 assert.equal(updates.length,1);
 updates=[];remote='active';fail=true;
 await assert.rejects(release('sub_new'),/provider busy/);
 assert.equal(updates.length,0,'the retry flag survives a failed cancellation');
 console.log('PASS replaced subscriptions are cancelled at the provider or left queued for retry');
})().catch(e=>{console.error(e);process.exitCode=1});
