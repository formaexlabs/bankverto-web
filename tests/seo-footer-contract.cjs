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
 ['Features','/features'],
 ['Pricing','/pricing'],
],'Product footer should only expose the Features overview and Pricing');
assert.deepEqual(footerLinks('practice'),[
 ['Personal Finance','/personal-finance'],
 ['CA Workspace','/accountant-workspace'],
 ['Subscription Tracker','/personal-finance/subscription-tracker'],
 ['Money Assistant','/personal-finance/ai-money-assistant'],
],'Workspace links include their relevant finance features, not converter links');
assert.deepEqual(footerLinks('trust'),[['Help','/support'],['Contact','/contact']],'Support footer should not repeat policy directories or provider disclosures');
assert.deepEqual(footerLinks('legal'),[['Privacy policy','/privacy'],['Terms & software licence','/terms'],['Refunds & cancellation','/refunds']],'Public legal bar should stay concise and clear');
assert(footer.includes('{title:"Support",label:"Help and contact",links:trust}'),'public support section uses a focused name');
assert(read('app/(public)/privacy/page.tsx').includes('<Link href="/privacy#cookies">Cookie Policy</Link>'),'Cookie Policy must remain discoverable from Privacy');
assert(read('app/(public)/privacy/page.tsx').includes('href="/privacy#subprocessors"'),'provider disclosures remain discoverable from Privacy');
const landing=read('app/components/FeatureLanding.tsx');
assert(landing.includes('<Link href="/features">Features</Link>'),'flagship headers link to the Features hub');
assert(!landing.includes('>Converter</Link>'),'converter must not appear as a duplicate top-level header tab');
assert(read('app/(public)/features/page.tsx').includes('href="/" className={styles.sectionLink}>Open the statement converter'),'Features links directly to the canonical converter homepage');

