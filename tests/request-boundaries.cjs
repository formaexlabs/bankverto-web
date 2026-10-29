const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
function compile(file,overrides={}){
 const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;
 const original=mod.require.bind(mod);mod.require=name=>overrides[name]||original(name);
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
 return mod.exports;
}
const cookies=compile('lib/ca-workspace-request.ts');
assert.equal(cookies.workspaceCookieValue('bankverto_ca_workspace=%E0%A4%A'),'');
assert.equal(cookies.workspaceCookieValue('other=1; bankverto_ca_workspace=practice%20a'),'practice a');
const validation=compile('lib/request-validation.ts');
const id='00000000-0000-0000-0000-000000000001';
const workspace='00000000-0000-0000-0000-000000000002';
const {narrationReadings}=compile('lib/extraction-evidence.ts',{'./request-validation':validation});
for(const value of [null,[],{}, {ocr_consensus:{narration_candidates:[1,{}]}},{narration_glyph_recovery:[false]}])assert.deepEqual(narrationReadings(value),[]);
assert.deepEqual(narrationReadings({narration_glyph_recovery:[{original:'SACHI',recovered:'SACHIN'}]}),[{first:'SACHI',second:'SACHIN'}]);
assert.equal(narrationReadings({ocr_consensus:{narration_candidates:['x'.repeat(1000),'y']}})[0].first.length,500);
const response={NextResponse:{json:(body,init={})=>({body,status:init.status||200})}};
(async()=>{
 for(const value of [null,[],{},'matched',{id:'bad',status:'matched'},{id,status:[]},{id,status:'deleted'}])assert.equal(validation.reconciliationUpdate(value),null);
 let queries=[];
 let role='admin';
 const db={auth:{getUser:async()=>({data:{user:{id:'owner'}}})},rpc:async()=>({data:[{workspace_id:workspace,role}]}),from(table){const filters=[];const q={table,filters};queries.push(q);const b={update(patch){q.patch=patch;return b},eq(key,value){filters.push([key,value]);return b},select(){return b},single:async()=>({data:{id},error:null})};return b}};
 const route=compile('app/api/ca/reconciliation/route.ts',{'next/server':response,'@/lib/supabase/server':{createClient:async()=>db},'@/lib/audit':{recordAudit:async()=>{}},'@/lib/ca-workspace-request':{requestedCAWorkspace:()=>workspace},'@/lib/request-validation':validation});
 for(const merchantName of [0,1,false,true,[],{},'   '])assert.equal(validation.ruleCreate({name:'Name',pattern:'ABC',merchantName}),null);
 assert.deepEqual(validation.ruleCreate({name:' Shop ',pattern:' ABC ',merchantName:' Sachin '}),{name:'Shop',pattern:'ABC',merchantName:'Sachin',categoryId:null});
 assert.equal(validation.ruleCreate({name:'Shop',pattern:'ABC',categoryId:'bad'}),null);
 const request=body=>new Request('https://example.test/api/ca/reconciliation',{method:'PATCH',headers:{'Content-Type':'application/json'},body});
 for(const body of ['{',JSON.stringify(null),JSON.stringify({status:'matched'}),JSON.stringify({id:'bad',status:'matched'})]){
  assert.equal((await route.PATCH(request(body))).status,400);assert.equal(queries.length,0);
 }
 for(const status of ['matched','ignored','open']){
  const result=await route.PATCH(request(JSON.stringify({id,status})));
  assert.equal(result.status,200);
  const query=queries.at(-1);assert.deepEqual(query.filters,[['id',id],['workspace_id',workspace]]);
  assert.equal(query.patch.resolved_by,status==='open'?null:'owner');
 }
 role='client';queries=[];
 assert.equal((await route.PATCH(request(JSON.stringify({id,status:'matched'})))).status,401);
 assert.equal(queries.length,0,'client role cannot mutate practice reconciliation');
 console.log('PASS malformed request rejection, manager authorization, workspace scope and resolution attribution');
})().catch(error=>{console.error(error);process.exitCode=1});
const {financialFaultLabel,reviewFieldLabel}=compile('lib/extraction-evidence.ts',{'./request-validation':validation});
for(const value of [null,[],{}, {candidate_fix:{class:'injected',auto_applied:false}},{candidate_fix:{class:'balance_cell',auto_applied:true}}])assert.equal(financialFaultLabel(value),null);
assert.match(financialFaultLabel({candidate_fix:{class:'balance_cell',auto_applied:false}}),/balance/);
assert.match(reviewFieldLabel('endpoint_corroboration'),/independent endpoint/);
