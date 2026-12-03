const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
function compile(path,overrides={}){
 const compiled=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const mod=new Module(path,module);mod.filename=path;mod.paths=module.paths;
 const original=mod.require.bind(mod);mod.require=(name)=>overrides[name]||(name==='@/lib/motion'?{TACTILE_SPRING:{}}:null)||(name==='motion/react'?{motion:new Proxy({},{get:(_,tag)=>({layoutId,transition,...props})=>React.createElement(tag,props)})}:null)||(name.endsWith('.module.css')?{default:{}}:null)||(name==='./icons/iconRegistry'?compile('app/components/icons/iconRegistry.ts'):null)||(name==='next/navigation'?{useRouter:()=>({push(){},replace(){},refresh(){}}),useSearchParams:()=>new URLSearchParams()}:null)||(/^@\/app\/components\/(PageHeader|TableFrame|ActionIcon)$/.test(name)?compile(name.replace('@/','')+'.tsx'):original(name));
 mod._compile(compiled,path);return mod.exports;
}
const {billingDestination}=compile('lib/upgrade-routing.ts');
assert.equal(billingDestination('personal','wrong-workspace'),'/settings?tab=billing');
assert.equal(billingDestination('ca','practice-1'),'/ca/settings?tab=billing&workspaceId=practice-1');
assert.equal(billingDestination('ca','a&b'),'/ca/settings?tab=billing&workspaceId=a%26b');
const currencyHelpers=compile('lib/currencies.ts',{'./currency-data.json':{default:JSON.parse(fs.readFileSync('lib/currency-data.json','utf8'))}});
const Checkout=compile('app/(public)/pricing/PricingCheckout.tsx',{
 '@/lib/currencies':currencyHelpers,
 'next/link':{default:({href,children,...props})=>React.createElement('a',{...props,href},children)},
 '@/lib/upgrade-routing':{billingDestination},
 '@/lib/razorpay-checkout':compile('lib/razorpay-checkout.ts'),
}).default;
const plan=(code,family,amount=9900,active=true)=>({code,name:code,family,amount_inr_paise:amount,billing_interval:'monthly',page_limit:2000,upload_limit:null,seat_limit:1,client_limit:5,active,razorpay_plan_id:active?'plan_test':null});
const plans=[plan('personal_free','personal',0),plan('personal_plus','personal'),plan('ca_free','ca',0),plan('ca_solo','ca'),plan('ca_practice','ca',9900,false)];
const packs=[{code:'pages',name:'Extra pages',pages:1000,amount_inr_paise:50000,active:true}];
function render(props){return renderToStaticMarkup(React.createElement(Checkout,{plans,packs,...props}));}
assert.match(render({paymentReady:false}),/href="\/signup">Start free/,'public free CTA opens account creation');
const personal=render({lockedFamily:'personal',currentPlanCode:'personal_free',paymentReady:false});
assert.match(personal,/Free plans are available. Paid checkout is temporarily unavailable/);
assert.match(personal,/Paid plan prices are shown for comparison only/);
assert.doesNotMatch(personal,/Show free only/,'eligible plans remain visible without a free-only toggle');
assert.match(personal,/personal_plus/,'comparison includes actual catalog prices without enabling purchase');
assert.doesNotMatch(personal,/ca_solo|Workspace for billing|aria-label="Product"|Extra processing pages/);
assert.match(personal,/href="\/settings\?tab=billing">Open workspace/);
assert.doesNotMatch(personal,/>Choose plan<|Subscriptions opening after payment setup/,'deferred paid cards have no false checkout controls');
const practice=render({lockedFamily:'ca',lockedWorkspaceId:'practice-1',currentPlanCode:'ca_free',paymentReady:false});
assert.doesNotMatch(practice,/Show free only/);
assert.match(practice,/ca_solo/,'comparison includes active paid plans');
assert.doesNotMatch(practice,/ca_practice/,'inactive plans are not offered to new subscribers');
assert.doesNotMatch(practice,/personal_plus|Workspace for billing|aria-label="Product"/);
assert.match(practice,/href="\/ca\/settings\?tab=billing&amp;workspaceId=practice-1">Open workspace/);
assert.doesNotMatch(practice,/>Choose plan<|Subscriptions opening after payment setup/,'no repeated unavailable checkout controls');
const admin=render({lockedFamily:'ca',lockedWorkspaceId:'practice-1',canPurchase:false,paymentReady:true});
assert.doesNotMatch(admin,/<button(?![^>]*disabled)[^>]*>Choose plan/,'admins cannot start a purchase');
assert.doesNotMatch(admin,/<button(?![^>]*disabled)[^>]*>Buy pages/,'admins cannot buy page packs');
const subscribed=render({lockedFamily:'ca',lockedWorkspaceId:'practice-1',currentPlanCode:'ca_solo',paymentReady:true});
assert.doesNotMatch(subscribed,/Show free only/);
assert.doesNotMatch(subscribed,/>Choose plan</,'existing subscribers manage their subscription instead of creating a second one');
console.log('PASS rendered product/workspace isolation, deferred catalog, purchase permissions and subscription management');

