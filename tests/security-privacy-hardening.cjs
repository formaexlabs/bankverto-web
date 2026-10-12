const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');

const read=path=>fs.readFileSync(path,'utf8');
const headers=read('next.config.ts');
for(const header of [
 'Referrer-Policy", value: "no-referrer"',
 'Strict-Transport-Security", value: "max-age=31536000"',
 `Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'"`,
 'X-Content-Type-Options", value: "nosniff"',
 'X-Frame-Options", value: "DENY"',
 'Cross-Origin-Opener-Policy", value: "same-origin"',
]) assert(headers.includes(header),'missing defensive browser header: '+header);

const deployed=JSON.parse(read('vercel.json'));
const deployedHeaders=deployed.headers.find(rule=>rule.source==='/(.*)')?.headers||[];
const headerValue=name=>deployedHeaders.find(header=>header.key===name)?.value;
assert.equal(headerValue('Referrer-Policy'),'no-referrer',
 'production Vercel headers must not override the privacy-preserving referrer policy');
assert.equal(headerValue('Content-Security-Policy'),
 "base-uri 'self'; object-src 'none'; frame-ancestors 'none'",
 'deployed CSP must match the source security policy');
assert.equal(headerValue('X-Frame-Options'),'DENY');
assert(headerValue('Strict-Transport-Security')?.startsWith('max-age=31536000'),
 'production HSTS must remain enabled');

const cookie=read('lib/supabase/cookie-options.ts');
assert(cookie.includes('30*24*60*60')&&!cookie.includes('400*24*60*60'),
 'browser session cookies must not persist for over a year');
const session=read('app/settings/SettingsClient.tsx');
assert(session.includes('signOut({scope})')&&session.includes("signOut('global')"),
 'users need a reliable global refresh-session revocation action');
assert(session.includes('globalSignOutPending')&&session.includes('Confirm sign out everywhere'),
 'revoking other devices requires a separate explicit confirmation');
assert(session.includes("signOut('local')"),'normal sign-out remains scoped to this device');

const processing=read('app/api/process/route.ts');
assert(!processing.includes('dispatchTokenError.message')&&!processing.includes('queueError.message'),
 'never put raw infrastructure exception messages in processing logs');
assert(processing.includes('prepare_processing_dispatch')&&processing.includes('processingTopic'),
 'idempotent processing dispatch and authorization remain enforced');
const audit=read('lib/audit.ts');
assert(!audit.includes('error.message'),'audit-write errors must not put untrusted provider/database details in logs');
assert(read('app/api/transactions/[id]/route.ts').includes('await recordAudit(supabase,'),
 'transaction mutation must await its audit attempt before Vercel completes the response');


function compile(path,overrides={}){
 const mod=new Module(path,module); mod.filename=path; mod.paths=module.paths;
 const original=mod.require.bind(mod);
 mod.require=name=>overrides[name]||original(name);
 mod._compile(ts.transpileModule(read(path),{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
 }}).outputText,path);
 return mod.exports;
}
const terms=compile('lib/legal-policy.ts');
let signups=[];
const db={auth:{signUp:async input=>{
 signups.push(input);
 return {data:{session:null},error:null};
}}};
const route=compile('app/api/auth/signup/route.ts',{
 'next/server':{NextResponse:{json:(value,init={})=>({value,status:init.status||200})}},
 '@/lib/supabase/server':{createClient:async()=>db},
 '@/lib/legal-policy':terms,
});
const prior=process.env.NEXT_PUBLIC_APP_URL;
process.env.NEXT_PUBLIC_APP_URL='https://bankverto.vercel.app';
(async()=>{
 const input={email:'security-test@example.test',password:'not-a-real-password',
  acceptTerms:true,confirmAdult:true,termsVersion:terms.TERMS_VERSION,privacyVersion:terms.PRIVACY_VERSION};
 const hostile=new Request('https://evil.example/api/auth/signup',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),
 });
 assert.equal((await route.POST(hostile)).status,200);
 assert.equal(signups.length,1);
 assert.equal(signups[0].options.emailRedirectTo,
  'https://bankverto.vercel.app/auth/callback?next=/workspaces',
  'confirmation links must derive from the configured trusted app origin, never Host');
 assert.deepEqual(signups[0].options.data,{
  terms_accepted:true,terms_version:terms.TERMS_VERSION,
  privacy_version:terms.PRIVACY_VERSION,adult_confirmed:true,
 });
 console.log('PASS privacy headers, 30-day cookie cap, global sign-out, sanitized logs, and trusted signup redirects');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
 if(prior===undefined)delete process.env.NEXT_PUBLIC_APP_URL;
 else process.env.NEXT_PUBLIC_APP_URL=prior;
});
