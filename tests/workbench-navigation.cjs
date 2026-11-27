const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
let path='/ca/documents/synthetic',query=new URLSearchParams({workspaceId:'synthetic-workspace',clientId:'synthetic-client'});
function compile(file){const m=new Module(file,module);m.paths=module.paths;const original=m.require.bind(m);m.require=name=>name==='next/link'?{default:'a'}:name==='next/navigation'?{usePathname:()=>path,useSearchParams:()=>query}:name==='lucide-react'?{ChevronRight:()=>null}:name.endsWith('.module.css')?{default:{detail:'detail'}}:original(name);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return m.exports.default}
const Breadcrumb=compile('app/components/WorkspaceContextBar.tsx');
const render=()=>renderToStaticMarkup(React.createElement(Breadcrumb));
assert.match(render(),/href="\/ca\/documents\?workspaceId=synthetic-workspace&amp;clientId=synthetic-client"/);
path='/ca/documents';assert.equal(render(),'');
path='/accounts/synthetic';assert.match(render(),/href="\/accounts"/);assert.doesNotMatch(render(),/synthetic-client/);
const Tabs=compile('app/components/WorkbenchTabs.tsx');
const result=renderToStaticMarkup(React.createElement(Tabs,{label:'Reports',path:'/analytics',tabs:[['insights','Insights'],['reports','Reports']],active:'insights',query:{from:'2026-01-01',to:'2026-12-31',currency:'INR',accountId:'account',detail:'merchant',rank:'1'}}));
assert.match(result,/from=2026-01-01&amp;to=2026-12-31&amp;currency=INR&amp;tab=reports/);
assert.doesNotMatch(result,/accountId|rank=|detail=/);
const report=fs.readFileSync('app/(app)/reports/ReportsView.tsx','utf8');
assert.match(report,/action="\/analytics" method="get"><input type="hidden" name="tab" value="reports"/);
assert.match(report,/path="\/analytics" tab="reports"/);
const upload=fs.readFileSync('app/(app)/upload/UploadClient.tsx','utf8');
assert.match(upload,/accounts\.find\(a=>a\.active&&a\.id===requestedAccount\)/);
assert.match(upload,/accountId:activeRequestedAccount\?\.id\|\|''/);
assert.match(upload,/requestedId=embedded\?null:params\.get\('resumeId'\)/);
const caReview=fs.readFileSync('app/(app)/ca/review/ReviewView.tsx','utf8');
assert(caReview.indexOf('<SourceReview documentId={sourceReview.documentId}')<caReview.indexOf('<table className="identity-ledger'));
assert.match(caReview,/tabIndex=\{sourceRow\?\.id===x\.id\?0:-1\}/);
assert.match(caReview,/event\.key==='ArrowDown'/);
assert.match(caReview,/workspaceId=\{workspaceId\}/);
console.log('PASS CA review source ordering, keyboard navigation and workspace scope');
console.log('PASS detail-only scoped breadcrumb, report tab filters and checked personal upload destination');
(async()=>{
 const file='next.config.ts',mod=new Module(file,module);mod.paths=module.paths;
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,file);
 const redirects=await mod.exports.default.redirects();
 const expected={
  '/statements':'/transactions?tab=statements','/merchant-memory':'/transactions?tab=merchants',
  '/budgets':'/plan?tab=budgets','/subscriptions':'/plan?tab=subscriptions','/reports':'/analytics?tab=reports',
  '/billing':'/settings?tab=billing','/billing/upgrade':'/settings?tab=billing&billingView=plans',
  '/ca/review':'/ca/books?tab=review','/ca/reconciliation':'/ca/books?tab=reconciliation','/ca/invoices':'/ca/books?tab=invoices',
  '/ca/ledger':'/ca/tally?tab=mapping','/ca/rules':'/ca/tally?tab=rules','/ca/audit':'/ca/reports?tab=activity',
  '/ca/billing':'/ca/settings?tab=billing','/ca/billing/upgrade':'/ca/settings?tab=billing&billingView=plans','/ca/support':'/ca/settings?tab=support',
 };
 for(const [source,destination] of Object.entries(expected)){
  assert(redirects.some(r=>r.source===source&&r.destination===destination&&!r.permanent),source+' must keep a canonical compatibility alias');
  assert(!fs.existsSync('app/(app)'+source+'/page.tsx'),source+' must not be a duplicate page');
  assert(fs.existsSync('app/(app)'+destination.split('?')[0]+'/page.tsx'),destination+' must have an actual workbench');
 }
 for(const p of ['/cookies','/subprocessors']){
  assert(redirects.some(r=>r.source===p&&r.destination==='/privacy#'+p.slice(1)));
  assert(!fs.existsSync('app/(public)'+p+'/page.tsx'));
 }
 const privacy=fs.readFileSync('app/(public)/privacy/page.tsx','utf8');
 assert(privacy.includes('<CookiePolicy/>')&&privacy.includes('<ProviderDisclosures/>'));
 assert.match(fs.readFileSync('app/(public)/privacy/CookiePolicy.tsx','utf8'),/id="cookies"[\s\S]+AnalyticsPreferenceButton/);
 assert.match(fs.readFileSync('app/(public)/privacy/ProviderDisclosures.tsx','utf8'),/id="subprocessors"[\s\S]+Cloudflare/);
 assert(fs.existsSync('app/(app)/support/page.tsx')&&fs.existsSync('app/(app)/policies/page.tsx'),'public help and authenticated receipt flows retained');
 console.log('PASS 16 real legacy aliases, retained statement detail, consolidated privacy disclosures');
})().catch(error=>{console.error(error);process.exitCode=1});
