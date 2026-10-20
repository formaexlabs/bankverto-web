const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const {randomUUID}=require('node:crypto');
const rows=new Map();
let user='11111111-1111-4111-8111-111111111111';
const s={auth:{getUser:async()=>({data:{user:user?{id:user}:null}})},from:()=>({
 insert:row=>({select:()=>({single:async()=>{
  const id=row.id||randomUUID();
  if(rows.has(id))return {data:null,error:{code:'23505'}};
  rows.set(id,{...row,id});return {data:{id},error:null};
 }})}),
 select:()=>{const filters={};const q={eq:(key,value)=>{filters[key]=value;return q},maybeSingle:async()=>{
  const row=rows.get(filters.id);return {data:row&&row.user_id===filters.user_id?row:null,error:null};
 }};return q},
})};
const mod=new Module('support-request-route',module);mod.paths=module.paths;
const original=mod.require.bind(mod);
mod.require=name=>name==='@/lib/supabase/server'?{createClient:async()=>s}:name==='next/server'?{NextResponse:{json:(body,init={})=>({body,status:init.status||200})}}:original(name);
mod._compile(ts.transpileModule(fs.readFileSync('app/api/support/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,'support-request-route');
const route=mod.exports;
const payload={kind:'support',message:'A synthetic request whose response may be lost.',requestId:'22222222-2222-4222-8222-222222222222'};
const request=body=>new Request('https://bankverto.invalid/api/support',{method:'POST',body:JSON.stringify(body)});
(async()=>{
 const first=await route.POST(request(payload));assert.equal(first.status,201);
 const replay=await route.POST(request(payload));assert.equal(replay.status,200);assert.equal(replay.body.id,first.body.id);
 assert.equal(rows.size,1,'lost-response retry must not create another ticket');
 const changed=await route.POST(request({...payload,message:'An unrelated replacement message.'}));
 assert.equal(changed.status,409);assert.equal(rows.get(first.body.id).message,payload.message,'a replay cannot overwrite recorded content');
 user='33333333-3333-4333-8333-333333333333';
 const denied=await route.POST(request(payload));assert.equal(denied.status,503);assert.equal(denied.body.id,undefined);
 assert(!JSON.stringify(denied.body).includes(payload.message),'another customer cannot recover a private receipt');
 user='11111111-1111-4111-8111-111111111111';
 const concurrent={...payload,requestId:'44444444-4444-4444-8444-444444444444'};
 const pair=await Promise.all([route.POST(request(concurrent)),route.POST(request(concurrent))]);
 assert.deepEqual(pair.map(r=>r.status).sort(),[200,201]);assert.equal(rows.size,2);
 assert.equal((await route.POST(request({...payload,requestId:'bad'}))).status,400);
 assert.equal((await route.POST(request({...payload,message:'short'}))).status,400);
 const legacy=await route.POST(request({kind:'support',message:'Legacy clients remain supported.'}));assert.equal(legacy.status,201);
 user=null;assert.equal((await route.POST(request(payload))).status,401);
 console.log('PASS support lost-response/concurrent retry recovery, unchanged receipts, participant isolation, validation and legacy compatibility');
})().catch(error=>{console.error(error);process.exitCode=1});
