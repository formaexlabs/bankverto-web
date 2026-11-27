const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');

const routeFile='app/api/ca/reconciliation/route.ts';
const pageFile='app/(app)/ca/reconciliation/ReconciliationView.tsx';
for(const path of [routeFile,pageFile]){
 const source=ts.createSourceFile(path,fs.readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(source.parseDiagnostics.length,0,
  path+' TSX parser errors: '+source.parseDiagnostics.map(item=>item.messageText).join('; '));
}
const page=fs.readFileSync(pageFile,'utf8');
assert(page.includes('params.set("page",String(page))'),'The CA review UI must request its selected page');
assert(page.includes('RECON_PAGE_SIZE=100'),'The page size must be shared by navigation and server results');
assert(page.includes('data.total')&&page.includes('data.page!==page')&&page.includes('data.pageSize!==RECON_PAGE_SIZE')&&page.includes('data.items.length!==Math.min(RECON_PAGE_SIZE,Math.max(0,data.total-(page-1)*RECON_PAGE_SIZE))'),
 'Do not mark a partial or malformed queue response as verified');
assert(page.includes('Page {page} of {maxPage}'),'The review UI must show the total number of pages');
assert(page.includes('aria-label="Reconciliation pages"'),'Pagination must have a navigable landmark');
assert(page.includes('setPage(1);setFilter(value)'),'Switching a status filter resets pagination');
assert(page.includes('queueReady?total??"—"'),'The queue count must report the full total, not only visible items');
assert(!page.includes('queueReady?items.length'),'Visible subset must never be shown as complete queue total');

const route=fs.readFileSync(routeFile,'utf8');
assert(!route.includes('.limit(500)'),'A fixed first-page cap must not conceal older exceptions');
function compile(mocks){
 const mod=new Module(routeFile,module);mod.filename=routeFile;mod.paths=module.paths;
 const original=mod.require.bind(mod);
 mod.require=name=>Object.hasOwn(mocks,name)?mocks[name]:original(name);
 mod._compile(ts.transpileModule(route,{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
 }}).outputText,routeFile);
 return mod.exports;
}

async function scenario({page=null,roles=[{workspace_id:'w1',role:'admin'}],total=580,countNull=false,dbError=null,authenticated=true}={}){
 const calls={filters:[],orders:[],range:null,select:null};
 const query={
  select(fields,options){calls.select={fields,options};return this},
  eq(key,value){calls.filters.push([key,value]);return this},
  order(key,options){calls.orders.push([key,options]);return this},
  range(from,to){
   calls.range=[from,to];
   return Promise.resolve({
    data:Array.from({length:Math.min(to-from+1,Math.max(0,total-from))},(_,i)=>({id:String(from+i)})),
    count:countNull?null:total,error:dbError,
   });
  },
 };
 const supabase={
  auth:{getUser:async()=>({data:{user:authenticated?{id:'u1'}:null}})},
  rpc:async name=>name==='get_user_ca_workspaces'?{data:roles}:{data:[]},
  from:table=>{assert.equal(table,'ca_reconciliation_items');return query},
 };
 const mocks={
  'next/server':{NextResponse:{json:(data,opts={})=>Response.json(data,{status:opts.status??200})}},
  '@/lib/supabase/server':{createClient:async()=>supabase},
  '@/lib/ca-workspace-request':{requestedCAWorkspace:request=>new URL(request.url).searchParams.get('workspaceId')},
  '@/lib/audit':{recordAudit:async()=>{}},
  '@/lib/request-validation':{reconciliationUpdate:()=>null},
 };
 const {GET}=compile(mocks);
 const url=new URL('https://bankverto.test/api/ca/reconciliation?workspaceId=w1&status=open');
 if(page!==null)url.searchParams.set('page',page);
 const response=await GET(new Request(url,{method:'GET'}));
 return {status:response.status,body:await response.json(),calls};
}
(async()=>{
 const first=await scenario();
 assert.equal(first.status,200);assert.equal(first.body.total,580);
 assert.equal(first.body.items.length,100);assert.equal(first.body.page,1);
 assert.equal(first.body.pageSize,100);assert.deepEqual(first.calls.range,[0,99]);
 const last=await scenario({page:'6'});assert.equal(last.status,200);
 assert.deepEqual(last.calls.range,[500,599]);assert.equal(last.body.items.length,80);
 assert(last.calls.filters.some(([k,v])=>k==='workspace_id'&&v==='w1'));
 assert(last.calls.filters.some(([k,v])=>k==='status'&&v==='open'));
 assert.deepEqual(last.calls.orders.map(([key])=>key),['created_at','id'],
  'Stable order prevents missing rows when created_at ties');
 assert.equal(last.calls.select.options.count,'exact');
 for(const page of ['0','-1','foo','1abc','10000']){
  const invalid=await scenario({page});assert.equal(invalid.status,400);
  assert.equal(invalid.calls.range,null,'Invalid page must not run a database query');
 }
 assert.equal((await scenario({authenticated:false})).status,403);
 assert.equal((await scenario({roles:[{workspace_id:'w1',role:'client'}]})).status,403);
 assert.equal((await scenario({countNull:true})).status,503);
 assert.equal((await scenario({total:-1})).status,503,'negative totals cannot paginate');
 assert.equal((await scenario({total:1.5})).status,503,'fractional totals cannot paginate');
 const failed=await scenario({dbError:{message:'private database error'}});
 assert.equal(failed.status,503);
 assert.doesNotMatch(JSON.stringify(failed.body),/private database error/);
 const beyond=await scenario({page:'8'});assert.equal(beyond.status,200);
 assert.equal(beyond.body.items.length,0);assert.equal(beyond.body.total,580);
 console.log('PASS complete CA reconciliation pagination, exact totals, stable order, workspace/role scope and fail-closed boundaries');
})().catch(error=>{console.error(error);process.exitCode=1});
