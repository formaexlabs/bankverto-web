const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const read=path=>fs.readFileSync(path,'utf8');
for(const path of ['app/components/HomeExperience.tsx','components/public/WorkspaceSwitcher.tsx','components/public/HalftonePoster.tsx','components/public/ProofStrip.tsx','components/public/IsometricArt.tsx']){
 const ast=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(ast.parseDiagnostics.length,0,'TSX syntax error in '+path);
}
const home=read('app/components/HomeExperience.tsx');
const switcher=read('components/public/WorkspaceSwitcher.tsx');
const css=read('app/styles/public-v2.css');
assert(home.includes('Bank Statements, Turned Into Clean Books.'),'hero states the outcome');
assert(home.includes('freePlanAllowance(personalFree)')&&home.includes('freePlanAllowance(caFree)'),'free-tier numbers still come from the live catalog');
assert(switcher.includes('Sample data'),'marketing screens must be labelled as sample data');
assert(switcher.includes('layoutId="workspace-selector-bg"'),'workspace selector uses one shared pill');
for(const href of ['/signup','/pricing','/ca'])assert(home.includes('href="'+href+'"'),'home links '+href);
for(const banned of ['500 pages','ISO 27001','SOC 2','guarantee','bank-grade'])assert(!home.toLowerCase().includes(banned.toLowerCase()),'unverified claim: '+banned);
assert(css.includes('prefers-reduced-motion:reduce')&&css.includes('@media (max-width:560px)'),'reduced motion and phone breakpoints remain explicit');
console.log('PASS public home: syntax, honest samples, live catalog numbers, no unverified claims');
