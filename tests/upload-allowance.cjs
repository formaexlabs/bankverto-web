const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
function compile(file,mocks={}){
 const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;
 mod.require=name=>mocks[name]||require(name);
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return mod.exports;
}
const limits=compile('lib/upload-allowance.ts');
const workspaceId='00000000-0000-4000-8000-000000000001';
const sample={workspaceId,planName:'Plus',planCode:'personal_plus_annual',uploadLimit:20,uploadsUsed:17,uploadsRemaining:3};
assert.equal(limits.newUploadBatchLimit(sample),3);
assert.match(limits.uploadAllowanceLabel(sample),/Plus · 3 uploads remaining this month · 25 MB/);
assert.equal(limits.newUploadBatchLimit({...sample,uploadsRemaining:40}),30);
for(const value of [null,{}, {...sample,uploadsRemaining:null},{...sample,uploadLimit:undefined},{...sample,uploadsUsed:-1},{...sample,uploadsRemaining:20}])assert.equal(limits.parseUploadAllowance(value),null);
assert(limits.parseUploadAllowance({...sample,uploadLimit:null,uploadsRemaining:null}));
assert.match(limits.uploadAllowanceLabel({...sample,uploadLimit:null,uploadsRemaining:null}),/30 files per batch/);
(async()=>{
 let user={id:'owner'},payload=sample,rpcError=null,lookupError=null;
 const calls=[];
 const db={auth:{getUser:async()=>({data:{user}})},rpc:async(name,args)=>{if(name==='ensure_personal_workspace')return {data:workspaceId,error:lookupError};calls.push([name,args]);return {data:payload,error:rpcError}}};
 const api=compile('app/api/upload/allowance/route.ts',{'@/lib/supabase/server':{createClient:async()=>db},'@/lib/upload-allowance':limits,'next/server':{NextResponse:{json:(body,init)=>({body,...init})}}});
 const get=query=>api.GET(new Request('https://bankverto.test/api/upload/allowance'+query));
 let result=await get('');assert.equal(result.status,200);assert.deepEqual(result.body,sample);assert.match(result.headers['Cache-Control'],/no-store/);
 assert.deepEqual(calls[0],['get_statement_upload_allowance',{p_workspace_id:workspaceId}]);
 user=null;assert.equal((await get('')).status,401);assert.equal(calls.length,1);user={id:'owner'};
 assert.equal((await get('?scope=ca')).status,400);
 assert.equal((await get('?scope=other')).status,400);
 assert.equal((await get('?scope=ca&workspaceId=invalid')).status,400);
 rpcError={message:'workspace_access_denied'};assert.equal((await get('?scope=ca&workspaceId='+workspaceId)).status,403);
 rpcError=null;payload=null;assert.equal((await get('')).status,503);
 payload={...sample,uploadLimit:undefined};assert.equal((await get('')).status,503);
 payload={...sample,planCode:'ca_solo',planName:'Solo'};assert.equal((await get('?scope=ca&workspaceId='+workspaceId)).status,200);
 assert.equal((await get('')).status,403,'Personal requests cannot disclose a CA response');
 lookupError={message:'unavailable'};assert.equal((await get('')).status,503);
 console.log('PASS plan-aware labels, batch ceilings, authenticated workspace scoping and fail-closed allowance reads');
})().catch(error=>{console.error(error);process.exitCode=1});
