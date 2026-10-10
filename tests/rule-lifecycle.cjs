const assert=require('node:assert/strict');
const fs=require('node:fs');const Module=require('node:module');const ts=require('typescript');
function compile(file,overrides={}){const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;const original=mod.require.bind(mod);mod.require=name=>overrides[name]||original(name);mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return mod.exports;}
const validation=compile('lib/request-validation.ts'),preview=compile('lib/rule-preview.ts');
assert(preview.literalRuleMatch('UPI/HDFC ERGO/PREMIUM','hdfc ergo'));
assert(preview.literalRuleMatch('STRASSE/BERLIN','straße'));
assert(preview.literalRuleMatch('οδός αγοράς','ΟΔΌΣ'));
assert(preview.literalRuleMatch('ꭰꭱꭲ','ᎠᎡᎢ'));
assert(!preview.literalRuleMatch('SHOP%NAME','SHOP.*'));
assert(!preview.literalRuleMatch('ABC',' '));
const workspace='00000000-0000-0000-0000-000000000002',other='00000000-0000-0000-0000-000000000003',id='00000000-0000-0000-0000-000000000001';
const original={id,name:'Office rent',pattern:'RENT',merchant_name:'Office',category_id:null,enabled:true};
const conflicts=[{id:other,pattern:'RENT',merchant_name:'Different office',category_id:null,enabled:true}];
assert(preview.conflictingRule('NEFT/RENT',original,conflicts));
assert(!preview.conflictingRule('NEFT/RENT',original,[{...conflicts[0],enabled:false}]));
assert(!preview.conflictingRule('NEFT/RENT',original,[{...original,merchant_name:'Former name'}]),'editing excludes own old rule');
let role='admin',user={id:'owner'},feature=true,featureError=null,membershipError=null,categoryFound=true,rowFound=true,queries=[],audit=[];
const db={auth:{getUser:async()=>({data:{user}})},rpc:async(name)=>name==='get_user_ca_workspaces'?{data:[{workspace_id:workspace,role}],error:membershipError}:{data:feature,error:featureError},from(table){
 const q={table,filters:[],operation:'read',limit:null};queries.push(q);
 const result=()=>({error:null,data:table==='workspaces'?{id:workspace}:table==='categories'?(categoryFound?{id}:null):q.operation==='delete'?(rowFound?{id}:null):q.operation==='update'?rowFound?{...original,...q.patch}:null:q.operation==='insert'?{...original,...q.patch}:table==='ca_rules'?conflicts:[{id,transaction_date:'2026-10-08',merchant_raw:'NEFT/RENT',merchant_name:'Rent'}]});
 const b={select(columns){q.columns=columns;return b},eq(k,v){q.filters.push([k,v]);return b},or(value){q.categoryScope=value;return b},order(){return b},limit(value){q.limit=value;return b},insert(patch){q.operation='insert';q.patch=patch;return b},update(patch){q.operation='update';q.patch=patch;return b},delete(){q.operation='delete';return b},single:async()=>result(),maybeSingle:async()=>result(),then(resolve,reject){return Promise.resolve(result()).then(resolve,reject)}};return b;
}};
const route=compile('app/api/ca/rules/route.ts',{'next/server':{NextResponse:{json:(body,init={})=>({body,status:init.status||200})}},'@/lib/request-validation':validation,'@/lib/rule-preview':preview,'@/lib/ca-workspace-request':{requestedCAWorkspace:()=>workspace},'@/lib/audit':{recordAudit:async(_,event)=>audit.push(event)},'@/lib/supabase/server':{createClient:async()=>db}});
const request=(method,body,path='')=>new Request('https://example.test/api/ca/rules?workspaceId='+workspace+path,{method,...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:typeof body==='string'?body:JSON.stringify(body)})});
const draft={name:'Rent',pattern:'RENT',merchantName:'Office'};
(async()=>{
 for(const method of ['GET','POST','PATCH','DELETE']){
  queries=[];user=null;assert.equal((await route[method](request(method,method==='POST'?draft:undefined,'&id='+id))).status,401);assert.equal(queries.length,0);
  user={id:'owner'};role='client';assert.equal((await route[method](request(method,method==='POST'?draft:undefined,'&id='+id))).status,403);assert.equal(queries.length,0);
  role='admin';feature=false;assert.equal((await route[method](request(method,method==='POST'?draft:undefined,'&id='+id))).body.code,'plan_required');assert.equal(queries.length,0);feature=true;
 }
 queries=[];featureError={message:'offline'};assert.equal((await route.POST(request('POST',draft))).status,503);assert.equal(queries.length,0);featureError=null;
 membershipError={message:'offline'};assert.equal((await route.GET(request('GET'))).status,503);membershipError=null;
 for(const body of ['{','null',{id,enabled:'yes'},{id,enabled:true,workspace_id:other},{...draft,id:'bad'},{...draft,action:'destroy'}]){
  queries=[];const method=body?.enabled!==undefined?'PATCH':'POST';assert.equal((await route[method](request(method,body))).status,400);assert.equal(queries.length,0);
 }
 queries=[];const sample=await route.POST(request('POST',{...draft,action:'preview'}));assert.equal(sample.status,200);assert.deepEqual([sample.body.preview.checked,sample.body.preview.matched,sample.body.preview.conflicts],[1,1,1]);assert(queries.every(q=>q.operation==='read'));assert(queries.every(q=>q.filters.some(([k,v])=>k==='workspace_id'&&v===workspace)));assert.equal(queries.find(q=>q.table==='transactions').limit,200);assert(!/amount|balance/.test(queries.find(q=>q.table==='transactions').columns));
 queries=[];assert.equal((await route.POST(request('POST',draft))).status,200);assert.equal(queries[0].patch.workspace_id,workspace);assert.equal(audit.at(-1).action,'ca_rule_created');
 queries=[];assert.equal((await route.PATCH(request('PATCH',{id,...draft}))).status,200);assert.deepEqual(queries[0].filters,[['id',id],['workspace_id',workspace]]);assert.equal(audit.at(-1).action,'ca_rule_updated');
 queries=[];assert.equal((await route.PATCH(request('PATCH',{id,enabled:false}))).status,200);assert.deepEqual(queries[0].patch,{enabled:false});
 queries=[];categoryFound=false;assert.equal((await route.PATCH(request('PATCH',{id,...draft,categoryId:other}))).status,400);assert.equal(queries.length,1);assert.equal(queries[0].categoryScope,'workspace_id.is.null,workspace_id.eq.'+workspace);categoryFound=true;
 queries=[];assert.equal((await route.DELETE(request('DELETE',undefined,'&id='+id))).status,200);assert.deepEqual(queries[0].filters,[['id',id],['workspace_id',workspace]]);assert.equal(audit.at(-1).action,'ca_rule_deleted');
 rowFound=false;assert.equal((await route.DELETE(request('DELETE',undefined,'&id='+id))).status,404);assert.equal((await route.PATCH(request('PATCH',{id,...draft}))).status,404);
 rowFound=true;
 // Personal route shares financial-rule validation, but never resolves a CA practice.
 const personalRequest=(method,body,path='')=>new Request(
  'https://example.test/api/personal/rules?workspaceId='+other+path,
  {method,...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}
 );
 queries=[];role='client';feature=false;
 assert.equal((await route.GET(personalRequest('GET'))).body.code,'plan_required');
 assert(queries.some(q=>q.table==='workspaces'&&q.filters.some(([k,v])=>k==='owner_id'&&v==='owner')));
 assert(queries.some(q=>q.table==='workspaces'&&q.filters.some(([k,v])=>k==='workspace_type'&&v==='personal')));
 assert(!queries.some(q=>q.table==='ca_rules'),'denied personal entitlement cannot read rules');
 feature=true;queries=[];
 assert.equal((await route.GET(personalRequest('GET'))).status,200);
 assert(queries.some(q=>q.table==='ca_rules'&&q.filters.some(([k,v])=>k==='workspace_id'&&v===workspace)));
 assert(!queries.some(q=>q.filters.some(([k,v])=>k==='workspace_id'&&v===other)),'CA-selected workspace is ignored');
 queries=[];assert.equal((await route.POST(personalRequest('POST',draft))).status,200);
 assert.equal(queries.find(q=>q.table==='ca_rules').patch.workspace_id,workspace);
 assert.equal(audit.at(-1).action,'personal_rule_created');
 queries=[];assert.equal((await route.PATCH(personalRequest('PATCH',{id,enabled:false}))).status,200);
 assert.equal(audit.at(-1).action,'personal_rule_toggled');
 queries=[];assert.equal((await route.DELETE(personalRequest('DELETE',undefined,'&id='+id))).status,200);
 assert.equal(audit.at(-1).action,'personal_rule_deleted');
 user=null;queries=[];assert.equal((await route.GET(personalRequest('GET'))).status,401);
 assert.equal(queries.length,0);
 user={id:'owner'};
 console.log('PASS CA and Personal rule create, preview, edit, toggle, delete, Unicode matching, conflict checks, plan/role rejection and workspace isolation');
})().catch(error=>{console.error(error);process.exitCode=1});
