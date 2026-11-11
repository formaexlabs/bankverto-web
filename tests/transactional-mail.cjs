// These fixtures exercise the legacy bridge with stubbed requests.
for (const key of ['URL', 'MODAL_KEY', 'MODAL_SECRET', 'SHARED_SECRET']) {
 delete process.env['BANKVERTO_SERVICES_' + key];
}
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const bridge=new Module('billing-readiness',module);
bridge._compile(ts.transpileModule(fs.readFileSync('lib/billing-readiness.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,'billing-readiness');

const tasks=[];
const m=new Module('lib/transactional-mail.ts',module);
m.require=name=>{
 if(name==='@/lib/billing-readiness')return bridge.exports;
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
  console.log('PASS deferred notification dispatch, trusted credentials, scope, timeout and failure isolation');
 }finally{
  global.fetch=saved.fetch;
  for(const [key,value] of [['BANKVERTO_SERVICES_URL',saved.url],['BANKVERTO_SERVICES_SHARED_SECRET',saved.secret]]){
   if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
 }
})().catch(error=>{console.error(error);process.exitCode=1});
