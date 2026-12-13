const fs=require('node:fs');const Module=require('node:module');const assert=require('node:assert/strict');const ts=require('typescript');const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');
function compile(file,overrides={}){const mod=new Module(file,module);mod.paths=module.paths;const original=mod.require.bind(mod);mod.require=name=>overrides[name]||original(name);mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return mod.exports;}
const coverage=compile('lib/enrichment-progress.ts');const errors=compile('lib/processing-errors.ts');
const status=compile('app/components/ProcessingStatus.tsx',{'./WorkspaceTasks.module.css':{default:{processing:'processing'}},'@/lib/enrichment-progress':coverage,'@/lib/processing-errors':errors,'@/lib/browser-clock':{useBrowserClock:()=>0}});
for(const errorCode of ['incomplete_ocr_table','incomplete_structured_extraction'])for(const staleStage of ['extracting','retrying','enriching','failed']){
 const html=renderToStaticMarkup(React.createElement(status.default,{status:'failed',stage:staleStage,progress:42,errorCode,compact:true}));
 assert.match(html,/Statement extraction failed/);assert.match(html,/Paused/);
 assert.doesNotMatch(html,/Stopped · action needed|42%|percent complete|processing-track|Estimating time|Processing stages/,'a terminal failure must not appear active or show anxious copy');
}
const agedHtml=renderToStaticMarkup(React.createElement(status.default,{status:'processing',stage:'extracting',progress:42,updatedAt:new Date(-33*86400000).toISOString()}));
assert.match(agedHtml,/Updated 33d ago/);
assert.doesNotMatch(agedHtml,/m ago/);
assert.equal(status.processingStage('extracting','completed',42),'completed');
assert.equal(status.processingStage('enriching','awaiting_input',68),'awaiting_input');
const active=renderToStaticMarkup(React.createElement(status.default,{status:'processing',stage:'extracting',progress:42}));
assert.match(active,/42 percent complete/);assert.match(active,/processing-track/);
const invalid=renderToStaticMarkup(React.createElement(status.default,{status:'processing',stage:'extracting',progress:NaN}));assert.doesNotMatch(invalid,/NaN/);
console.log('PASS terminal status wins over stale stages, has no progress bar/percentage, and active processing remains determinate');
for(const errorCode of ['ai_provider_unavailable','ai_provider_timeout','ai_provider_http_503','ai_provider_http_429']){
 const queued=renderToStaticMarkup(React.createElement(status.default,{status:'queued',stage:'retrying',progress:35,errorCode,attempts:3}));
 assert.match(queued,/Waiting for processing capacity/);
 assert.doesNotMatch(queued,/35%|percent complete|Estimating time|processing-stages/);
 assert.match(queued,/continue automatically/);
}
const rejected=renderToStaticMarkup(React.createElement(status.default,{status:'failed',stage:'extracting',progress:35,errorCode:'layout_inference_rejected'}));
assert.match(rejected,/Statement extraction failed/);
assert.doesNotMatch(rejected,/35%|processing-track/);
assert(errors.isRecoverableAIProviderError('ai_provider_unavailable'));
console.log('PASS queued provider retries are waiting states at 35%, and model rejection is an extraction failure');
