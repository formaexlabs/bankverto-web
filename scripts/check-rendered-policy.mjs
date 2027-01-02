// Run after next build. No login, payment, private file or provider mutation.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {PRODUCTION_SUPABASE_URL} from '../config/production.mjs';

const reservation=createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');
const port=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));
const database=process.env.NEXT_PUBLIC_SUPABASE_URL||PRODUCTION_SUPABASE_URL;
const storage=new URL(database);if(storage.hostname.endsWith('.supabase.co'))storage.hostname=storage.hostname.replace('.supabase.co','.storage.supabase.co');
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{
 stdio:['ignore','pipe','pipe'],env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:database,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||'ci-placeholder'},
});
try{
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('server_start_timeout')),15000);
  child.once('error',()=>{clearTimeout(timer);reject(Error('server_start_failed'))});
  child.once('exit',()=>{clearTimeout(timer);reject(Error('server_exited_before_ready'))});
  child.stdout.on('data',data=>{if(String(data).includes('Ready in')){clearTimeout(timer);resolve()}});
 });
 const nonces=new Set();let responses=0;
 // Protected/auth routes must retain strict per-request nonce CSP and private no-store caching.
 for(const path of ['/login']){
  const response=await fetch('http://127.0.0.1:'+port+path,{headers:{'x-nonce':'attacker-supplied-nonce','Content-Security-Policy':"script-src 'unsafe-inline'"},signal:AbortSignal.timeout(30000)});
  assert.equal(response.status,200,path);
  const policy=response.headers.get('Content-Security-Policy')||'';
  const nonce=/nonce-([^']+)/.exec(policy)?.[1];assert(nonce&&!nonces.has(nonce));nonces.add(nonce);
  assert(!policy.includes('attacker-supplied-nonce'));assert(policy.includes(storage.origin));
  assert(response.headers.get('Cache-Control')?.includes('no-store'));
  assert(response.headers.get('Strict-Transport-Security')?.includes('includeSubDomains'));
  const html=await response.text(),scripts=html.match(/<script[^>]*>/g)||[];
  assert(scripts.length>0&&scripts.every(tag=>tag.includes('nonce="'+nonce+'"')),path+' scripts/JSON-LD must match the response nonce');
  responses++;
 }
 // Static/cacheable public routes use non-nonce CSP and public CDN caching.
 for(const path of ['/','/pricing','/personal','/ca','/security','/privacy','/terms']){
  const response=await fetch('http://127.0.0.1:'+port+path,{headers:{'x-nonce':'attacker-supplied-nonce','Content-Security-Policy':"script-src 'unsafe-eval'"},signal:AbortSignal.timeout(30000)});
  assert.equal(response.status,200,path);
  const policy=response.headers.get('Content-Security-Policy')||'';
  assert(!policy.includes('attacker-supplied-nonce'),path+' must ignore attacker-supplied nonce');
  assert(!policy.includes('nonce-'),path+' public route must use non-nonce CSP');
  assert(!policy.includes('strict-dynamic'),path+' public route must not emit strict-dynamic without nonce');
  assert(!policy.includes('unsafe-eval'),path+' public route must not allow unsafe-eval');
  assert(policy.includes("script-src 'self' 'unsafe-inline'"),path+' public route must allow self/unsafe-inline for static Next.js scripts');
  assert(policy.includes(storage.origin),path+' must include storage origin');
  const cacheControl=response.headers.get('Cache-Control')||'';
  const expectedCache=path==='/pricing'?'s-maxage=300, stale-while-revalidate=3600':'s-maxage=3600, stale-while-revalidate=86400';
  assert(cacheControl.includes('public')&&cacheControl.includes(expectedCache),path+' public route must emit expected cache TTL ('+expectedCache+')');
  assert(response.headers.get('Strict-Transport-Security')?.includes('includeSubDomains'));
  await response.text();
  responses++;
 }
 console.log('PASS '+responses+' rendered production responses: nonce CSP on /login, non-nonce cacheable CSP on 7 public routes, storage origin and HSTS');
}finally{
 if(child.exitCode===null){const stop=setTimeout(()=>child.kill('SIGKILL'),3000);child.kill('SIGTERM');await once(child,'exit');clearTimeout(stop)}
}
