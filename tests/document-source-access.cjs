const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module');
function compile(file,overrides){const m=new Module(file,module);m.filename=file;m.paths=module.paths;const req=m.require.bind(m);m.require=n=>overrides[n]||req(n);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports}
const ID='11111111-1111-4111-8111-111111111111',WS='22222222-2222-4222-8222-222222222222',USER='33333333-3333-4333-8333-333333333333';
function scenario({user=USER,doc={workspace_id:WS,storage_path:'u/file.pdf',mime_type:'application/pdf',original_filename:'a.pdf',status:'failed',source_deleted_at:null},workspace={workspace_type:'personal',owner_id:USER},memberships=[],admin=false,rpcError=false}={}){
 const calls={signed:0,workspaceFilter:null};
 const chain=(table)=>{const filters={};const q={select(){return q},eq(k,v){filters[k]=v;if(table==='documents'&&k==='workspace_id')calls.workspaceFilter=v;return q},maybeSingle:async()=>({data:table==='documents'?(filters.workspace_id&&filters.workspace_id!==doc?.workspace_id?null:doc):workspace,error:null})};return q};
 const supabase={auth:{getUser:async()=>({data:{user:user?{id:user}:null}})},from:chain,
  rpc:async(name)=>rpcError?{data:null,error:{message:'x'}}:name==='get_user_ca_workspaces'?{data:memberships,error:null}:{data:admin,error:null},
  storage:{from:()=>({createSignedUrl:async()=>{calls.signed++;return {data:{signedUrl:'https://signed.example/x'},error:null}}})}};
 const route=compile('app/api/documents/[id]/source/route.ts',{'next/server':{NextResponse:{json:(body,init)=>({body,status:init&&init.status||200})}},'@/lib/supabase/server':{createClient:async()=>supabase}});
 return {calls,get:(id=ID,query='')=>route.GET({url:'https://x.example/api/documents/'+id+'/source'+query},{params:Promise.resolve({id})})};
}
(async()=>{
 let t=scenario({user:null});assert.equal((await t.get()).status,401);
 t=scenario();assert.equal((await t.get('not-a-uuid')).status,404);assert.equal(t.calls.signed,0);
 t=scenario({doc:null});assert.equal((await t.get()).status,404);
 t=scenario();let r=await t.get();assert.equal(r.status,200);assert.equal(r.body.url,'https://signed.example/x');
 t=scenario({workspace:{workspace_type:'personal',owner_id:'44444444-4444-4444-8444-444444444444'}});r=await t.get();assert.equal(r.status,403);assert.equal(t.calls.signed,0,'no signed URL for a workspace the caller does not own');
 t=scenario();r=await t.get(ID,'?workspaceId=55555555-5555-4555-8555-555555555555');assert.equal(r.status,404,'a mismatched workspace filter finds nothing');assert.equal(t.calls.signed,0);
 t=scenario({workspace:{workspace_type:'ca',owner_id:'x'}});r=await t.get();assert.equal(r.status,403);assert.equal(t.calls.signed,0,'CA statements require workspace membership');
 t=scenario({workspace:{workspace_type:'ca',owner_id:'x'},memberships:[{workspace_id:'66666666-6666-4666-8666-666666666666'}]});assert.equal((await t.get()).status,403,'membership of another workspace is not enough');
 t=scenario({workspace:{workspace_type:'ca',owner_id:'x'},memberships:[{workspace_id:WS,role:'member'}]});assert.equal((await t.get()).status,200);
 t=scenario({workspace:{workspace_type:'ca',owner_id:'x'},admin:true});assert.equal((await t.get()).status,200,'the platform admin keeps access');
 t=scenario({workspace:{workspace_type:'ca',owner_id:'x'},rpcError:true});r=await t.get();assert.equal(r.status,503);assert.equal(t.calls.signed,0,'authorization failure never signs');
 t=scenario({workspace:{workspace_type:'team',owner_id:USER}});assert.equal((await t.get()).status,403,'unknown workspace types are denied');
 t=scenario({doc:{workspace_id:WS,storage_path:'p',mime_type:'application/pdf',original_filename:'a.pdf',status:'completed',source_deleted_at:null}});r=await t.get();assert.equal(r.status,410);assert.equal(t.calls.signed,0);
 console.log('PASS source download enforces owner/member checks in application code before signing');
})().catch(e=>{console.error(e);process.exitCode=1});
