// Run against a local production build using only synthetic placeholders.
// No real project key, provider credential, or external network service.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
const reservation=createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');
const port=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));
const base='http://127.0.0.1:'+port;
const env={...process.env,NEXT_PUBLIC_SUPABASE_URL:'https://synthetic.invalid',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-placeholder',BANKVERTO_ANONYMOUS_PREVIEW_ENABLED:'0'};
for(const key of Object.keys(env))if(key.startsWith('BANKVERTO_PREVIEW_')||key.startsWith('BANKVERTO_VISION_')||key.startsWith('BANKVERTO_DESCRIPTION_')||key==='SUPABASE_SERVICE_ROLE_KEY'||key==='BANKVERTO_DESIGN_PREVIEW')delete env[key];
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env,stdio:['ignore','pipe','pipe']});
try{
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('server_start_timeout')),15000);
  child.once('error',()=>{clearTimeout(timer);reject(Error('server_start_failed'))});
  child.once('exit',()=>{clearTimeout(timer);reject(Error('server_exited_before_ready'))});
  child.stdout.on('data',data=>{if(String(data).includes('Ready in')){clearTimeout(timer);resolve()}});
 });
 for(const [path,method] of [['/try-converter','GET'],['/try-converter/upload','GET'],['/api/anonymous-preview/verify','POST'],['/try-converter/upload/convert','POST']]){
  const response=await fetch(base+path,{method,redirect:'manual',headers:{origin:base,'sec-fetch-site':'same-origin'},signal:AbortSignal.timeout(20000)});
  assert.equal(response.status,404,path);
  assert.match(response.headers.get('cache-control'),/no-store/);assert.match(response.headers.get('x-robots-tag'),/noindex/);
  assert.equal(response.headers.get('referrer-policy'),path==='/try-converter'?'same-origin':'no-referrer');
  assert(!response.headers.get('content-security-policy').includes('challenges.cloudflare.com'));
 }
 const sitemap=await fetch(base+'/sitemap.xml',{signal:AbortSignal.timeout(20000)});assert.equal(sitemap.status,200);
 const xml=await sitemap.text();assert(!xml.includes('/try-converter'));const urls=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(x=>x[1]);assert(urls.length>=40);assert.equal(new Set(urls).size,urls.length);assert(urls.every(url=>url.startsWith('https://bankverto.com')));
 console.log('PASS local production build: four disabled trial routes, noindex/no-store, exact referrer boundaries, no challenge CSP, '+urls.length+' unique canonical sitemap URLs');
}finally{if(child.exitCode===null){const stop=setTimeout(()=>child.kill('SIGKILL'),3000);child.kill('SIGTERM');await once(child,'exit');clearTimeout(stop)}}
