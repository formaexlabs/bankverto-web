const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const {createHash}=require('node:crypto');
const tasks=[];
const claims=[], completions=[], updates=[];
let updateError=null;
const makeQuery=(table,payload)=>{
 const filters=[];
 const q={
  eq:(col,val)=>{filters.push(['eq',col,val]);return q;},
  is:(col,val)=>{filters.push(['is',col,val]);return q;},
  or:(expr)=>{filters.push(['or',expr]);return q;},
  abortSignal:async()=>{updates.push({table,payload,filters});return {error:updateError};},
 };
 return q;
};
const outbox=new Module('transactional-outbox',module);
outbox.require=name=>{
 if(name==='server-only')return {};
 if(name==='../supabase/service-admin')return {createServiceAdmin:()=>({
  from:(table)=>({update:(payload)=>makeQuery(table,payload)}),
  rpc:(procedure,args)=>({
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
  }),
 })};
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
  assert.deepEqual(updates.at(-1).payload,{last_error_status:503,last_error_class:'provider_5xx'});

  // Simulated Resend 422 containing a fake email must store ONLY non-PII status & class
  const fakeEmail='pii-leak-check@example.invalid';
  global.fetch=async()=>Response.json({message:`Invalid recipient ${fakeEmail}`},{status:422});
  await outbox.exports.drainTransactionalOutbox('verified-user');
  const u422=updates.at(-1);
  assert.equal(u422.table,'transactional_emails');
  assert.deepEqual(u422.payload,{last_error_status:422,last_error_class:'provider_4xx'});
  assert.equal(JSON.stringify(u422.payload).includes(fakeEmail),false,'DB payload must not contain email address');
  assert.equal(JSON.stringify(u422.payload).includes('Invalid recipient'),false,'DB payload must not contain raw body');

  // 429 -> provider_429
  global.fetch=async()=>Response.json({message:'rate limited'},{status:429});
  await outbox.exports.drainTransactionalOutbox('verified-user');
  assert.deepEqual(updates.at(-1).payload,{last_error_status:429,last_error_class:'provider_429'});

  // 500 -> provider_5xx
  global.fetch=async()=>Response.json({message:'server error'},{status:500});
  await outbox.exports.drainTransactionalOutbox('verified-user');
  assert.deepEqual(updates.at(-1).payload,{last_error_status:500,last_error_class:'provider_5xx'});

  // Abort / timeout -> timeout
  global.fetch=async()=>{const err=new Error('timed out');err.name='TimeoutError';throw err;};
  await outbox.exports.drainTransactionalOutbox('verified-user');
  assert.deepEqual(updates.at(-1).payload,{last_error_status:null,last_error_class:'timeout'});

  // Missing API key -> missing_api_key on pending non-leased rows only (still throws transactional_email_unavailable)
  delete process.env.RESEND_API_KEY;
  await assert.rejects(()=>outbox.exports.drainTransactionalOutbox('verified-user'),/transactional_email_unavailable/);
  const mk=updates.at(-1);
  assert.deepEqual(mk.payload,{last_error_status:null,last_error_class:'missing_api_key'});
  assert.deepEqual(mk.filters[0],['is','sent_at',null]);
  assert.equal(mk.filters[1][0],'or');
  assert.match(mk.filters[1][1],/^lease_until\.is\.null,lease_until\.lt\./);
  assert.deepEqual(mk.filters[2],['eq','user_id','verified-user']);
  process.env.RESEND_API_KEY='synthetic-resend-key';

  // Out-of-range non-ok HTTP status coerces last_error_status to null
  global.fetch=async()=>({ok:false,status:999,json:async()=>({})});
  await outbox.exports.drainTransactionalOutbox('verified-user');
  assert.deepEqual(updates.at(-1).payload,{last_error_status:null,last_error_class:'unknown_error'});

  // Successful retry clears both columns to null
  global.fetch=async()=>Response.json({id:'resend-id-retry'});
  await outbox.exports.drainTransactionalOutbox('verified-user');
  assert.deepEqual(updates.at(-1).payload,{last_error_status:null,last_error_class:null});
  assert.equal(completions.length,2,'Successful retry completes outbox row');

  // Missing-column (42703 / PGRST204) fallback preserves send/retry state cleanly
  for(const code of ['42703','PGRST204']){
   updateError={code,message:'column does not exist'};
   const prevCompletions=completions.length;
   global.fetch=async()=>Response.json({id:`resend-id-${code}`});
   await outbox.exports.drainTransactionalOutbox('verified-user');
   assert.equal(completions.length,prevCompletions+1,`Send must still succeed on ${code}`);
   global.fetch=async()=>Response.json({message:'retry later'},{status:503});
   await outbox.exports.drainTransactionalOutbox('verified-user');
   assert.equal(completions.length,prevCompletions+1,`Retry state must stay intact on ${code}`);
  }
  updateError=null;

  console.log('PASS deferred notification dispatch, trusted credentials, scope, timeout, non-PII error tracking and fallback isolation');
 }finally{
  global.fetch=saved.fetch;
  if(saved.resend===undefined)delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY=saved.resend;
 }
})().catch(error=>{console.error(error);process.exitCode=1});
