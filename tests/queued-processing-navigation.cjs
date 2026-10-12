const assert=require('node:assert/strict');const fs=require('node:fs');
const nav=fs.readFileSync('app/components/AppNav.tsx','utf8'),status=fs.readFileSync('app/components/ProcessingStatus.tsx','utf8');
assert(!nav.includes('setCaUpload('),'CA upload navigation must derive exclusively from route, not stale local state');
assert(nav.includes('pathname==="/upload"&&new URLSearchParams(search).get("ca")==="1"'));
assert(status.includes("queued?'Waiting for processing'"),'queued state must not be called uploading once transfer completes');
assert(status.includes('Your file is saved. Processing will start when capacity is available.'),'queue notice must set correct user expectations');
assert(status.includes("const step=queued?0"),'queued status must not imply in-progress extraction steps');
assert(status.includes("&&!queued&&<ol className='processing-stages'"),'queue must hide fictitious active pipeline stages');
console.log('PASS queued statement status and CA upload route active-state consistency');
