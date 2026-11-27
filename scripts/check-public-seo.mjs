// Production-build SEO acceptance; credentials and external provider calls are forbidden.
// Run after npm run build: node scripts/check-public-seo.mjs.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {createRequire} from 'node:module';
import {readdir} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {parse}=require('next/dist/compiled/node-html-parser');
const origin='https://bankverto.com';
const reservation=createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');
const port=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));
const base='http://127.0.0.1:'+port;
const env={PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:'https://127.0.0.1:1',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-test-only',BANKVERTO_ANONYMOUS_PREVIEW_ENABLED:'0'};
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env,stdio:['ignore','pipe','pipe']});
let serverErrors='';
child.stderr.on('data',d=>{serverErrors+=String(d).slice(0,5000)});
const get=path=>fetch(base+path,{redirect:'manual',headers:{'User-Agent':'Googlebot'},signal:AbortSignal.timeout(30000)});
const unique=(seen,value,label)=>{assert(value,label+' missing');assert(!seen.has(value),label+' repeated: '+value);seen.add(value)};
try{
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('server_start_timeout')),20000);
  child.once('error',()=>{clearTimeout(timer);reject(Error('server_start_failed'))});
  child.once('exit',()=>{clearTimeout(timer);reject(Error('server_exited_before_ready'))});
  child.stdout.on('data',data=>{if(String(data).includes('Ready in')){clearTimeout(timer);resolve()}});
 });
 const [sitemap,robots]=await Promise.all([get('/sitemap.xml'),get('/robots.txt')]);
 assert.equal(sitemap.status,200);assert.equal(robots.status,200);
 const xml=await sitemap.text(),rules=await robots.text();
 const urls=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(x=>new URL(x[1]));
 assert(urls.length>=40);assert.equal(urls.length,new Set(urls.map(u=>u.href)).size);
 assert(urls.every(u=>u.origin===origin&&!u.search&&!u.hash));
 assert(rules.includes('Sitemap: '+origin+'/sitemap.xml'));
 const disallowed=[...rules.matchAll(/^Disallow:\s*(\S+)/gm)].map(m=>m[1]);
 const paths=new Set(urls.map(u=>u.pathname)),titles=new Set(),descriptions=new Set(),graph=new Map();
 const stats=[];
 const builtFonts=(await readdir('.next/static/media')).filter(name=>/\.woff2?$/.test(name)).map(name=>'/_next/static/media/'+name);
 for(const url of urls){
  const path=url.pathname;
  assert(!disallowed.some(rule=>path.startsWith(rule)),path+' blocked by robots');
  const response=await get(path);
  assert.equal(response.status,200,path+' must render directly (no redirect)');
  assert(!/noindex/i.test(response.headers.get('x-robots-tag')??''),path+' is noindex');
  assert.match(response.headers.get('cache-control')??'',/no-store/,path+' cache policy must protect unique CSP nonce');
  const nonce=response.headers.get('content-security-policy')?.match(/'nonce-([^']+)'/)?.[1];
  assert(nonce,path+' missing CSP nonce');
  const html=await response.text(),doc=parse(html);
  assert(!doc.querySelectorAll('meta[name="robots"]').some(m=>/noindex/i.test(m.getAttribute('content')??'')),path+' meta noindex');
  const canonical=doc.querySelectorAll('link[rel="canonical"]');
  assert.equal(canonical.length,1,path+' canonical count');assert.equal(new URL(canonical[0].getAttribute('href')).href,url.href,path+' canonical mismatch');
  assert.equal(new URL(doc.querySelector('meta[property="og:url"]')?.getAttribute('content')).href,url.href,path+' OpenGraph URL mismatch');
  unique(titles,doc.querySelector('title')?.text.trim(),path+' title');
  unique(descriptions,doc.querySelector('meta[name="description"]')?.getAttribute('content')?.trim(),path+' description');
  const h1=doc.querySelectorAll('h1');assert.equal(h1.length,1,path+' requires one H1');assert(h1[0].text.trim(),path+' empty H1');
  const schemas=doc.querySelectorAll('script[type="application/ld+json"]');
  for(const script of schemas){assert.equal(script.getAttribute('nonce'),nonce,path+' schema nonce');const obj=JSON.parse(script.rawText);assert.equal(obj['@context'],'https://schema.org');}
  if(path==='/'||path.startsWith('/features')||path.startsWith('/converters')||path.startsWith('/guides/')||path.startsWith('/personal-finance')||path==='/accountant-workspace'||path==='/pricing')assert(schemas.length,path+' requires structured data');
  const links=new Set();
  for(const a of doc.querySelectorAll('a[href]')){
   const href=a.getAttribute('href');if(!href||!a.text.trim()&&!a.getAttribute('aria-label'))continue;
   const u=new URL(href,url);if(u.origin===origin&&!u.search&&paths.has(u.pathname)&&u.pathname!==path)links.add(u.pathname);
  }
  graph.set(path,links);stats.push([path,links.size]);
 }
 const distance=new Map([['/',0]]),queue=['/'];
 while(queue.length){
  const path=queue.shift();for(const link of graph.get(path)??[]){if(distance.has(link))continue;distance.set(link,distance.get(path)+1);queue.push(link)}
 }
 for(const path of paths)assert(distance.has(path)&&distance.get(path)<=2,path+' must be discoverable within two HTML links of home');
 for(const path of ['/features/pdf-bank-statement-converter','/features/bank-statement-to-tally-xml','/accountant-workspace','/personal-finance','/pricing','/features','/converters'])assert.equal(distance.get(path),1,path+' needs a direct homepage link');
 for(const [path,dest] of [['/bank-statement-converter','/'],['/pdf-to-excel','/features/pdf-bank-statement-converter'],['/cookies','/privacy#cookies'],['/subprocessors','/privacy#subprocessors']]){
  const response=await get(path);assert.equal(response.status,308,path);assert.equal(new URL(response.headers.get('location'),base).pathname+new URL(response.headers.get('location'),base).hash,dest);
 }
 for(const path of ['/dashboard','/transactions','/ca','/api/anonymous-preview/verify','/try-converter']){
  const response=await get(path);assert.match(response.headers.get('x-robots-tag')??'',/noindex/,path+' must remain private');
 }
 assert(builtFonts.length,'missing local font assets');
 for(const path of builtFonts){
  const response=await get(path);assert.equal(response.status,200,path);assert.match(response.headers.get('x-robots-tag')??'',/noindex/,path+' font should not be indexed');assert(!disallowed.some(rule=>path.startsWith(rule)),path+' font must remain crawlable');
 }
 const depthCounts=Object.fromEntries([0,1,2].map(d=>[d,[...distance.values()].filter(v=>v===d).length]));
 console.log('PASS rendered production SEO: '+paths.size+' direct 200 canonical URLs, unique titles/descriptions and one H1, valid nonce JSON-LD, no orphan URLs, 2-click maximum. Depth counts '+JSON.stringify(depthCounts)+'. '+builtFonts.length+' renderable noindex fonts; private paths and permanent redirects verified.');
}catch(e){if(serverErrors)console.error(serverErrors.slice(-3000));throw e;}
finally{
 if(child.exitCode===null){const timer=setTimeout(()=>child.kill('SIGKILL'),3000);child.kill('SIGTERM');await once(child,'exit');clearTimeout(timer)}
}
