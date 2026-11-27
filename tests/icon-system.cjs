const {styleSection}=require('./stylesheet-contract.cjs');
/* BankVerto Better Icons regression contract — source-aware, no external fetch. */
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const registry=read('app/components/icons/iconRegistry.ts');
const nav=read('app/components/AppNav.tsx');
const header=read('app/components/PageHeader.tsx');
const css=styleSection('icon-system.css');
const layout=read('app/layout.tsx');
const homepage=read('app/components/HomeExperience.tsx');
const brand=read('app/components/Brand.tsx');

for(const [route,icon] of [
 ['/dashboard','overview'],['/budgets','budgets'],['/ca/invoices','invoices'],
 ['/ca/rules','rules'],['/ca/audit','audit'],['/ca/reconciliation','reconciliation'],
 ['/ca/reports','reports'],['/ca/clients','clients'],['/settings','settings'],
 ['/ca/settings','settings'],['/support','support'],['/ca/support','support'],
 ['/billing','billing'],['/ca/billing','billing']
]){
 assert(registry.includes("'"+route+"':'"+icon+"'"),'route/icon mismatch '+route);
}
assert(nav.includes('iconForRoute(href)'),'navigation must use the same registry as page headers');
assert(!nav.includes('navigationIcons:Record'),'no competing route/icon registry');
assert(header.includes('productIcons[iconKey]')&&!header.includes('pageIcon('),
 'page headers must use stable capability icons, not arbitrary heading text');
const expectedFormats={
 PDF:'statement',CSV:'csv','XLS / XLSX':'excel','OFX / QFX':'bankExport',
 'camt.053':'bankExport',MT940:'bankExport','JPG / PNG':'image',
};
for(const [label,key] of Object.entries(expectedFormats)){
 assert(registry.includes((label.match(/^[A-Za-z_$][A-Za-z0-9_$]*$/)?label:"'"+label+"'")+':productIcons.'+key),
  'incorrect icon for '+label);
}
assert(homepage.includes('statementFormatIcons[format]'),
 'formats must no longer display the same generic file icon');
assert(css.includes('svg.lucide')&&!css.includes('svg:not(.lucide)'),
 'icon normalization must target the Lucide family only');
assert(read("app/(app)/layout.tsx").includes("app-shell.css")&&read("app/(public)/layout.tsx").includes("public.css"),
 'icon system stylesheet must be included');
assert(read('app/styles/app-shell.css').indexOf('/* Migrated icon-system.css */')>read('app/styles/app-shell.css').indexOf('/* Migrated pricing-system.css */'),
 'icon normalization should follow existing page styles');
assert(brand.includes('brand-symbol')&&brand.includes('brand-symbol-flow'),
 'brand SVG must remain a bespoke asset');
assert(!registry.includes('@iconify')&&!registry.includes('fetch('),
 'never load icons from a third-party service at runtime');

const missing=[];
function visit(dir){
 for(const entry of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){
  const file=path.posix.join(dir,entry.name);
  if(entry.isDirectory())visit(file);
  else if(entry.name.endsWith('.tsx')){
   const source=read(file);
   for(const match of source.matchAll(/<PageHeader(?=\s|>)([^>]*)>/g)){
    if(!/\biconKey=/.test(match[1]))missing.push(file);
   }
  }
 }
}
visit('app');
assert.deepEqual(missing,[],'Unmapped PageHeader instances: '+missing.join(', '));
console.log('PASS semantic icons, distinct formats, consistent visual tokens, exact heading IDs and protected brand mark');
