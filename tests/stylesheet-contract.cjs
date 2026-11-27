/** Read one migrated rule section from the real consolidated stylesheet.
 * Scope normalization enables existing selector-specific regression checks,
 * while the route-group contract separately asserts that scope is present. */
const fs=require('node:fs');
function styleSection(name,bundle='app-shell'){
 const css=fs.readFileSync('app/styles/'+bundle+'.css','utf8');
 const mark='/* Migrated '+name+' */';
 const start=css.indexOf(mark);
 if(start===-1)throw new Error('Missing stylesheet section '+name+' in '+bundle);
 const end=css.indexOf('/* Migrated ',start+mark.length);
 return css.slice(start+mark.length,end<0?undefined:end)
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
 assert(fs.readFileSync('app/styles/public.css','utf8').includes(':where(html:has(.public-root))'));
 assert(fs.readFileSync('app/styles/app-shell.css','utf8').includes(':where(html:has(.workspace-root))'));
 console.log('PASS route-scoped layout styling boundaries');
}
