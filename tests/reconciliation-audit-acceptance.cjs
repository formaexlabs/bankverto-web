// Deterministic offline CA reconciliation audit contract.
// An awaited best-effort audit is NOT atomic accounting evidence. A future
// database-level transaction/RPC is required for an all-or-nothing audit trail.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
function compile(file,overrides={}){
  const m=new Module(file,module);m.filename=file;m.paths=module.paths;
  const original=m.require.bind(m);m.require=name=>overrides[name]||original(name);
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText,file);
  return m.exports;
}
const uuid='11111111-1111-4111-8111-111111111111';
const workspace='22222222-2222-4222-8222-222222222222';
const userId='33333333-3333-4333-8333-333333333333';
const events=[];
let releaseAudit=null,forceError=false;
const db={
  auth:{getUser:async()=>({data:{user:{id:userId}}})},
  rpc:async name=>{
    assert.equal(name,'get_user_ca_workspaces');
    return {data:[{workspace_id:workspace,role:'owner'}]};
  },
  from:table=>{
    assert.equal(table,'ca_reconciliation_items');
    const q={
      update:patch=>{events.push({action:'update',patch});return q},
      eq:()=>q,
      select:()=>q,
      single:async()=>forceError?{data:null,error:{code:'denied'}}:
        {data:{id:uuid},error:null},
    };
    return q;
  }
};
const response={NextResponse:{json:(body,init={})=>({body,status:init.status||200})}};
const route=compile('app/api/ca/reconciliation/route.ts',{
  'next/server':response,
  '@/lib/supabase/server':{createClient:async()=>db},
  '@/lib/request-validation':compile('lib/request-validation.ts'),
  '@/lib/ca-workspace-request':{requestedCAWorkspace:()=>workspace},
  '@/lib/audit':{recordAudit:async (_db,event)=>{
    events.push({action:'audit_started',event});
    await new Promise(resolve=>{releaseAudit=resolve});
    events.push({action:'audit_completed'});
  }}
});
const req=status=>new Request('https://example.test/api/ca/reconciliation',{
  method:'PATCH',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({id:uuid,status})
});
(async()=>{
  let settled=false;
  const call=route.PATCH(req('matched')).then(v=>{settled=true;return v});
  for(let index=0;index<10&&!releaseAudit;index++)
    await new Promise(resolve=>setImmediate(resolve));
  assert.equal(typeof releaseAudit,'function','successful mutation reaches audit');
  assert.equal(settled,false,'response must not finish before audit attempt');
  assert.equal(events[0].action,'update');
  assert.equal(events[1].action,'audit_started');
  assert.equal(events[1].event.metadata.status,'matched');
  releaseAudit();
  const result=await call;
  assert.equal(result.status,200);
  assert.deepEqual(events.map(x=>x.action),
                   ['update','audit_started','audit_completed']);
  events.length=0;
  releaseAudit=null;
  forceError=true;
  const denied=await route.PATCH(req('ignored'));
  assert.equal(denied.status,400);
  assert(!events.some(x=>x.action.startsWith('audit')),
         'failed mutation must not record successful status change');
  const page=fs.readFileSync('app/(app)/ca/reconciliation/ReconciliationView.tsx','utf8');
  assert.match(page,/manual decision, not a verified invoice match/i);
  assert.match(page,/no invoice or external payment evidence was verified/i);
  assert.match(page,/Mark matched manually/);
  console.log('PASS CA reconciliation audit awaited, failed update not audited and manual matching honestly labelled');
})().catch(e=>{console.error(e);process.exitCode=1});
