const {styleSection}=require('./stylesheet-contract.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const read=path=>fs.readFileSync(path,'utf8');
function compile(path,mocks={}){
 const mod=new Module(path,module);
 mod.filename=path;
 mod.paths=module.paths;
 const original=mod.require.bind(mod);
 mod.require=name=>Object.hasOwn(mocks,name)?mocks[name]:name.endsWith('.css')?{}:original(name);
 mod._compile(ts.transpileModule(read(path),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
 }).outputText,path);
 return mod.exports;
}
const footer=read('app/components/Footer.tsx');
const bottom=footer.match(/<div className="global-footer-bottom">([\s\S]*?)<\/div>/);
assert(bottom,'footer copyright row must exist');
assert(!bottom[1].includes('/pricing'),'Pricing must not float in copyright row');
function footerLinks(group){
 const prefix='const '+group+'=';
 const start=footer.indexOf(prefix);
 assert(start>=0,'missing footer section '+group);
 const end=footer.indexOf(';',start);
 return JSON.parse(footer.slice(start+prefix.length,end).replace(/,\s*\]/g,']'));
}
assert.deepEqual(footerLinks('product'),[['Personal','/personal'],['CA Workspace','/ca'],['Pricing','/pricing']]);
assert.deepEqual(footerLinks('practice'),[['Security','/security'],['Contact','/contact']]);
assert.deepEqual(footerLinks('trust'),[['Help','/support'],['Contact','/contact']]);
assert.deepEqual(footerLinks('legal'),[['Privacy policy','/privacy'],['Terms & software licence','/terms'],['Refunds & cancellation','/terms#refunds']]);
assert(footer.includes('<Link href="/privacy#cookies">Cookies</Link>')||footer.includes('/privacy'),'privacy stays discoverable');
const privacy=read('app/(public)/privacy/page.tsx');
assert(privacy.includes('href="/privacy#subprocessors"'),'provider disclosures remain discoverable from Privacy');

const seo=compile('lib/seo.ts');
assert.equal(seo.PUBLIC_SITE_ORIGIN,'https://bankverto.com');
const sitemap=compile('app/sitemap.ts',{'@/lib/seo':seo}).default();
const robots=compile('app/robots.ts',{'@/lib/seo':seo}).default();
const routes=['/','/personal','/ca','/pricing','/security','/privacy','/terms','/contact'];
assert.deepEqual(sitemap.map(item=>new URL(item.url).pathname),routes);
assert(sitemap.every(item=>!('lastModified' in item)),'do not fabricate modified dates');
assert.equal(robots.sitemap,seo.PUBLIC_SITE_ORIGIN+'/sitemap.xml');
for(const path of ['/api/','/auth/','/login','/signup','/dashboard','/workspaces','/transactions'])assert(robots.rules.disallow.includes(path),'robots must disallow '+path);
assert(!robots.rules.disallow.includes('/admin'),'do not list hidden owner-only routes publicly');
for(const route of ['/personal','/ca','/security','/pricing','/privacy','/terms','/contact'])
  assert(!robots.rules.disallow.some(rule=>route.startsWith(rule)),'public route must be crawlable: '+route);
// Each public page declares its own canonical through the shared metadata helper.
for(const [file,route] of [['app/(public)/personal/page.tsx','/personal'],['app/(public)/showcase/ca/page.tsx','/ca'],['app/(public)/security/page.tsx','/security'],['app/(public)/pricing/layout.tsx','/pricing'],['app/(public)/terms/layout.tsx','/terms'],['app/(public)/privacy/layout.tsx','/privacy'],['app/(public)/contact/page.tsx','/contact']]){
  const content=read(file);
  assert(content.includes('publicPageMetadata'),'shared metadata contract: '+file);
  assert(content.includes("path:'"+route+"'")||content.includes('path:"'+route+'"'),'canonical path '+route+' in '+file);
}
const metaDefaults=seo.publicPageMetadata({path:'/x',title:'T',description:'d'.repeat(100)});
assert.equal(metaDefaults.alternates.canonical,seo.PUBLIC_SITE_ORIGIN+'/x');
assert.equal(metaDefaults.openGraph.images[0].width,1200);
assert(!seo.homeMetadata.description.includes('guarantee'));
assert(read('app/(app)/support/page.tsx')&&!read('app/(app)/support/page.tsx').includes('export const metadata'),'child metadata must not override the support canonical');
assert(read('app/layout.tsx').includes('metadataBase:new URL(PUBLIC_SITE_ORIGIN)'));
assert(!read('app/layout.tsx').includes('alternates:{canonical'),'root canonical must not be inherited by private routes');
assert(!JSON.stringify(seo.publicFinancialSoftwareSchema).includes('aggregateRating'),'do not invent reviews');
const dangerous=seo.safeJsonLd({sample:'</script><script>alert(1)</script>'});
assert(!dangerous.includes('</script>'));assert(dangerous.includes('\\u003c/script>'));
const image=read('app/opengraph-image.tsx');
assert(image.includes('ImageResponse')&&image.includes('width:1200,height:630'));
const config=read('next.config.ts');
for(const [from,to] of [['/refunds','/terms#refunds'],['/personal-finance/:path*','/personal'],['/features','/'],['/for-cas','/ca']])
  assert(config.includes(from)&&config.includes(to),'redirect '+from+' -> '+to);
console.log('PASS footer, sitemap, robots, canonical metadata, redirects and safe structured data');
