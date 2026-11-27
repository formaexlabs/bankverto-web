// Offline route-contract regression only. No real sessions, Supabase or user data.
const assert=require('node:assert/strict');
const fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
function compile(file,overrides={}){
  const m=new Module(file,module); m.filename=file; m.paths=module.paths;
  const orig=m.require.bind(m);
  m.require=name=>overrides[name]||orig(name);
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText,file);
  return m.exports;
}
const own='11111111-1111-4111-8111-111111111111';
const foreign='22222222-2222-4222-8222-222222222222';
const item='33333333-3333-4333-8333-333333333333';
let role='owner',user={id:'test-operator'},membershipOnly=true;
let operations=[],audits=[],failDB=false;
const client={
  auth:{getUser:async()=>({data:{user}})},
  rpc:async(name)=>{
    assert.equal(name,'get_user_ca_workspaces');
    operations.push({name:'membership'});
    return {data:[{workspace_id:own,role},
      ...(membershipOnly?[]:[{workspace_id:foreign,role:'user'}])]};
  },
  from:(name)=>{
    assert.equal(name,'ca_reconciliation_items');
    operations.push({name:'table',table:name});
    const q={
      select:(...args)=>{operations.push({name:'select',args});return q},
      eq:(key,value)=>{operations.push({name:'eq',key,value});return q},
      order:(...args)=>{operations.push({name:'order',args});return q},
      range:async (from,to)=>{operations.push({name:'range',from,to});return {data:[{id:item}],count:1,error:failDB?{code:'error'}:null}},
      update:patch=>{operations.push({name:'update',patch});return q},
      single:async()=>failDB?{data:null,error:{code:'denied'}}:{data:{id:item},error:null},
    };
    return q;
  }
};
const route=compile('app/api/ca/reconciliation/route.ts',{
  'next/server':{NextResponse:{json:(body,config={})=>({body,status:config.status||200})}},
  '@/lib/supabase/server':{createClient:async()=>client},
  '@/lib/ca-workspace-request':{requestedCAWorkspace:(request)=>new URL(request.url).searchParams.get('workspaceId')},
  '@/lib/request-validation':compile('lib/request-validation.ts'),
  '@/lib/audit':{recordAudit:async (_db,event)=>{audits.push(event)}}
});
const get=(workspace=own)=>new Request('https://bankverto.test/api/ca/reconciliation?workspaceId='+workspace+'&status=open');
const patch=(workspace=own)=>new Request('https://bankverto.test/api/ca/reconciliation?workspaceId='+workspace,{
 method:'PATCH',headers:{'Content-Type':'application/json'},
 body:JSON.stringify({id:item,status:'matched'})
});
(async()=>{
  for(const candidate of ['owner','admin']){
    role=candidate; operations=[];audits=[];
    const g=await route.GET(get());
    assert.equal(g.status,200,candidate+' GET');
    assert(operations.some(x=>x.name==='eq'&&x.key==='workspace_id'&&x.value===own),
      'GET always scopes to authorized workspace');
    assert(operations.some(x=>x.name==='range'&&x.from===0&&x.to===99),'GET must be bounded');
    operations=[];
    const p=await route.PATCH(patch());
    assert.equal(p.status,200,candidate+' PATCH');
    assert(operations.some(x=>x.name==='update'),'authorized manager may update');
    assert(operations.some(x=>x.name==='eq'&&x.key==='id'&&x.value===item),'update scoped to item');
    assert(operations.some(x=>x.name==='eq'&&x.key==='workspace_id'&&x.value===own),'update scoped to workspace');
    assert.equal(audits.length,1,'audit recorded for accepted manual reconciliation');
  }
  for(const candidate of ['staff','client','user']){
    role=candidate; operations=[];audits=[];
    assert.equal((await route.GET(get())).status,403,candidate+' GET must reject');
    assert.equal((await route.PATCH(patch())).status,401,candidate+' PATCH must reject');
    assert(!operations.some(x=>x.name==='table'),'restricted role cannot query or modify CA reconciliation data');
    assert.equal(audits.length,0,'restricted role cannot create false audit entry');
  }
  role='admin'; operations=[];audits=[];
  assert.equal((await route.GET(get(foreign))).status,403,'forged foreign workspace GET');
  assert.equal((await route.PATCH(patch(foreign))).status,401,'forged foreign workspace PATCH');
  assert(!operations.some(x=>x.name==='table'),'forged workspace does not reach a data query');
  membershipOnly=false; operations=[];
  assert.equal((await route.GET(get(foreign))).status,403,'nonmanager membership is not manager entitlement');
  assert(!operations.some(x=>x.name==='table'));
  membershipOnly=true;
  user=null; operations=[];
  assert.equal((await route.GET(get())).status,403);
  assert.equal((await route.PATCH(patch())).status,401);
  assert.equal(operations.length,0,'unauthenticated requests never query memberships');
  user={id:'test-operator'}; role='owner'; failDB=true; operations=[];audits=[];
  assert.equal((await route.PATCH(patch())).status,400,'a rejected database mutation is not success');
  assert.equal(audits.length,0,'a rejected mutation is not audited as a success');
  console.log('PASS role-matrix owner/admin vs staff/client, forged workspace, unauthenticated and denied writes');
})().catch(e=>{console.error(e);process.exitCode=1});
