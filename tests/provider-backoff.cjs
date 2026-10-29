const fs=require('node:fs');const vm=require('node:vm');const ts=require('typescript');const assert=require('node:assert/strict');
let callback,options;
const source=fs.readFileSync('app/api/queues/process/route.ts','utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const context={exports:{},require:(name)=>{if(name==='@vercel/queue')return{handleCallback:(fn,opts)=>{callback=fn;options=opts;return()=>{}}};throw Error(name)},process:{env:{}},fetch:async()=>({ok:true,json:async()=>({status:'deferred',retry_after_seconds:73})}),AbortSignal};
vm.runInNewContext(js,context);
(async()=>{
 let error;try{await callback({jobId:'synthetic',dispatchToken:'synthetic'})}catch(e){error=e}
 assert(error);assert.equal(options.retry(error).afterSeconds,73);
 console.log('PASS both processing lanes release deferred work for the provider retry interval');
})().catch(e=>{console.error(e);process.exitCode=1});