const {caNavigationMembership}=compile('lib/ca-navigation.ts');
const memberships=[{workspace_id:'client-practice',role:'client',client_id:'client-1'},{workspace_id:'owned-practice',role:'admin'}];
assert.equal(caNavigationMembership(memberships,'').workspace_id,'owned-practice');
assert.equal(caNavigationMembership(memberships,'',true).workspace_id,'client-practice');
assert.equal(caNavigationMembership(memberships,'client-practice').workspace_id,'client-practice');
assert.equal(caNavigationMembership(memberships,'revoked-practice'),undefined);
assert.equal(caNavigationMembership([],''),undefined);
console.log('PASS generic CA navigation resolves the right membership and unavailable explicit selections fail closed');

const Settings=compile('app/(app)/settings/SettingsClient.tsx',{'@/lib/upload-resume':compile('lib/upload-resume.ts'),'@/lib/supabase/browser':{createClient:()=>{throw Error('unexpected auth mutation')}},'@/app/components/PolicyAcceptance':compile('app/components/PolicyAcceptance.tsx',{'@/lib/legal-policy':compile('lib/legal-policy.ts'),'@/lib/display-date':compile('lib/display-date.ts')})}).default;
const account={email:'test@example.com',emailConfirmed:true,createdAt:'2026-10-05T00:00:00Z'};
const PracticeSettings=compile('app/(app)/ca/settings/CASettingsClient.tsx',{
 '@/app/components/ConfirmAction':compile('app/components/ConfirmAction.tsx'),
 '@/lib/ca-workspace-request':compile('lib/ca-workspace-request.ts'),
}).default;
const caSettings=renderToStaticMarkup(React.createElement(PracticeSettings,{workspaceId:'practice-1',workspaceName:'Test practice',isOwner:true,canManageBilling:true}));
assert.match(caSettings,/href="\/ca\/settings\?tab=billing&amp;workspaceId=practice-1"/,'managers can open practice billing from practice settings');
assert.doesNotMatch(caSettings,/href="\/ca\/team\?workspaceId=practice-1"/);
assert.doesNotMatch(caSettings,/href="\/(?:billing|dashboard)"|Invitations|Requests/);
assert.match(caSettings,/href="\/ca\/settings\?tab=billing&amp;billingView=plans&amp;workspaceId=practice-1"/);
const clientSettings=renderToStaticMarkup(React.createElement(PracticeSettings,{workspaceId:'practice-1',workspaceName:'Test practice',isOwner:false,canManageBilling:false}));
assert.doesNotMatch(clientSettings,/Upgrade practice|Practice administration|href="\/ca\/settings\?tab=billing/,'client users cannot access practice billing links');
assert.doesNotMatch(clientSettings,/Save name|Delete CA workspace/,'non-owner cannot manage workspace lifecycle');
assert.doesNotMatch(caSettings,/Change password|Review cookie choices|Sign out/,'CA preferences are distinct from global account settings');
assert.match(caSettings,/href="\/privacy#privacy-preferences"/,'CA settings links to account privacy choice');
assert.doesNotMatch(caSettings,/Save privacy preference|Allow enhanced AI|Withdraw enhanced AI consent/);
const personalSettings=renderToStaticMarkup(React.createElement(Settings,account));
assert.match(personalSettings,/href="\/privacy#privacy-preferences"/,'Personal settings links to account privacy choice');
assert.doesNotMatch(personalSettings,/Save privacy preference|Allow enhanced AI|Withdraw enhanced AI consent/);
assert.match(personalSettings,/href="\/settings\?tab=billing"/,'personal billing is available through account settings');assert.match(personalSettings,/href="\/settings\?tab=billing&amp;billingView=plans"/);assert.doesNotMatch(personalSettings,/href="\/ca\//);
const AuthForm=compile('app/components/AuthForm.tsx',{
 '@/lib/legal-policy':compile('lib/legal-policy.ts'),
 '@/lib/navigation':compile('lib/navigation.ts'),
 '@/lib/supabase/browser':{createClient:()=>{throw Error('render must not create an auth client')}},
 './Brand':{default:()=>React.createElement('span',null,'Bankverto')},
}).default;
const renderAuth=(props)=>renderToStaticMarkup(React.createElement(AuthForm,props));
const signupMarkup=renderAuth({mode:'signup'});
assert.equal((signupMarkup.match(/type="radio"/g)||[]).length,0,'signup has no AI preference radios');
assert.doesNotMatch(signupMarkup,/Allow enhanced AI|standard processing only|policy-choice|semanticOptIn/,'signup does not present optional AI preference copy or payload controls');
assert.equal((signupMarkup.match(/type="checkbox"/g)||[]).length,2,'signup requires separate policy acceptance and adult confirmation');
assert.match(signupMarkup,/<button[^>]*type="submit"[^>]*disabled/);
assert.match(signupMarkup,/href="\/privacy"/,'Privacy Policy remains linked from required signup acceptance');
assert.match(signupMarkup,/Create free account/);
const signinMarkup=renderAuth({mode:'login',next:'/privacy#privacy-preferences'});
assert.doesNotMatch(signinMarkup,/type="radio"|type="checkbox"|auth-resend|Resend verification email/,'resend is absent before Supabase reports unconfirmed email');
const authSource=fs.readFileSync('app/components/AuthForm.tsx','utf8');
assert(authSource.includes("error?.code==='email_not_confirmed'"),'resend eligibility comes only from Supabase unconfirmed-email code');
assert(authSource.includes('verificationEmail&&verificationEmail.toLowerCase()===email.trim().toLowerCase()'),'resend is bound to the failed sign-in email');
assert(authSource.includes("'We could not sign you in. Check your email and password.'"),'other sign-in failures remain generic');
assert.match(signinMarkup,/next=%2Fprivacy%23privacy-preferences/);
console.log('PASS signup legal/adult gates, privacy-only AI preference, gated verification resend, and privacy sign-in return');
console.log('PASS settings billing isolation and client permission handling');
const ScopedLink=({href,children,...props})=>React.createElement('a',{...props,href:href+(href.includes('?')?'&':'?')+'workspaceId=practice-1'},children);
const AccessPanel=compile('app/components/AccessPanel.tsx',{'next/link':{default:({href,children,...props})=>React.createElement('a',{...props,href},children)}}).default;
const FeatureAccess=compile('app/components/FeatureAccess.tsx',{'../(app)/ca/CAWorkspaceLink':{default:ScopedLink},'./AccessPanel':{default:AccessPanel}}).default;
const feature={feature:'Ledger mapping',plan:'CA Solo',description:'Map categories to ledger accounts.'};
const paidGate=renderToStaticMarkup(React.createElement(FeatureAccess,feature));
assert.match(paidGate,/Plan &amp; usage/);assert.match(paidGate,/\/ca\/settings\?tab=billing&amp;workspaceId=practice-1/);assert.doesNotMatch(paidGate,/Switch workspace|Access required/);
const roleGate=renderToStaticMarkup(React.createElement(FeatureAccess,{...feature,planRequired:false}));
assert.match(roleGate,/Practice manager access required/);assert.doesNotMatch(roleGate,/Plan &amp; usage|billing\/upgrade/);
console.log('PASS inactive plan gates show plan status without misleading checkout controls');
// Practice summaries must resolve manager access before any financial queries.
(async()=>{
 async function overview({requested='practice-b',role='admin',failDocuments=false}={}){
  const queries=[];
  const client={
   auth:{getUser:async()=>({data:{user:{id:'user'}}})},
   rpc:async(name,args)=>{if(name==='get_ca_practice_workflow_status'){assert.equal(args.p_workspace,'practice-b');return {data:[],error:null}};assert.equal(name,'get_user_ca_workspaces');return {data:[{workspace_id:'practice-a',workspace_name:'Other practice',role:'admin'},{workspace_id:'practice-b',workspace_name:'Selected practice',role}],error:null}},
   from(table){
    const filters=[];const query={table,filters};queries.push(query);
    const builder={
     select(){return builder},eq(key,value){filters.push([key,value]);return builder},in(){return builder},order(){return builder},limit(){return builder},
     then(resolve,reject){return Promise.resolve(failDocuments&&table==='documents'?{data:null,count:null,error:{message:'unavailable'}}:{data:table==='documents'?[{id:'statement-1',original_filename:'Synthetic statement.pdf',status:'completed',page_count:1,created_at:'2026-10-06'}]:[],count:table==='documents'?8:2,error:null}).then(resolve,reject)}
    };return builder;
   }
  };
  const Page=compile('app/(app)/ca/page.tsx',{
   'next/link':{default:({href,children,...props})=>React.createElement('a',{...props,href},children)},
   'next/headers':{cookies:async()=>({get:()=>({value:'practice-a'})})},
   'next/navigation':{redirect:href=>{throw Error('redirect:'+href)}},
   '../../components/AppNav':{default:()=>null},
   '../../components/RefreshPage':{default:()=>React.createElement('button',null,'Refresh overview')},
   '@/lib/supabase/server':{createClient:async()=>client},
   '@/lib/display-date':{formatDate:value=>value},
   '@/lib/ca-practice-status':compile('lib/ca-practice-status.ts'),
  }).default;
  const element=await Page({searchParams:Promise.resolve({workspaceId:requested})});
  return {markup:renderToStaticMarkup(element),queries};
 }
 const selected=await overview();
 assert(selected.queries.length>0);
 assert(selected.queries.every(query=>query.filters.some(([key,value])=>key==='workspace_id'&&value==='practice-b')),'every overview query uses the authorized explicit workspace');
 assert.match(selected.markup,/\/ca\/documents\/statement-1\?workspaceId=practice-b/);
 assert.doesNotMatch(selected.markup,/href="\/(?:dashboard|transactions|billing|settings)"/,'practice overview never links to Personal records');
 const denied=await overview({requested:'revoked-practice'});
 assert.equal(denied.queries.length,0,'invalid workspace selection cannot query financial records');
 await assert.rejects(()=>overview({role:'client'}),/redirect:\/ca\/portal\?workspaceId=practice-b/,'client members are sent to their scoped portal before summary queries');
 const failed=await overview({failDocuments:true});
 assert.match(failed.markup,/<dt><a href="\/ca\/documents\?workspaceId=practice-b">Statements[\s\S]*?<\/a><\/dt><dd>—<\/dd>/,'a failed count stays unavailable and its statement drilldown remains workspace-scoped');
 assert.match(failed.markup,/Statements could not load/);
 console.log('PASS CA overview manager authorization, workspace isolation and unavailable counts');
})().catch(error=>{console.error(error);process.exitCode=1});
