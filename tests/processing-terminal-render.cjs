const fs=require('node:fs');const Module=require('node:module');const assert=require('node:assert/strict');const ts=require('typescript');const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');
function compile(file,overrides={}){const mod=new Module(file,module);mod.paths=module.paths;const original=mod.require.bind(mod);mod.require=name=>overrides[name]||original(name);mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return mod.exports;}
const coverage=compile('lib/enrichment-progress.ts');const errors=compile('lib/processing-errors.ts');
const status=compile('app/components/ProcessingStatus.tsx',{'@/lib/enrichment-progress':coverage,'@/lib/processing-errors':errors,'@/lib/browser-clock':{useBrowserClock:()=>0}});
for(const errorCode of ['incomplete_ocr_table','incomplete_structured_extraction'])for(const staleStage of ['extracting','retrying','enriching','failed']){
 const html=renderToStaticMarkup(React.createElement(status.default,{status:'failed',stage:staleStage,progress:42,errorCode,compact:true}));
 assert.match(html,/Statement extraction failed/);assert.match(html,/Stopped · action needed/);
 assert.doesNotMatch(html,/42%|percent complete|processing-track|Estimating time|Processing stages/,'a terminal failure must not appear active');
}
assert.equal(status.processingStage('extracting','completed',42),'completed');
assert.equal(status.processingStage('enriching','awaiting_input',68),'awaiting_input');
const active=renderToStaticMarkup(React.createElement(status.default,{status:'processing',stage:'extracting',progress:42}));
assert.match(active,/42 percent complete/);assert.match(active,/processing-track/);
const invalid=renderToStaticMarkup(React.createElement(status.default,{status:'processing',stage:'extracting',progress:NaN}));assert.doesNotMatch(invalid,/NaN/);
console.log('PASS terminal status wins over stale stages, has no progress bar/percentage, and active processing remains determinate');
