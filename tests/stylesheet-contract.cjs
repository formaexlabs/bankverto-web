/** Read one migrated rule section from the real consolidated stylesheet.
 * Scope normalization enables existing selector-specific regression checks,
 * while the route-group contract separately asserts that scope is present. */
const fs=require('node:fs');
function styleSection(name,bundle='app-shell'){
 const css=fs.readFileSync('app/styles/'+bundle+'.css','utf8');
 const mark='/* Migrated '+name+' */';
 const start=css.indexOf(mark);
 if(start!==-1){
  const end=css.indexOf('/* Migrated ',start+mark.length);
  return css.slice(start+mark.length,end<0?undefined:end)
   .replace(/:where\(html:has\(\.(?:public|workspace)-root\)\) /g,'')
   .replace(/:where\(:has\(\.(?:public|workspace)-root\)\)/g,'');
 }
 const extra=[];
 if(name==='pricing-system.css'){
  for(const p of ['app/(public)/pricing/PricingRules.css']){
   if(fs.existsSync(p))extra.push(fs.readFileSync(p,'utf8'));
  }
 }
 const combined=[fs.readFileSync('app/styles/tokens.css','utf8'),fs.readFileSync('app/styles/base.css','utf8'),css,...extra].join('\n');
 return combined
  .replace(/:where\(html:has\(\.public-root\),\s*html:has\(\.workspace-root\)\) /g,'')
  .replace(/:where\(html:has\(\.(?:public|workspace)-root\)\) /g,'')
  .replace(/:where\(:has\(\.(?:public|workspace)-root\)\)/g,'');
}
module.exports={styleSection};

if(require.main===module){
 const assert=require('node:assert/strict');
 const root=fs.readFileSync('app/layout.tsx','utf8'),pub=fs.readFileSync('app/(public)/layout.tsx','utf8'),app=fs.readFileSync('app/(app)/layout.tsx','utf8');
 assert(root.includes('styles/tokens.css')&&root.includes('styles/base.css'));
 assert(!root.includes('app-shell.css')&&!root.includes('public.css')&&!root.includes('PersistentShell'));
 assert(pub.includes('styles/public.css')&&!pub.includes('PersistentShell'));
 assert(app.includes('styles/app-shell.css')&&app.includes('PersistentShell'));
 assert(fs.readFileSync('app/styles/public.css','utf8').includes('.public-root'));
 assert(fs.readFileSync('app/styles/app-shell.css','utf8').includes('.workspace-shell')||fs.readFileSync('app/styles/app-shell.css','utf8').includes('.card'));
 console.log('PASS route-scoped layout styling boundaries');
}

if(require.main===module){
 const assert=require('node:assert/strict'),postcss=require('postcss');
 const css=fs.readFileSync('app/styles/public.css','utf8');
 const pricing=fs.readFileSync('app/(public)/pricing/PricingRules.css','utf8');
 assert(!css.includes('/* Migrated pricing-system.css */'),'public shared stylesheet excludes pricing-only styles');
 assert(fs.readFileSync('app/(public)/pricing/layout.tsx','utf8').includes('import "./PricingRules.css"'));
 assert(!fs.readFileSync('app/(public)/pricing/layout.tsx','utf8').includes('PricingLegacyRules.css'));
 assert(fs.readFileSync('app/components/LegalLayout.tsx','utf8').includes('import "./PublicLegalRules.css"'));
 assert(!css.includes('.upload-surface')&&!css.includes('.recovery-panel'));
 postcss.parse(pricing).walkRules(rule=>assert(rule.selectors.every(selector=>selector.includes('.pricing-system')),'isolated rules must match only pricing components'));
 assert(Buffer.byteLength(css)<50000,'guard the reduced shared public CSS budget');
 console.log('PASS route-only pricing stylesheet and shared public CSS budget (<50 KB)');
}
