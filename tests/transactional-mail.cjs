const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const {createHash}=require('node:crypto');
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
 if(name==='@/lib/email/transactional-outbox')return outbox.exports;
 if(name==='server-only')return {};
 if(name==='next/server')return {after:fn=>tasks.push(fn)};
 throw Error('Unexpected import '+name);
};
m._compile(ts.transpileModule(fs.readFileSync('lib/transactional-mail.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,'lib/transactional-mail.ts');
(async()=>{
 const saved={fetch:global.fetch,resend:process.env.RESEND_API_KEY};
 try{
  process.env.RESEND_API_KEY='synthetic-resend-key';
  global.fetch=async(url,init)=>{
   assert.equal(url,'https://api.resend.com/emails');
   assert.equal(init.headers['Idempotency-Key'],'bankverto/mail-1');
   const payload=JSON.parse(init.body);
   assert.equal(payload.from,'Bankverto <noreply@bankverto.com>');
   assert.deepEqual(payload.to,['fixture@example.test']);
   // Pinned deterministic payload hashes for the branded transactional template.
   const digest=value=>createHash('sha256').update(value).digest('hex');
   assert.equal(payload.text.includes('/contact'),false,'plain text must not link to retired /contact route');
   assert.equal(payload.html.includes('/contact'),false,'HTML must not link to retired /contact route');
   assert.equal(payload.text.includes('support@bankverto.com'),true,'plain text must include support@bankverto.com');
   assert.equal(payload.html.includes('mailto:support@bankverto.com'),true,'HTML must include mailto:support@bankverto.com');
   assert.equal(digest(payload.text),'d88973d1f32823309c799da260b940d1aca2cbe555ea21d95bac467dde8eb06c');
   assert.equal(digest(payload.html),'622975ddec973531c6ae30d2ceb2ffdd3c8212ffd5ff1e1225dd2f55f2b54c6f');
   return Response.json({id:'resend-id'});
  };
  m.exports.scheduleTransactionalMail('verified-user');
  assert.equal(claims.length,0,'Authentication response does not wait for delivery');
  await tasks.shift()();
  assert.deepEqual(claims,[{p_user_id:'verified-user'}]);
  assert.deepEqual(completions,[{p_id:'mail-1',p_lease:'lease-1',p_provider_id:'resend-id'}]);
  global.fetch=async()=>Response.json({error:'outage'},{status:503});
  m.exports.scheduleTransactionalMail();await tasks.shift()();
  assert.deepEqual(claims[1],{p_user_id:null},'The sweep claims all pending notifications');
  assert.equal(completions.length,1,'Provider failure leaves the lease for retry');
  console.log('PASS deferred notification dispatch, trusted credentials, scope, timeout and failure isolation');
 }finally{
  global.fetch=saved.fetch;
  if(saved.resend===undefined)delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY=saved.resend;
 }
})().catch(error=>{console.error(error);process.exitCode=1});
