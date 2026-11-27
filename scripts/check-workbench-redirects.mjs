// Run after next build. Synthetic anonymous paths only; no real statements or auth.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
const reservation=createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');
const port=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));
const base='http://127.0.0.1:'+port;
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{
 stdio:['ignore','pipe','pipe'],env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:'https://synthetic.supabase.co',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'ci-placeholder'},
});
try{
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('server_start_timeout')),15000);
  child.once('error',()=>{clearTimeout(timer);reject(Error('server_start_failed'))});
  child.once('exit',()=>{clearTimeout(timer);reject(Error('server_exited_before_ready'))});
  child.stdout.on('data',data=>{if(String(data).includes('Ready in')){clearTimeout(timer);resolve()}});
 });
 const scope='11111111-1111-4111-8111-111111111111';
 const cases=[
  ['/statements?q=synthetic&page=2&tab=wrong','/transactions',{q:'synthetic',page:'2',tab:'statements'}],
  ['/ca/review?workspaceId='+scope+'&clientId=synthetic&tab=wrong','/ca/books',{workspaceId:scope,clientId:'synthetic',tab:'review'}],
  ['/billing/upgrade?billingView=usage','/settings',{tab:'billing',billingView:'plans'}],
  ['/cookies','/privacy',{},'#cookies'],['/subprocessors','/privacy',{},'#subprocessors'],
  ['/ca/invite/accept?token=synthetic-secret','/workspaces',{choose:'1'}],
  ['/ca/requests?workspaceId='+scope+'&token=synthetic-secret','/ca/documents',{workspaceId:scope}],
  ['/ca/books?tab=review','/login',{next:'/ca/books?tab=review'}],
 ];
 for(const [path,destination,params,hash=''] of cases){
  const r=await fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(10000)});
  assert([307,308].includes(r.status),path+' expected redirect; got '+r.status);
  const url=new URL(r.headers.get('location'),base);
  assert.equal(url.pathname,destination,path);assert.equal(url.hash,hash,path);
  assert.deepEqual(Object.fromEntries(url.searchParams),params,path);
  assert(!url.href.includes('synthetic-secret'));
 }
 const privacy=await fetch(base+'/privacy',{signal:AbortSignal.timeout(10000)});
 assert.equal(privacy.status,200);
 const html=await privacy.text();
 assert(html.includes('id="cookies"')&&html.includes('id="subprocessors"')&&html.includes('Disclosure version: November 22, 2026'));
 console.log('PASS 8 runtime alias, scope, secret-removal, auth and privacy-render checks');
}finally{
 if(child.exitCode===null){const stop=setTimeout(()=>child.kill('SIGKILL'),3000);child.kill('SIGTERM');await once(child,'exit');clearTimeout(stop)}
}
