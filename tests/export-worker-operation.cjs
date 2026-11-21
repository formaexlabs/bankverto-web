const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const moduleFixture=new Module('statement-export-worker',module);
const job={id:'export-fixture',workspace_id:'workspace-fixture',format:'csv',row_count:5001,attempts:2};
const path='workspace-fixture/export-fixture/bankverto-export.csv';
let leased=true,fileExists=false,brokenSnapshot=false;
let claimStatus='claimed',cleanupFails=false,cleanupAttempts=0;
const ranges=[],updates=[],removed=[];
const db={
 rpc:async(_name,args)=>{
  assert.deepEqual(args,{p_export_id:job.id,p_worker_id:'worker-fixture'});return {data:claimStatus};
 },
 storage:{from:name=>{
  assert.equal(name,'bankverto-exports');
  return {remove:async paths=>{removed.push(...paths);return {}},
   createSignedUploadUrl:async input=>{assert.equal(input,path);return {data:{token:'fixture'}}},
   exists:async input=>{assert.equal(input,path);return {data:fileExists}}};
 }},
 from(table){
  const filters=[];
  const q={
   select:()=>q,
   update:fields=>{updates.push(fields);return q},
   delete:()=>({
    eq:async(key,value)=>{
     assert.equal(table,'export_snapshot_rows');
     assert.deepEqual([key,value],['export_id',job.id]);
     cleanupAttempts++;
     return {error:cleanupFails?new Error('temporary database failure'):null};
    }
   }),
   eq:(key,value)=>{filters.push([key,value]);return q},
   gt:(key,value)=>{filters.push([key,value]);return q},
   order:key=>{assert.equal(key,'ordinal');return q},
   range:async(from,to)=>{
    assert.equal(table,'export_snapshot_rows');
    assert.deepEqual(filters,[['export_id',job.id]]);
    ranges.push([from,to]);
    return {data:Array.from({length:to-from+1},(_,i)=>({ordinal:from+i+(brokenSnapshot?2:1),payload:{}}))};
   },
   maybeSingle:async()=>{
    assert.equal(table,'exports');
    assert.deepEqual(filters.slice(0,3),[['id',job.id],['worker_id','worker-fixture'],['status','processing']]);
    assert.equal(filters[3][0],'lease_until');
    return {data:leased?job:null};
   },
  };return q;
 },
};
const original=moduleFixture.require.bind(moduleFixture);
moduleFixture.require=name=>name==='server-only'?{}:name==='../supabase/service-admin'?{createServiceAdmin:()=>db}:original(name);
moduleFixture._compile(ts.transpileModule(fs.readFileSync('lib/exports/worker.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,'fixture');
const run=(operation,offset)=>moduleFixture.exports.exportWorkerOperation(job.id,'worker-fixture',operation,offset);
(async()=>{
 const claimed=await run('claim');
 assert.equal(claimed.status,'claimed');assert.equal(claimed.storagePath,path);assert.equal(claimed.uploadToken,'fixture');assert.deepEqual(removed,[path]);
 assert.equal((await run('read',0)).rows.length,5000);
 assert.equal((await run('read',5000)).rows[0].ordinal,5001);
 assert.deepEqual(ranges,[[0,999],[1000,1999],[2000,2999],[3000,3999],[4000,4999],[5000,5000]]);
 brokenSnapshot=true;await assert.rejects(run('read',0),/export_snapshot_incomplete/);
 leased=false;await assert.rejects(run('fail'),/export_busy/);assert.equal(updates.length,0);
 leased=true;await assert.rejects(run('complete'),/export_storage_unavailable/);assert.equal(updates.length,0);
 job.attempts=5;assert.deepEqual(await run('fail'),{status:'failed',terminal:true});
 assert.equal(updates[0].error_code,'export_retry_limit');
 fileExists=true;cleanupFails=true;
 await assert.rejects(run('complete'),/export_snapshot_cleanup_failed/);
 assert.equal(updates[1].storage_path,path);
 claimStatus='completed';leased=false;
 await assert.rejects(run('claim'),/export_snapshot_cleanup_failed/);
 cleanupFails=false;
 assert.deepEqual(await run('claim'),{status:'completed'});
 assert.equal(cleanupAttempts,4,'redelivery retries cleanup without regenerating the export');
 claimStatus='failed';
 assert.deepEqual(await run('claim'),{status:'failed'});
 assert.equal(cleanupAttempts,5,'redelivery also cleans up a terminal failure');
 assert.deepEqual(removed,[path]);
 assert.equal(updates.length,2);
 console.log('PASS direct export worker storage, pagination, lease fencing and retry limits');
})().catch(error=>{console.error(error);process.exitCode=1});
