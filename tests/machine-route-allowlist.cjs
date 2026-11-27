const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

function loadTs(path) {
  const m = new Module(path, module);
  m.filename = path;
  m.paths = module.paths;
  m._compile(ts.transpileModule(fs.readFileSync(path,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText,path);
  return m.exports;
}
const {isMachineRoute} = loadTs('lib/machine-routes.ts');
const vercel = JSON.parse(fs.readFileSync('vercel.json','utf8'));
const queueFunctions = Object.entries(vercel.functions||{}).filter(([, config]) =>
  config.experimentalTriggers?.some(t => t.type === 'queue/v2beta')
);
assert.deepEqual(queueFunctions.map(([file])=>file).sort(),[
  'app/api/queues/process/route.ts','app/api/queues/process-priority/route.ts',
  'app/api/queues/process-native/route.ts','app/api/queues/process-native-priority/route.ts',
  'app/api/queues/export/route.ts','app/api/queues/export-schedules/route.ts',
  'app/api/queues/semantic-enrichment/route.ts',
].sort(),'keep the exact approved queue consumers');
assert.equal(vercel.functions['app/api/queues/semantic-enrichment/route.ts'].experimentalTriggers[0].topic,'bankverto-semantic-enrichment');
assert.match(fs.readFileSync('app/api/queues/semantic-enrichment/route.ts','utf8'),/handleCallback\(/);
for(const [file, config] of queueFunctions) {
  assert.match(file,/^app\/api\/queues\/[a-z-]+\/route\.ts$/);
  const path = '/' + file.replace(/^app\//,'').replace(/\/route\.ts$/,'');
  assert(isMachineRoute(path),path+' must skip interactive Supabase proxy auth');
  assert(config.experimentalTriggers.some(x=>x.topic&&x.type==='queue/v2beta'));
}
assert(isMachineRoute('/api/billing/webhook'),'server-to-server payment hook');
assert(isMachineRoute('/api/cron/exports'),'daily cron must bypass interactive user session');
assert.equal(vercel.crons.find(cron=>cron.path==='/api/cron/exports')?.schedule,'0 4 * * *');
assert.equal(vercel.crons.find(cron=>cron.path==='/api/cron/source-cleanup')?.schedule,'30 3 * * *');
assert(isMachineRoute('/api/cron/source-cleanup'),'cleanup cron authenticates in its handler');
assert(isMachineRoute('/api/cron/semantic-recovery'),'semantic recovery cron authenticates in its handler');
assert.equal(vercel.crons.find(cron=>cron.path==='/api/cron/semantic-recovery')?.schedule,'15 5 * * *');
assert.match(fs.readFileSync('app/api/cron/semantic-recovery/route.ts','utf8'),/timingSafeEqual/);
for(const path of ['/api/process','/api/ca/clients','/api/billing/create-subscription',
                   '/api/queues/process/extra','/api/queues/process-priority/extra',
                   '/api/queues/process-priority/','/api/queues/export-schedules/extra','/api/queues/semantic-enrichment/extra','/api/queues/semantic-enrichment/']) {
  assert.equal(isMachineRoute(path),false,path+' must retain ordinary request protection');
}
const proxy = fs.readFileSync('proxy.ts','utf8');
assert.match(proxy,/const machineRoute=isMachineRoute\(path\)/);
assert.match(proxy,/if\(machineRoute\)return privateResponse\(response\)/);
console.log('PASS every Vercel queue callback bypasses interactive proxy; all other routes remain protected');

const legal=loadTs('lib/legal-policy.ts');
for(const old of [undefined,'',legal.PROCESSING_NOTICE_VERSION,legal.PREVIOUS_PROCESSING_NOTICE_VERSION,'arbitrary'])assert.equal(legal.unifiedSemanticScopeConfigured('1',old),false);
assert.equal(legal.unifiedSemanticScopeConfigured('0',legal.UNIFIED_SEMANTIC_NOTICE_VERSION),false);
assert.equal(legal.unifiedSemanticScopeConfigured('1',legal.UNIFIED_SEMANTIC_NOTICE_VERSION),true);
console.log('PASS unified enrichment requires a distinct exact consent scope and explicit feature flag');