assert(!landing.includes('resourceDirectories'),'retired format listings must not clutter flagship pages');
const publicCss=styleSection('system/public.css','public');
const supportCss=styleSection('system/public.css','app-shell');
assert.match(supportCss,/\.reference-footer \.footer-links-desktop\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
assert.match(publicCss,/\.reference-footer \.global-footer-bottom\{display:flex;grid-template-columns:none;justify-content:space-between/);
assert.match(publicCss,/\.reference-footer \.footer-links-desktop\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
assert.match(footer,/<details key=\{group.title\}><summary>/);
assert(!footerLinks('converters').some(([,href])=>href.startsWith('/personal-finance/')),'finance tools must not be grouped under converters');
for(const route of ['/privacy','/terms','/refunds'])assert(footerLinks('legal').some(([,href])=>href===route),'essential legal destination must be present in public footer: '+route);

const seo=compile('lib/seo.ts');
assert.equal(seo.PUBLIC_SITE_ORIGIN,'https://bankverto.com');
const catalog=compile('lib/public-product-pages.ts');
const topics=compile('lib/personal-finance-topics.ts');
const topicPaths=[topics.subscriptionTracker.path,topics.aiMoneyAssistant.path];
const guides=compile('lib/statement-conversion-guides.ts');
const guidePaths=guides.statementConversionGuides.map(guide=>guide.path);
const banks=compile('lib/bank-converter-guides.ts');
const importGuides=compile('lib/statement-import-guides.ts');
const bankPaths=['/converters',...banks.bankConverterGuides.map(g=>'/converters/'+g.slug),...importGuides.statementImportGuides.map(g=>'/guides/'+g.slug)];
for(const guide of banks.bankConverterGuides){
 const title=guide.title+' | Bankverto';
 assert(title.length<=60,'bank converter title should stay within 60 characters: '+title);
 assert(guide.description.length<=160,'bank converter description should stay within 160 characters: '+guide.slug);
}
for(const guide of importGuides.statementImportGuides){
 const title=guide.title+' | Bankverto';
 assert(title.length<=60,'workflow guide title should stay within 60 characters: '+title);
 assert(guide.description.length<=160,'workflow guide description should stay within 160 characters: '+guide.slug);
}
assert(read('app/(app)/policies/layout.tsx').includes('robots:{index:false,follow:true}'),'internal policy management page remains intentionally noindex');

assert.equal(banks.bankConverterGuides.length,21);
const sitemap=compile('app/sitemap.ts',{'@/lib/seo':seo,'@/lib/public-product-pages':catalog,'@/lib/personal-finance-topics':topics,'@/lib/statement-conversion-guides':guides,'@/lib/bank-converter-guides':banks,'@/lib/statement-import-guides':importGuides}).default();
const robots=compile('app/robots.ts',{'@/lib/seo':seo}).default();
const routes=['/','/features',...catalog.publicProductPages.map(page=>'/'+page.slug),...topicPaths,...guidePaths,...bankPaths,'/pricing','/support','/contact'];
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
 ['app/(public)/page.tsx','/'],
 ['app/(public)/features/page.tsx','/features'],
 ['app/(public)/pricing/layout.tsx','/pricing'],
 ['app/(public)/terms/layout.tsx','/terms'],
 ['app/(public)/privacy/layout.tsx','/privacy'],
 ['app/(public)/refunds/page.tsx','/refunds'],
 ['app/(app)/support/layout.tsx','/support'],
 ['app/(public)/contact/page.tsx','/contact'],
 ['app/(app)/policies/layout.tsx','/policies'],
];
const descriptions=new Set();
const titles=new Set();
for(const [path,route] of publicFiles){
 const content=read(path);
 const value=route==='/'?seo.homeMetadata:compile(path,{
  '@/lib/seo':seo,
  'react/jsx-runtime':{jsx:()=>({}),jsxs:()=>({})},
  'next/link':()=>null,
  '../../components/LegalLayout':()=>null,'../../components/Brand':()=>null,
  '../../components/BusinessDisclosure':()=>null,
  '../../components/PublicWorkspacesMenu':()=>null,
  '../../components/BenefitReveal':()=>null,
  './FeaturesPage.module.css':{},
  'next/headers':{headers:async()=>({get:()=>null})},
  'lucide-react':{},
  '@/lib/contact':{},
  '@/lib/statement-conversion-guides':guides,
  '@/lib/personal-finance-topics':topics,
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
assert.equal(descriptions.size,9);
assert(!read('app/(app)/support/page.tsx').includes('export const metadata'),
 'child metadata must not override the support canonical from layout');
assert(read('app/layout.tsx').includes('metadataBase:new URL(PUBLIC_SITE_ORIGIN)'));
assert(!read('app/layout.tsx').includes('alternates:{canonical'),
 'root canonical must not be inherited by every private route');
const graph=seo.publicFinancialSoftwareSchema['@graph'];
assert.deepEqual(graph.map(e=>e['@type']),['Organization','WebSite','SoftwareApplication','ItemList']);
assert(!JSON.stringify(graph).includes('aggregateRating'),'do not invent reviews');
assert.equal(graph.find(e=>e['@type']==='SoftwareApplication').offers.price,'0','only advertise actual free access');
const dangerous=seo.safeJsonLd({sample:'</script><script>alert(1)</script>'});
assert(!dangerous.includes('</script>'),'structured data must not inject scripts');
assert(dangerous.includes('\\u003c/script>'),'JSON-LD must escape literal <');
assert(read('app/(public)/page.tsx').includes('type="application/ld+json"'));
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
 const metadata=compile('app/(public)/'+page.slug+'/page.tsx',{'@/lib/seo':seo,'@/lib/public-product-pages':catalog,'../../components/PublicWorkspacesMenu':()=>null,
  './FeaturesPage.module.css':{},
  'next/headers':{headers:async()=>({get:()=>null})},
  'lucide-react':{},'../../components/FeatureLanding':()=>null}).metadata;
 assert.equal(metadata.alternates.canonical,seo.PUBLIC_SITE_ORIGIN+path);
 assert(!titles.has(metadata.title),'duplicate guide title');titles.add(metadata.title);
 assert(!descriptions.has(metadata.description),'duplicate guide description');descriptions.add(metadata.description);
 assert(metadata.description.length>85&&metadata.description.length<170);
 assert(page.sections.length>=3);
}
for(const path of topicPaths){
 assert(!robots.rules.disallow.some(rule=>path.startsWith(rule)));
 const {metadata}=compile('app/(public)'+path+'/page.tsx',{
  '@/lib/seo':seo,'@/lib/personal-finance-topics':topics,'../PersonalFinanceTopic':()=>null,
 });
 assert.equal(metadata.alternates.canonical,seo.PUBLIC_SITE_ORIGIN+path);
 assert(!titles.has(metadata.title));titles.add(metadata.title);
 assert(!descriptions.has(metadata.description));descriptions.add(metadata.description);
}
assert.equal(new Set(sitemap.map(item=>item.url)).size,sitemap.length,'sitemap URLs must be unique');
const features=read('app/(public)/features/page.tsx');
const featureStyles=read('app/(public)/features/FeaturesPage.module.css');
const config=read('next.config.ts');
assert(features.includes("path:'/features'")&&features.includes('data-features-page'),'the Features hub must have canonical metadata and a public page');
assert(features.includes('safeJsonLd(schema)')&&features.includes('nonce={nonce}')&&features.includes('BreadcrumbList'),'Features structured data must be secure and crawlable');
for(const anchor of ['convert','photos-and-scans','save-as-spreadsheet','other-file-formats','personal','clients'])assert(features.includes('id="'+anchor+'"'),'missing contextual Features section '+anchor);
assert(features.includes("id:'budgets'")&&features.includes('personalFeatures.map')&&features.includes('practiceFeatures.map')&&features.includes('questions.map'),'Features covers converter, Personal and CA work with a retained budget anchor');
assert(featureStyles.includes('.hero{display:grid')&&featureStyles.includes('@media(max-width:520px)'),'Features must be responsive');
const retired={
 '/bank-statement-converter':'/',
 '/pdf-to-excel':'/features/pdf-bank-statement-converter',
 '/pdf-to-csv':'/features/pdf-bank-statement-converter',
 '/pdf-to-json':'/features/pdf-bank-statement-converter',
 '/image-to-excel':'/features/image-bank-statement-converter',
 '/image-to-csv':'/features/image-bank-statement-converter',
 '/image-to-json':'/features/image-bank-statement-converter',
 '/budget-tracker':'/features#budgets',
 '/net-worth-tracker':'/personal-finance',
 '/bank-statement-to-excel':'/features/pdf-bank-statement-converter',
};
for(const [route,destination] of Object.entries(retired)){
 assert(!fs.existsSync('app/(public)'+route+'/page.tsx')&&!fs.existsSync('app/(app)'+route+'/page.tsx'),'retired route should have no independent page: '+route);
 assert(!sitemap.some(item=>new URL(item.url).pathname===route),'sitemap must not list retired page '+route);
 assert(config.includes('source: "'+route+'", destination: "'+destination+'", permanent: true'),'permanent redirect must target relevant Features content: '+route);
}
assert.deepEqual(catalog.publicProductPages.map(page=>page.slug),['personal-finance','accountant-workspace'],'only dedicated workspace pages belong in the catalog');
assert(!fs.existsSync('app/components/PublicProductGuide.tsx'),'the unused repeated SEO template should be removed');
assert(!fs.existsSync('app/components/PublicProductGuide.module.css'),'unused guide styling should be removed');
assert(!read('app/components/HomeExperience.tsx').includes('<a href="#workflow">How it works</a>'),'homepage header should not repeat its existing workflow section');
console.log('PASS central Features hub, permanent redirects, canonical public site structure and removed duplication');

const reviewExamples=compile('lib/bank-guide-review-examples.ts').bankReviewExamples;
const uniqueBanks=new Set(banks.bankConverterGuides.map(g=>g.bankSlug));
assert.equal(uniqueBanks.size,19);
assert.deepEqual(new Set(Object.keys(reviewExamples)),uniqueBanks,'every bank guide needs an explicit editorial example');
assert.equal(new Set(Object.values(reviewExamples).map(g=>g.heading)).size,uniqueBanks.size);
for(const [bank,example] of Object.entries(reviewExamples)){
 assert(example.scenario.length>100&&example.check.length>100,bank+' needs a substantive scenario and source review instruction');
 if(example.official)assert.equal(new URL(example.official[1]).protocol,'https:');
}
for(const topic of [topics.subscriptionTracker,topics.aiMoneyAssistant]){
 assert(topic.sections.length>=6);
 assert(topic.faqs.length>=5);
 assert(topic.example.rows.length>=3);
 assert(topic.related.every(([,path])=>routes.includes(path)),'topic cross-links should be canonical sitemap URLs');
}
assert(read('app/(public)/personal-finance/PersonalFinanceTopic.tsx').includes('BreadcrumbList'));
assert(read('app/(public)/pricing/page.tsx').includes('BreadcrumbList'));
assert(read('app/(public)/converters/page.tsx').includes('BreadcrumbList'));
assert(read('app/components/LegalLayout.tsx').includes('href="/privacy#subprocessors"'));
assert(read('app/components/LegalLayout.tsx').includes('href="/privacy#cookies"'));
assert(config.includes('source: "/_next/static/media/:font(')&&config.includes('key: "X-Robots-Tag", value: "noindex"'),'font files should stay renderable but not be indexed');
console.log('PASS distinct bank review scenarios, richer finance guides, canonical policy links, breadcrumb schemas and font index controls');

// Workspace links should point directly to consolidated workbenches, while public support remains crawlable.
assert(footer.includes('new URLSearchParams({tab:"support"})'));
assert(footer.includes('if(ca&&workspaceId)helpParams.set("workspaceId",workspaceId)'));
assert(footer.includes('(ca?"/ca/settings":"/settings")+"?"+helpParams.toString()'));
assert(footer.includes('<Link href="/privacy#cookies">Cookies</Link>'));
assert(!footer.includes('<Link href="/cookies">Cookies</Link>'));

require('./workspace-public-faq.cjs');

assert(seo.HOME_TITLE.length<90,'homepage title must remain bounded for search snippets');
for(const title of catalog.publicProductPages.map(page=>page.title))assert(title.length<58,'primary public title must stay below the 58-character editorial target');
