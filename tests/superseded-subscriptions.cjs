// Owed provider cancellations: scoped on the webhook path, batched across all scopes, claimed once.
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
let rows=[],remote={},cancels=[],fail=new Set(),endsDuringCancel=false;
const value=(row,path)=>path.startsWith('metadata->>')?row.metadata?.[path.slice(11)]:row[path];
const db={from:()=>{
 const filters=[],orders=[];let patch,single=false,max=Infinity;
 const run=()=>{
  let found=rows.filter(row=>filters.every(match=>match(row)));
  if(patch){found.forEach(row=>Object.assign(row,structuredClone(patch)));}
  for(const key of [...orders].reverse())found.sort((a,b)=>String(value(a,key)??'').localeCompare(String(value(b,key)??'')));
  found=structuredClone(found.slice(0,max));
  return {error:null,data:single?found[0]??null:found};
 };
 const q={select:()=>q,abortSignal:()=>q,
  eq:(key,wanted)=>{filters.push(row=>key==='metadata'?JSON.stringify(row.metadata)===wanted:value(row,key)===wanted);return q},
  is:(key,wanted)=>{filters.push(row=>value(row,key)===wanted);return q},
  order:key=>{orders.push(key);return q},limit:n=>{max=n;return q},
  update:next=>{patch=next;return q},maybeSingle:()=>{single=true;return q},
  then:(done,reject)=>Promise.resolve().then(run).then(done,reject)};
 return q;
}};
const lib=compile('lib/billing/superseded-subscriptions.ts',{
 'server-only':{},
 'next/server':{after:()=>{}},
 '../supabase/service-admin':{createServiceAdmin:()=>db},
 '../razorpay':{fetchRazorpaySubscription:async id=>({status:remote[id]??'active'}),
  razorpayCancelSubscription:async(id,options)=>{
   if(endsDuringCancel){remote[id]='cancelled';throw Error('not cancellable');}
   if(fail.has(id))throw Error('provider busy');
   assert.deepEqual(options,{atCycleEnd:false});cancels.push(id);remote[id]='cancelled';
  }},
});
const owed=(id,extra={})=>({id,razorpay_subscription_id:'sub_'+id,user_id:'user_one',workspace_id:null,created_at:id,
 metadata:{superseded_by:'new',provider_cancel:'required'},...extra});
const source={id:'src',razorpay_subscription_id:'sub_src',user_id:'user_one',workspace_id:null,created_at:'z',metadata:{}};
const flagged=()=>rows.filter(row=>row.metadata.provider_cancel==='required').map(row=>row.id);
const reset=(...list)=>{rows=[structuredClone(source),...list];remote={};cancels=[];fail=new Set();endsDuringCancel=false;};
const errors=[];console.error=(...args)=>errors.push(args);
(async()=>{
 const foreign=()=>owed('b',{user_id:'user_two',workspace_id:'workspace_two'});
 reset(owed('a'),foreign());
 await lib.releaseSupersededSubscriptions('sub_src');
 assert.deepEqual(cancels,['sub_a'],'the webhook retry contract stays scoped');
 await lib.drainProviderCancellations();
 assert.deepEqual(cancels,['sub_a','sub_b'],'a row from another workspace is picked up');
 assert.deepEqual(rows[2].metadata,{superseded_by:'new'});

 reset(owed('a'));remote.sub_a='cancelled';
 await lib.drainProviderCancellations();
 assert.deepEqual([cancels,flagged()],[[],[]],'an ended subscription is resolved, not retried');
 reset(owed('a'));endsDuringCancel=true;
 await lib.drainProviderCancellations();
 assert.deepEqual(flagged(),[],'ending between fetch and cancel is resolved too');

 reset(...['a','b','c','d','e','f','g'].map(id=>owed(id)));fail=new Set(['sub_a']);
 await assert.rejects(lib.drainProviderCancellations(),/provider busy/);
 assert.deepEqual(cancels.sort(),['sub_b','sub_c','sub_d','sub_e'],'bounded to five rows; one failure does not stop the others');
 assert.equal(errors.at(-1)[0],'provider_cancel_failed');
 assert.equal(rows[1].metadata.provider_cancel_lease_until,undefined,'a failed claim is released for the next retry');
 cancels=[];fail=new Set();await lib.drainProviderCancellations();
 assert.deepEqual(cancels.sort(),['sub_a','sub_f','sub_g']);
 assert.deepEqual(flagged(),[]);

 reset(owed('a'));
 await Promise.all([lib.drainProviderCancellations(),lib.drainProviderCancellations()]);
 assert.deepEqual(cancels,['sub_a'],'concurrent drains call the provider once');
 reset(owed('a'));rows[1].metadata.provider_cancel_lease_until=new Date(Date.now()+60_000).toISOString();
 await lib.drainProviderCancellations();
 assert.deepEqual(cancels,[],'a live lease is respected');
 console.log('PASS owed cancellations drain across scopes, bounded, claimed once, and stay queued on failure');
})().catch(e=>{process.stdout.write(String(e.stack));process.exitCode=1});
