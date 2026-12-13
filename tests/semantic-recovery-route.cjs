// Exercise the real route handler with synthetic auth/RLS/queue boundaries.
// Actual Postgres authorization, consent, locks and idempotency are separately
// executed in tests/db/transaction-review-rpc-integration.mjs.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const doc='11111111-1111-4111-8111-111111111111',owner='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const version='2026-11-26T05:00:00.123456+00:00';
let user=null,visible=null,enabled=true,recovered=true,rpcCalls=[],queued=[],deferred=[];
const db={
  auth:{getUser:async()=>({data:{user}})},
  from:table=>{assert.equal(table,'documents');return {select:()=>({eq:(key,value)=>{assert.equal(key,'id');assert.equal(value,doc);return {maybeSingle:async()=>({data:visible})};}})};},
  rpc:async(name,args)=>{rpcCalls.push({name,args});return {data:recovered};}
};
const file='app/api/statement-semantic-recovery/route.ts';
const m=new Module(file,module);m.filename=file;m.paths=module.paths;
const base=m.require.bind(m);
m.require=key=>key==='next/server'?{after:fn=>deferred.push(fn),NextResponse:{json:(payload,options)=>Response.json(payload,options)}}:
  key==='@/lib/supabase/server'?{createClient:async()=>db}:
  key==='@/lib/processing/transaction-schema-guard'?{UUID_RE:/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i}:
  key==='@/lib/processing/semantic-job'?{unifiedSemanticEnabled:()=>enabled,enqueueUnifiedSemantics:async id=>queued.push(id)}:base(key);
m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
const post=body=>m.exports.POST(new Request('https://example.invalid/api/statement-semantic-recovery',{method:'POST',body:JSON.stringify(body)}));
(async()=>{
  assert.equal((await post({documentId:doc,version})).status,401);
  user={id:owner};enabled=false;assert.equal((await post({documentId:doc,version})).status,409);enabled=true;
  assert.equal((await post({documentId:'invalid',version})).status,400);
  assert.equal((await post({documentId:doc,version:'invalid'})).status,400);
  assert.equal((await post({documentId:doc,version})).status,404);
  visible={id:doc,uploaded_by:other};
  assert.equal((await post({documentId:doc,version})).status,404);
  assert.equal(rpcCalls.length,0);assert.equal(deferred.length,0);
  visible={id:doc,uploaded_by:owner};
  recovered=false;assert.equal((await post({documentId:doc,version})).status,409);assert.equal(deferred.length,0);
  recovered=true;const response=await post({documentId:doc,version});assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(rpcCalls.at(-1),{name:'resume_statement_semantic_dispatch',args:{p_document_id:doc,p_expected_version:version}});
  assert.equal(queued.length,0);assert.equal(deferred.length,1);await deferred[0]();assert.deepEqual(queued,[doc]);
  console.log('PASS real recovery handler: anonymous, disabled, malformed, inaccessible, non-uploader, stale and successful recovery, private response and deferred publication');
})().catch(e=>{console.error(e);process.exitCode=1});
