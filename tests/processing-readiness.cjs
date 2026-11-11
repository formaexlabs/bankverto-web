const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const mod = new Module('readiness',module);
const originalRequire = mod.require.bind(mod);
const configuration = {base:'https://test-worker.modal.run',headers:{'Modal-Key':'fixture'}};
let bridge = configuration;
mod.require = name => name === '@/lib/billing-readiness'
  ? {serviceBridgeConfiguration: () => bridge} : originalRequire(name);
mod._compile(ts.transpileModule(fs.readFileSync('lib/processing-readiness.ts','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,'readiness');

(async()=>{
  const originalFetch=global.fetch;
  try {
    for (const [data,expected] of [
      [{processor:'modal',version:1},true],
      [{processor:'modal',version:2},false],
      [{processor:'another-service',version:1},false],
      [{},false],
    ]) {
      global.fetch=async(url,options)=>{
        assert.equal(url,configuration.base+'/v1/internal/processing-readiness');
        assert.equal(options.headers,configuration.headers);
        assert.equal(options.cache,'no-store');
        assert.equal(options.redirect,'error');
        return Response.json(data);
      };
      assert.equal((await mod.exports.processingReadiness()).ready,expected);
    }
    global.fetch=async()=>{throw Error('offline')};
    assert.equal((await mod.exports.processingReadiness()).ready,false);
    bridge=null;
    assert.equal((await mod.exports.processingReadiness()).reason,'processing_setup_pending');
    console.log('PASS protected Modal readiness and safe outage handling');
  } finally {
    global.fetch=originalFetch;
  }
})().catch(error=>{console.error(error);process.exitCode=1});
