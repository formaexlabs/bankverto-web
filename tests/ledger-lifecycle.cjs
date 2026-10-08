const assert=require('node:assert/strict');
const fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
function compile(file,overrides={}){const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;const original=mod.require.bind(mod);mod.require=name=>overrides[name]||original(name);mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return mod.exports;}
const validation=compile('lib/request-validation.ts');
const id='00000000-0000-0000-0000-000000000001',workspace='00000000-0000-0000-0000-000000000002',other='00000000-0000-0000-0000-000000000003';
let user={id:'owner'},role='owner',feature=true,featureError=null,membershipError=null,categoryError=null,categoryFound=true,rowFound=true,dbError=null,queries=[],audit=[];
const db={auth:{getUser:async()=>({data:{user}})},rpc:async(name)=>name==='get_user_ca_workspaces'?{data:[{workspace_id:workspace,role}],error:membershipError}:{data:feature,error:featureError},from(table){
 const q={table,filters:[],operation:'read'};queries.push(q);
 const result=()=>table==='categories'?{data:categoryFound?{id}:null,error:categoryError}:{error:dbError,data:rowFound?{id,category_id:other,ledger_account:'Rent expense',tax_code:null,...q.patch}:null};
 const b={select(columns){q.columns=columns;return b},eq(k,v){q.filters.push([k,v]);return b},or(value){q.scope=value;return b},order(){return b},insert(patch){q.operation='insert';q.patch=patch;return b},update(patch){q.operation='update';q.patch=patch;return b},delete(){q.operation='delete';return b},single:async()=>result(),maybeSingle:async()=>result(),then(resolve,reject){return Promise.resolve(result()).then(resolve,reject)}};return b;
}};
const route=compile('app/api/ca/ledger/route.ts',{'next/server':{NextResponse:{json:(body,init={})=>({body,status:init.status||200})}},'@/lib/request-validation':validation,'@/lib/ca-workspace-request':{requestedCAWorkspace:req=>new URL(req.url).searchParams.get('workspaceId')},'@/lib/audit':{recordAudit:async(_,event)=>audit.push(event)},'@/lib/supabase/server':{createClient:async()=>db}});
const request=(method,body,path='')=>new Request('https://example.test/api/ca/ledger?workspaceId='+workspace+path,{method,...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:typeof body==='string'?body:JSON.stringify(body)})});
const draft={categoryId:other,ledgerAccount:' Rent expense ',taxCode:' GST '};
(async()=>{
 for(const method of ['GET','POST','PATCH','DELETE']){
  queries=[];user=null;assert.equal((await route[method](request(method,method==='POST'?draft:undefined,'&id='+id))).status,401);assert.equal(queries.length,0);
  user={id:'owner'};for(role of ['client','staff']){assert.equal((await route[method](request(method,method==='POST'?draft:undefined,'&id='+id))).status,403);assert.equal(queries.length,0);}role='owner';
  feature=false;assert.equal((await route[method](request(method,method==='POST'?draft:undefined,'&id='+id))).body.code,'plan_required');assert.equal(queries.length,0);feature=true;
 }
 queries=[];assert.equal((await route.GET(new Request('https://example.test/api/ca/ledger?workspaceId='+other))).status,403);assert.equal(queries.length,0);
 featureError={message:'private outage'};assert.equal((await route.POST(request('POST',draft))).status,503);assert.equal(queries.length,0);featureError=null;
 membershipError={message:'private outage'};assert.equal((await route.GET(request('GET'))).status,503);membershipError=null;
 for(const body of ['{','null',[],{...draft,categoryId:'bad'},{...draft,ledgerAccount:{}},{...draft,ledgerAccount:' '},{...draft,ledgerAccount:'x'.repeat(201)},{...draft,taxCode:[]},{...draft,taxCode:'x'.repeat(101)},{...draft,workspace_id:other},{...draft,created_by:'someone'}]){
  queries=[];assert.equal((await route.POST(request('POST',body))).status,400);assert.equal(queries.length,0);
 }
 queries=[];categoryFound=false;assert.equal((await route.POST(request('POST',draft))).status,400);assert.equal(queries.length,1);assert.equal(queries[0].scope,'workspace_id.is.null,workspace_id.eq.'+workspace);categoryFound=true;
 categoryError={message:'private outage'};assert.equal((await route.POST(request('POST',draft))).status,503);categoryError=null;
 queries=[];assert.equal((await route.POST(request('POST',draft))).status,200);assert.equal(queries[1].patch.workspace_id,workspace);assert.equal(queries[1].patch.created_by,'owner');assert.equal(queries[1].patch.ledger_account,'Rent expense');assert.equal(queries[1].patch.tax_code,'GST');assert.equal(audit.at(-1).action,'ledger_mapping_created');
 queries=[];dbError={code:'23505',message:'private duplicate detail'};const duplicate=await route.POST(request('POST',draft));assert.equal(duplicate.status,409);assert(!JSON.stringify(duplicate).includes('private'));assert.equal(queries[1].operation,'insert');dbError=null;
 queries=[];assert.equal((await route.PATCH(request('PATCH',{id,...draft}))).status,200);assert.deepEqual(queries[1].filters,[['id',id],['workspace_id',workspace],['category_id',other]]);assert.equal(audit.at(-1).action,'ledger_mapping_updated');assert(!('category_id' in queries[1].patch),'editing cannot change category identity');assert(!('created_by' in queries[1].patch),'editing preserves creator');
 queries=[];assert.equal((await route.DELETE(request('DELETE',undefined,'&id='+id))).status,200);assert.deepEqual(queries[0].filters,[['id',id],['workspace_id',workspace]]);assert.equal(audit.at(-1).action,'ledger_mapping_deleted');
 const audits=audit.length;rowFound=false;assert.equal((await route.DELETE(request('DELETE',undefined,'&id='+id))).status,404);assert.equal((await route.PATCH(request('PATCH',{id,...draft}))).status,404);assert.equal(audit.length,audits);rowFound=true;
 dbError={code:'offline',message:'private detail'};assert.equal((await route.DELETE(request('DELETE',undefined,'&id='+id))).status,503);assert.equal(audit.length,audits);dbError=null;
 queries=[];assert.equal((await route.DELETE(request('DELETE',undefined,'&id=bad'))).status,400);assert.equal(queries.length,0);
 console.log('PASS ledger create/edit/delete, duplicate conflict, malformed payloads, category/row/practice isolation, role/plan checks and audit events');
})().catch(error=>{console.error(error);process.exitCode=1});
