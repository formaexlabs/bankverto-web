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
 mod.require=name=>Object.hasOwn(mocks,name)?mocks[name]:original(name);
 mod._compile(ts.transpileModule(read(path),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
 }).outputText,path);
 return mod.exports;
}
const footer=read('app/components/Footer.tsx');
const bottom=footer.match(/<div className="global-footer-bottom">([\s\S]*?)<\/div>/);
assert(bottom,'footer copyright row must exist');
assert(!bottom[1].includes('/pricing'),'Pricing must not float in copyright row');
assert(footer.includes('["Pricing","/pricing"]'),'Pricing must be in primary Product links');
assert(footer.includes('label:"Product and pricing"'));
function footerLinks(group){
 const prefix='const '+group+'=';
 const start=footer.indexOf(prefix);
 assert(start>=0,'missing footer section '+group);
 const end=footer.indexOf(';',start);
 return JSON.parse(footer.slice(start+prefix.length,end).replace(/,\s*\]/g,']'));
}
assert.deepEqual(footerLinks('product'),[
 ['Bank Statement Converter','/bank-statement-converter'],
 ['Pricing','/pricing'],
],'Product navigation should contain only the converter and pricing');
assert.deepEqual(footerLinks('practice'),[
 ['Personal Finance','/personal-finance'],
 ['CA Workspace','/accountant-workspace'],
],'Only Personal and CA are workspaces');
const landing=read('app/components/FeatureLanding.tsx');
for(const route of ['/pdf-to-excel','/pdf-to-csv','/pdf-to-json','/image-to-excel','/image-to-csv','/image-to-json','/bank-statement-to-excel','/budget-tracker','/net-worth-tracker']){
 assert(landing.includes("href:'"+route+"'"),'specialised guide must remain contextually linked: '+route);
}
assert(landing.includes('directory&&<section className={styles.resources}'),'contextual guide cards render only on relevant product landings');
assert(read('app/components/FeatureLanding.module.css').includes('.resourcesGrid'),'contextual guide grid must be styled');
const publicCss=read('app/styles/system/public.css');
assert.match(publicCss,/\.reference-footer \.global-footer-bottom\{display:flex;grid-template-columns:none;justify-content:space-between/);
assert.match(publicCss,/\.reference-footer \.footer-links-desktop\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
assert.match(footer,/<details key=\{group.title\}><summary>/);
for(const route of ['/privacy','/terms','/refunds','/cookies'])assert(footer.includes('"'+route+'"'),'legal destination must remain available: '+route);

const seo=compile('lib/seo.ts');
assert.equal(seo.PUBLIC_SITE_ORIGIN,'https://bankverto.com');
const catalog=compile('lib/public-product-pages.ts');
const sitemap=compile('app/sitemap.ts',{'@/lib/seo':seo,'@/lib/public-product-pages':catalog}).default();
const robots=compile('app/robots.ts',{'@/lib/seo':seo}).default();
const routes=['/','/bank-statement-to-excel',...catalog.publicProductPages.map(page=>'/'+page.slug),'/pricing','/terms','/privacy','/refunds','/cookies','/support','/contact','/policies','/subprocessors'];
assert.deepEqual(sitemap.map(item=>new URL(item.url).pathname),routes);
assert(sitemap.every(item=>new URL(item.url).origin===seo.PUBLIC_SITE_ORIGIN));
assert.equal(sitemap[0].url,seo.homeMetadata.alternates.canonical,'sitemap homepage must exactly match canonical');
assert(sitemap.every(item=>!('lastModified' in item)),'do not fabricate modified dates');
assert.equal(robots.sitemap,seo.PUBLIC_SITE_ORIGIN+'/sitemap.xml');
assert(!robots.rules.disallow.includes('/admin'),'do not list hidden owner-only routes publicly');
for(const path of ['/api/','/auth/','/login','/signup','/dashboard','/ca','/workspaces','/transactions']){
 assert(robots.rules.disallow.includes(path),'robots must disallow private route '+path);
}
const publicFiles=[
 ['app/page.tsx','/'],
 ['app/bank-statement-to-excel/page.tsx','/bank-statement-to-excel'],
 ['app/pricing/layout.tsx','/pricing'],
 ['app/terms/layout.tsx','/terms'],
 ['app/privacy/layout.tsx','/privacy'],
 ['app/refunds/page.tsx','/refunds'],
 ['app/cookies/layout.tsx','/cookies'],
 ['app/support/layout.tsx','/support'],
 ['app/contact/page.tsx','/contact'],
 ['app/policies/layout.tsx','/policies'],
 ['app/subprocessors/page.tsx','/subprocessors'],
];
const descriptions=new Set();
const titles=new Set();
for(const [path,route] of publicFiles){
 const content=read(path);
 const value=route==='/'?seo.homeMetadata:compile(path,{
  '@/lib/seo':seo,
  'react/jsx-runtime':{jsx:()=>({}),jsxs:()=>({})},
  'next/link':()=>null,
  '../components/LegalLayout':()=>null,'../components/Brand':()=>null,
  '../components/BusinessDisclosure':()=>null,
  '../components/PublicProductGuide':()=>null,
  '@/lib/contact':{},
 }).metadata;
 assert(value,'page metadata must be exported: '+path);
 assert.equal(value.alternates.canonical,seo.PUBLIC_SITE_ORIGIN+route);
 assert.equal(value.openGraph.url,value.alternates.canonical);
 assert.equal(value.openGraph.images[0].width,1200);
 assert.equal(value.openGraph.images[0].height,630);
 assert.equal(value.twitter.card,'summary_large_image');
 assert(value.description.length>85&&value.description.length<170,
  'search snippet should be focused and useful: '+path);
 assert(!descriptions.has(value.description),'duplicate search descriptions');
 assert(!titles.has(value.title),'duplicate public page titles');
 descriptions.add(value.description);titles.add(value.title);
 assert(!value.description.includes('guarantee'));
 assert(content.includes('publicPageMetadata')||content.includes('homeMetadata'),
  'pages must explicitly share canonical metadata contract');
}
assert.equal(descriptions.size,11);
assert(!read('app/support/page.tsx').includes('export const metadata'),
 'child metadata must not override the support canonical from layout');
assert(read('app/layout.tsx').includes('metadataBase:new URL(PUBLIC_SITE_ORIGIN)'));
assert(!read('app/layout.tsx').includes('alternates:{canonical'),
 'root canonical must not be inherited by every private route');
const graph=seo.publicFinancialSoftwareSchema['@graph'];
assert.deepEqual(graph.map(e=>e['@type']),['WebSite','SoftwareApplication']);
assert(!JSON.stringify(graph).includes('aggregateRating'),'do not invent reviews');
assert(!JSON.stringify(graph).includes('"price"'),'do not invent checkout prices');
const dangerous=seo.safeJsonLd({sample:'</script><script>alert(1)</script>'});
assert(!dangerous.includes('</script>'),'structured data must not inject scripts');
assert(dangerous.includes('\\u003c/script>'),'JSON-LD must escape literal <');
assert(read('app/page.tsx').includes('type="application/ld+json"'));
const image=read('app/opengraph-image.tsx');
assert(image.includes('ImageResponse'));
assert(image.includes('width:1200,height:630'));
assert(image.includes('M4 5h16l11 11-11 11h-9l11-11-5-5H4V5Z'),'share mark must use official SVG geometry');
assert(image.includes('M32 31H16L5 20l11-11h9L14 20l5 5h13v6Z'),'share mark must include official orange path');
assert(!image.includes('>↗</div>'),'generic arrow placeholder must not return');
assert(!image.includes('customer'));
console.log('PASS footer aligned, 11 canonical/unique public pages, safe structured data, OG image, sitemap & private robots');

for(const page of catalog.publicProductPages){
 const path='/'+page.slug;
 assert(!robots.rules.disallow.some(rule=>path.startsWith(rule)),'public guide must be crawlable: '+path);
 const metadata=compile('app/'+page.slug+'/page.tsx',{'@/lib/seo':seo,'@/lib/public-product-pages':catalog,'../components/PublicProductGuide':()=>null,'../components/FeatureLanding':()=>null}).metadata;
 assert.equal(metadata.alternates.canonical,seo.PUBLIC_SITE_ORIGIN+path);
 assert(!titles.has(metadata.title),'duplicate guide title');titles.add(metadata.title);
 assert(!descriptions.has(metadata.description),'duplicate guide description');descriptions.add(metadata.description);
 assert(metadata.description.length>85&&metadata.description.length<170);
 assert(page.sections.length>=3);
}
assert.equal(new Set(sitemap.map(item=>item.url)).size,sitemap.length,'sitemap URLs must be unique');
assert(read('app/components/PublicProductGuide.tsx').includes('nonce={nonce}'),'guide schema must honor CSP');
const guidePage=read('app/components/PublicProductGuide.tsx');
const guideCss=read('app/components/PublicProductGuide.module.css');
assert(guidePage.includes('data-seo-landing={page.slug}')&&guidePage.includes('page.sections.map'),'every specialist guide renders an identifiable, crawlable page with its unique supporting content');
assert(guidePage.includes('function ConversionPreview')&&guidePage.includes('function BudgetPreview')&&guidePage.includes('function NetWorthPreview'),'secondary pages feature source-aware previews and separate planning visuals');
assert(guidePage.includes('Illustrative interface and values')&&guidePage.includes('Manually entered snapshot'),'example visuals cannot masquerade as actual customer data');
assert(guidePage.includes('safeJsonLd(schema)')&&guidePage.includes('BreadcrumbList'),'redesign retains metadata structured data and breadcrumbs');
assert(guideCss.includes('.hero{display:grid')&&guideCss.includes('@media(max-width:540px)'),'SEO guides have a visual hero and mobile layouts');
assert(guidePage.includes('className={styles.guide}')&&guidePage.includes('className={styles.guideEntry}'),'secondary pages present their unique details as a focused editorial guide');
assert(guidePage.includes('className={styles.heroHighlights}')&&guidePage.includes('className={styles.related}'),'specialist pages retain useful benefits and modest contextual navigation');
assert(!guidePage.includes('className={styles.workflow}')&&!guidePage.includes('className={styles.finalCta}')&&!guidePage.includes('className={styles.proofStrip}'),'secondary SEO pages must not repeat full flagship marketing sections');
assert(guideCss.includes('.guide{display:grid')&&guideCss.includes('.guideEntry{display:grid'),'focused guide content remains readable on desktop and mobile');
assert(guidePage.includes('className={styles.endLine}'),'visitors have one lightweight closing action');

const standaloneGuide=read('app/bank-statement-to-excel/page.tsx');
assert(standaloneGuide.includes('<PublicProductGuide page={guide}/>'),'long-form bank statement to Excel page uses the same polished public guide template');
assert(standaloneGuide.includes("slug:'bank-statement-to-excel'")&&standaloneGuide.includes('publicPageMetadata'),'long-form guide retains its canonical route and metadata');
console.log('PASS public product guides have unique canonical metadata and crawlable sitemap routes');
