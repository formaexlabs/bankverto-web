// These fixtures exercise the legacy bridge with stubbed requests.
delete process.env.BANKVERTO_TRANSACTIONAL_MAIL_RUNTIME;
delete process.env.RESEND_API_KEY;
for (const key of ['URL', 'MODAL_KEY', 'MODAL_SECRET', 'SHARED_SECRET']) {
 delete process.env['BANKVERTO_SERVICES_' + key];
}
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const {createHash}=require('node:crypto');
const bridge=new Module('billing-readiness',module);
bridge._compile(ts.transpileModule(fs.readFileSync('lib/billing-readiness.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,'billing-readiness');

const tasks=[];
const claims=[], completions=[];
const outbox=new Module('transactional-outbox',module);
outbox.require=name=>{
 if(name==='server-only')return {};
 if(name==='../supabase/service-admin')return {createServiceAdmin:()=>({rpc:(procedure,args)=>({
  abortSignal:async ()=>{
   if(procedure==='claim_transactional_emails'){
    claims.push(args);
    return {data:[{id:'mail-1',lease_token:'lease-1',kind:'subscription',recipient:'fixture@example.test',
      plan_name:"Test <&>\"'"}],error:null};
   }
   assert.equal(procedure,'complete_transactional_email');
   completions.push(args);
   return {data:true,error:null};
  },
 })})};
 throw Error('Unexpected import '+name);
};
outbox._compile(ts.transpileModule(fs.readFileSync('lib/email/transactional-outbox.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,'transactional-outbox');
const m=new Module('lib/transactional-mail.ts',module);
m.require=name=>{
 if(name==='@/lib/billing-readiness')return bridge.exports;
 if(name==='@/lib/email/transactional-outbox')return outbox.exports;
 if(name==='server-only')return {};
 if(name==='next/server')return {after:fn=>tasks.push(fn)};
 throw Error('Unexpected import '+name);
};
m._compile(ts.transpileModule(fs.readFileSync('lib/transactional-mail.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,'lib/transactional-mail.ts');
(async()=>{
 const saved={fetch:global.fetch,url:process.env.BANKVERTO_SERVICES_URL,secret:process.env.BANKVERTO_SERVICES_SHARED_SECRET};
 try{
  process.env.BANKVERTO_SERVICES_MODAL_KEY='synthetic-key';
  process.env.BANKVERTO_SERVICES_MODAL_SECRET='synthetic-secret';
  process.env.BANKVERTO_SERVICES_URL='https://processing-fixture.modal.run/';
  process.env.BANKVERTO_SERVICES_SHARED_SECRET='synthetic-only';
  let seen=[];
  global.fetch=async(url,init)=>{seen.push({url,init});throw Error('provider outage')};
  m.exports.scheduleTransactionalMail('verified-user');
  assert.equal(seen.length,0,'Authentication response does not wait for delivery');
  await tasks.shift()();
  assert.equal(seen[0].url,'https://processing-fixture.modal.run/v1/internal/transactional-emails');
  assert.equal(seen[0].init.headers.Authorization,'Bearer synthetic-only');
  assert.deepEqual(JSON.parse(seen[0].init.body),{user_id:'verified-user'});
  assert.equal(seen[0].init.cache,'no-store');
  assert(seen[0].init.signal instanceof AbortSignal);
  delete process.env.BANKVERTO_SERVICES_SHARED_SECRET;
  m.exports.scheduleTransactionalMail();await tasks.shift()();
  assert.equal(seen.length,1,'Missing credentials never cause an unauthenticated dispatch');
  process.env.BANKVERTO_TRANSACTIONAL_MAIL_RUNTIME='vercel';
  process.env.RESEND_API_KEY='synthetic-resend-key';
  global.fetch=async(url,init)=>{
   assert.equal(url,'https://api.resend.com/emails');
   assert.equal(init.headers['Idempotency-Key'],'bankverto/mail-1');
   const payload=JSON.parse(init.body);
   assert.equal(payload.from,'Bankverto <noreply@bankverto.com>');
   assert.deepEqual(payload.to,['fixture@example.test']);
   // Same payload as the former sender for pending idempotent deliveries.
   const digest=value=>createHash('sha256').update(value).digest('hex');
   assert.equal(digest(payload.text),'68981a837e50062954ced06caa0bc866b98dbb739c39516377663700cf079308');
   assert.equal(digest(payload.html),'509fba2bb4ce95eaf2ebebb555c544a98b957c51ab96a572b894d7b5661d25bb');
   return Response.json({id:'resend-id'});
  };
  m.exports.scheduleTransactionalMail('verified-user');await tasks.shift()();
  assert.deepEqual(claims,[{p_user_id:'verified-user'}]);
  assert.deepEqual(completions,[{p_id:'mail-1',p_lease:'lease-1',p_provider_id:'resend-id'}]);
  global.fetch=async()=>Response.json({error:'outage'},{status:503});
  m.exports.scheduleTransactionalMail();await tasks.shift()();
  assert.deepEqual(claims[1],{p_user_id:null},'The sweep claims all pending notifications');
  assert.equal(completions.length,1,'Provider failure leaves the lease for retry');
  console.log('PASS deferred notification dispatch, trusted credentials, scope, timeout and failure isolation');
 }finally{
  global.fetch=saved.fetch;
  for(const [key,value] of [['BANKVERTO_SERVICES_URL',saved.url],['BANKVERTO_SERVICES_SHARED_SECRET',saved.secret]]){
   if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
 }
})().catch(error=>{console.error(error);process.exitCode=1});
