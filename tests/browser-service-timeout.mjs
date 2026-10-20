import assert from 'node:assert/strict';
import {serviceFetch as browserFetch} from '../lib/supabase/service-fetch.ts';
import fs from 'node:fs';

for(const file of ['lib/supabase/browser.ts','lib/supabase/server.ts','proxy.ts']){
 assert.match(fs.readFileSync(file,'utf8'),/global:\{fetch:serviceFetch\}/,file+' must bound its SDK requests');
}

const originalFetch=globalThis.fetch,originalTimeout=AbortSignal.timeout;
let deadline=new AbortController(),captured;
try{
 AbortSignal.timeout=ms=>{assert.equal(ms,30000);return deadline.signal};
 globalThis.fetch=async(input,init)=>{captured={input,init};return new Response('ready')};
 const response=await browserFetch('https://service.example.test',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',credentials:'include'});
 assert.equal(await response.text(),'ready');
 assert.equal(captured.init.method,'POST');assert.equal(captured.init.body,'{}');
 assert.equal(captured.init.credentials,'include');assert.equal(captured.init.headers['Content-Type'],'application/json');
 assert.equal(captured.init.signal,deadline.signal);
 const caller=new AbortController();await browserFetch('https://service.example.test',{signal:caller.signal});
 const combined=captured.init.signal;caller.abort();assert.equal(combined.aborted,true,'caller cancellation remains effective');
 const requestAbort=new AbortController();await browserFetch(new Request('https://service.example.test',{signal:requestAbort.signal}));
 const requestSignal=captured.init.signal;requestAbort.abort();assert.equal(requestSignal.aborted,true,'Request cancellation is retained without init options');
 deadline=new AbortController();
 globalThis.fetch=(_input,init)=>new Promise((_resolve,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason),{once:true}));
 const hanging=browserFetch('https://service.example.test');
 const checked=assert.rejects(hanging,{name:'TimeoutError'});
 deadline.abort(new DOMException('Request timed out','TimeoutError'));await checked;
 console.log('PASS browser/server/proxy SDK deadline terminates a stalled request and preserves request options and caller cancellation');
}finally{globalThis.fetch=originalFetch;AbortSignal.timeout=originalTimeout}
