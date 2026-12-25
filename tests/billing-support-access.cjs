// Signed-in users must reach Billing (with cancel / change plan) and Support,
// never bouncing to an upgrade page and never looping.
const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
function compile(file,overrides={}){
 const m=new Module(file,module);m.filename=file;m.paths=module.paths;const original=m.require.bind(m);
 m.require=name=>overrides[name]||(name.endsWith('.module.css')?{default:{}}:original(name));
 m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
 return m.exports;
}
const link={default:({href,children,...props})=>React.createElement('a',{...props,href},children)};
const stub=name=>({default:()=>React.createElement('div',{'data-view':name})});
const redirected=target=>{throw Object.assign(Error('redirect'),{target})};
const client={auth:{getUser:async()=>({data:{user:{id:'u1',email:'user@example.test'}}})}};

(async()=>{
 const redirects=await compile('next.config.ts').default.redirects();
 // Follow config redirects the way Next does: first match wins, query is preserved.
 function follow(start){
  let url=new URL(start,'https://bankverto.invalid');const seen=[url.pathname+url.search];
  for(;;){
   const rule=redirects.find(r=>r.source===url.pathname);
   if(!rule)return {url,seen};
   const next=new URL(rule.destination,url);
   url.searchParams.forEach((v,k)=>{if(!next.searchParams.has(k))next.searchParams.set(k,v)});
   url=next;
   assert(!seen.includes(url.pathname+url.search),'redirect loop: '+seen.join(' -> '));
   seen.push(url.pathname+url.search);
  }
 }
 const routes={
  '/settings':'/settings','/settings?tab=billing':'/settings?tab=billing','/settings?tab=support':'/settings?tab=support',
  '/billing':'/settings?tab=billing',
  '/ca/settings?tab=billing&workspaceId=w1':'/ca/settings?tab=billing&workspaceId=w1',
  '/ca/settings?tab=support':'/ca/settings?tab=support',
  '/ca/billing?workspaceId=w1':'/ca/settings?tab=billing&workspaceId=w1',
  '/ca/billing/upgrade?workspaceId=w1':'/ca/settings?tab=billing&billingView=plans&workspaceId=w1',
  '/ca/support':'/ca/settings?tab=support',
  '/support':'/support',
 };
 for(const [start,end] of Object.entries(routes)){
  const {url,seen}=follow(start);
  assert.equal(url.pathname+url.search,end,start+' resolved to '+seen.join(' -> '));
  assert(!/upgrade$/.test(url.pathname),start+' must not land on an upgrade page');
  assert(fs.existsSync('app/(app)'+url.pathname+'/page.tsx'),url.pathname+' must be a real page');
 }

 // Signed-in /support hands off to the settings support tab, which is not redirected again.
 const Support=compile('app/(app)/support/page.tsx',{'next/navigation':{redirect:redirected},'@/lib/supabase/server':{createClient:async()=>client},'next/link':link,'../../components/LegalLayout':stub('legal'),'../../components/SupportContact':stub('contact'),'../../components/BusinessDisclosure':stub('disclosure')}).default;
 await assert.rejects(Support(),e=>e.target==='/settings?tab=support');
 assert.equal(follow('/settings?tab=support').url.pathname,'/settings');

 // Both settings pages render the billing and support views for a signed-in user.
 const pageStubs={'next/navigation':{redirect:redirected},'next/link':link,'@/lib/supabase/server':{createClient:async()=>client},'@/app/components/WorkspaceUpgrade':stub('plans'),'@/app/components/BillingWorkbenchTabs':stub('billing-tabs'),'@/app/components/WorkbenchTabs':stub('tabs'),'../billing/BillingView':stub('billing'),'../support/SupportClient':stub('support'),'../../support/SupportClient':stub('support'),'./SettingsClient':stub('account')};
 const Settings=compile('app/(app)/settings/page.tsx',pageStubs).default;
 const render=async(page,query)=>renderToStaticMarkup(await page({searchParams:Promise.resolve(query)}));
 assert.match(await render(Settings,{tab:'billing'}),/data-view="billing"/);
 assert.match(await render(Settings,{tab:'support'}),/data-view="support"/);
 const workspace={workspace_id:'w1',workspace_name:'Practice',role:'owner'};
 const chain={select:()=>chain,eq:()=>chain,is:()=>chain,maybeSingle:async()=>({data:{owner_id:'u1',deletion_started_at:null}})};
 const Practice=compile('app/(app)/ca/settings/page.tsx',{...pageStubs,'next/headers':{cookies:async()=>({get:()=>undefined})},'@/lib/supabase/server':{createClient:async()=>({...client,rpc:async()=>({data:[workspace]}),from:()=>chain})},'./CASettingsClient':stub('practice')}).default;
 assert.match(await render(Practice,{tab:'billing'}),/data-view="billing"/);
 assert.match(await render(Practice,{tab:'support'}),/data-view="support"/);

 // Cancel and change plan are offered, confirmed inline, with no dialog.
 const router={useRouter:()=>({refresh(){}})};
 const InlineConfirm=compile('app/components/InlineConfirm.tsx');
 const ChangePlan=compile('app/(app)/billing/ChangePlan.tsx',{'next/link':link,'../../components/InlineConfirm':InlineConfirm});
 const Actions=compile('app/(app)/billing/SubscriptionActions.tsx',{'next/navigation':router,'next/link':link,'./ChangePlan':ChangePlan,'../../components/InlineConfirm':InlineConfirm,'@/lib/display-date':compile('lib/display-date.ts')}).default;
 const plans=[{code:'personal_plus',name:'Plus (monthly)'},{code:'personal_plus_annual',name:'Plus (yearly)'}];
 const html=props=>renderToStaticMarkup(React.createElement(Actions,{id:'s1',cancelled:false,currentCode:'personal_plus',plans,periodEnd:'2027-01-15T00:00:00Z',...props}));
 assert.match(html({}),/>Cancel subscription</);
 assert.match(html({}),/>Change plan</);
 assert.doesNotMatch(html({changeable:false}),/>Change plan</);
 assert.match(html({changeable:false}),/>Cancel subscription</,'a failing payment can still be cancelled');
 const ended=html({cancelled:true});
 assert.match(ended,/will not renew, and your access continues until 15 Jan/);
 assert.doesNotMatch(ended,/<button/);
 for(const file of ['app/components/InlineConfirm.tsx','app/(app)/billing/SubscriptionActions.tsx','app/(app)/billing/ChangePlan.tsx','app/(app)/billing/PendingCheckoutActions.tsx','app/(app)/ca/settings/CASettingsClient.tsx'])
  assert.doesNotMatch(fs.readFileSync(file,'utf8'),/ConfirmAction|createPortal|alertdialog|showModal|window\.confirm/,file+' must confirm inline');
 console.log('PASS signed-in billing, cancel, change-plan and support are reachable without upgrade redirects');
})().catch(error=>{console.error(error);process.exitCode=1});
