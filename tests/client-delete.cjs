const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const workspace='11111111-1111-4111-8111-111111111111';
const clientId='22222222-2222-4222-8222-222222222222';
function compile(path,overrides={}){
 const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 const mod=new Module(path,module);mod.filename=path;mod.paths=module.paths;
 const original=mod.require.bind(mod);mod.require=name=>overrides[name]||original(name);
 mod._compile(code,path);return mod.exports;
}
const {requestedCAWorkspace}=compile('lib/ca-workspace-request.ts');
async function scenario({signedIn=true,role='admin',requested=workspace,manager=true,rpcError=false,body={clientId},databaseError=null,recordWorkspace=workspace,exists=true}={}){
 const filters=[],events=[];let queries=0;
 const s={auth:{getUser:async()=>({data:{user:signedIn?{id:'manager'}:null}})},
  rpc:async name=>name==='get_user_ca_workspaces'?{data:[{workspace_id:workspace,role}],error:null}:{data:manager,error:rpcError?{message:'private error'}:null},
  from(table){assert.equal(table,'ca_clients');queries++;const q={delete(){return q},eq(key,value){filters.push([key,value]);return q},select(){return q},maybeSingle:async()=>({data:exists&&filters.some(([k,v])=>k==='workspace_id'&&v===recordWorkspace)?{id:clientId}:null,error:databaseError})};return q;}
 };
 const {DELETE}=compile('app/api/ca/clients/route.ts',{
  '@/lib/ca-workspace-request':{requestedCAWorkspace},
  '@/lib/supabase/server':{createClient:async()=>s},
  '@/lib/audit':{recordAudit:async(_s,event)=>events.push(event)},
 });
 const request=new Request('https://bankverto.test/api/ca/clients'+(requested?'?workspaceId='+requested:''),{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const response=await DELETE(request);return {status:response.status,data:await response.json(),queries,filters,events};
}
(async()=>{
 const success=await scenario();assert.equal(success.status,200);assert.equal(success.data.deleted,true);
 assert.deepEqual(success.filters,[['workspace_id',workspace],['id',clientId]]);
 assert.equal(success.events[0].action,'client_deleted');assert.equal(success.events[0].workspaceId,workspace);
 const repeat=await scenario({exists:false});assert.equal(repeat.status,200);assert.equal(repeat.data.alreadyDeleted,true);assert.equal(repeat.events.length,0);
 const foreign=await scenario({recordWorkspace:'foreign'});assert.equal(foreign.data.alreadyDeleted,true);assert.equal(foreign.events.length,0);
 for(const [options,status] of [[{signedIn:false},401],[{role:'client'},403],[{requested:'unknown'},404],[{requested:''},400],[{manager:false},403],[{rpcError:true},403],[{body:{clientId:'bad'}},400]]){
  const denied=await scenario(options);assert.equal(denied.status,status);assert.equal(denied.queries,0);assert.equal(denied.events.length,0);
 }
 const linked=await scenario({databaseError:{code:'23503',message:'client_documents_client_id_fkey private details'}});assert.equal(linked.status,409);assert.match(linked.data.error,/still has statements/);assert.doesNotMatch(linked.data.error,/private details|fkey/);assert.equal(linked.events.length,0);
 const portal=await scenario({databaseError:{code:'23503',message:'workspace_members_client_fk'}});assert.equal(portal.status,409);assert.match(portal.data.error,/portal access/);
 const failure=await scenario({databaseError:{code:'other',message:'secret database detail'}});assert.equal(failure.status,500);assert.doesNotMatch(failure.data.error,/secret/);
 console.log('PASS client deletion authorization, explicit workspace scope, idempotency, dependency protection and safe errors');
})().catch(error=>{console.error(error);process.exitCode=1});
