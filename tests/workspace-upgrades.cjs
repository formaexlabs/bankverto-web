const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
function compile(path,overrides={}){
 const compiled=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const mod=new Module(path,module);mod.filename=path;mod.paths=module.paths;
 const original=mod.require.bind(mod);mod.require=(name)=>overrides[name]||(name.endsWith('.module.css')?{default:{}}:null)||(name==='./icons/iconRegistry'?compile('app/components/icons/iconRegistry.ts'):null)||(name==='next/navigation'?{useRouter:()=>({push(){},replace(){},refresh(){}}),useSearchParams:()=>new URLSearchParams()}:null)||(/^@\/app\/components\/(PageHeader|TableFrame|ActionIcon)$/.test(name)?compile(name.replace('@/','')+'.tsx'):original(name));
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
assert.equal(caNavigationMembership(memberships,'client-practice').workspace_id,'client-practice');
assert.equal(caNavigationMembership(memberships,'revoked-practice'),undefined);
assert.equal(caNavigationMembership([],''),undefined);
console.log('PASS generic CA navigation resolves the right membership and unavailable explicit selections fail closed');

const Settings=compile('app/(app)/settings/SettingsClient.tsx',{'@/lib/upload-resume':compile('lib/upload-resume.ts'),'@/lib/supabase/browser':{createClient:()=>{throw Error('unexpected auth mutation')}},'@/app/components/ThemeToggle':{ThemeSegmentedControl:()=>React.createElement('div',{'data-theme-control':'true'}),ThemeToggle:()=>React.createElement('button',{type:'button'})},'@/app/components/PolicyAcceptance':compile('app/components/PolicyAcceptance.tsx',{'@/lib/legal-policy':compile('lib/legal-policy.ts'),'@/lib/display-date':compile('lib/display-date.ts')}),'@/app/components/SemanticPrivacyPreference':compile('app/components/SemanticPrivacyPreference.tsx',{'@/lib/legal-policy':compile('lib/legal-policy.ts'),'next/link':{default:({href,children,...props})=>React.createElement('a',{...props,href},children)}})}).default;
const account={email:'test@example.com',emailConfirmed:true,createdAt:'2026-10-05T00:00:00Z'};
const PracticeSettings=compile('app/(app)/ca/settings/CASettingsClient.tsx',{
 '@/app/components/InlineConfirm':compile('app/components/InlineConfirm.tsx'),
 '@/app/components/ThemeToggle':{ThemeSegmentedControl:()=>React.createElement('div',{'data-theme-control':'true'}),ThemeToggle:()=>React.createElement('button',{type:'button'})},
 '@/lib/ca-workspace-request':compile('lib/ca-workspace-request.ts'),
}).default;
const SettingsTabs=compile('app/components/SettingsTabs.tsx',{
 'framer-motion':{motion:{span:({layoutId,transition,...props})=>React.createElement('span',props)}},
 '@/lib/motion':{SPRING_MICRO:{}},
 'next/link':{default:({href,children,...props})=>React.createElement('a',{...props,href},children)},
}).default;
const caTabBar=renderToStaticMarkup(React.createElement(SettingsTabs,{label:'Practice settings',path:'/ca/settings',tabs:[['general','General'],['billing','Plans & billing'],['security','Security'],['support','Support']],active:'general',query:{workspaceId:'practice-1'}}));
assert.match(caTabBar,/href="\/ca\/settings\?workspaceId=practice-1&amp;tab=billing"/,'managers can open practice billing from practice settings tabs');
assert.match(caTabBar,/href="\/ca\/settings\?workspaceId=practice-1&amp;tab=security"/,'CA settings tabs preserve workspaceId on Security');
assert.match(caTabBar,/href="\/ca\/settings\?workspaceId=practice-1&amp;tab=support"/,'CA settings tabs preserve workspaceId on Support');
const clientTabBar=renderToStaticMarkup(React.createElement(SettingsTabs,{label:'Practice settings',path:'/ca/settings',tabs:[['general','General'],['security','Security'],['support','Support']],active:'general',query:{workspaceId:'practice-1'}}));
assert.doesNotMatch(clientTabBar,/tab=billing/,'client users cannot access practice billing tab');
const caSettings=renderToStaticMarkup(React.createElement(PracticeSettings,{workspaceId:'practice-1',workspaceName:'Test practice',isOwner:true,canManageBilling:true}));
assert.doesNotMatch(caSettings,/href="\/ca\/team\?workspaceId=practice-1"/);
assert.doesNotMatch(caSettings,/href="\/(?:billing|dashboard)"|Invitations|Requests/);
assert.doesNotMatch(caSettings,/Plan and payments/,'General tab does not duplicate billing card');
const clientSettings=renderToStaticMarkup(React.createElement(PracticeSettings,{workspaceId:'practice-1',workspaceName:'Test practice',isOwner:false,canManageBilling:false}));
assert.doesNotMatch(clientSettings,/Upgrade practice|Practice administration|href="\/ca\/settings\?tab=billing/,'client users cannot access practice billing links');
assert.doesNotMatch(clientSettings,/Save name|Delete workspace/,'non-owner cannot manage workspace lifecycle');
assert.doesNotMatch(caSettings,/Change password|Review cookie choices|Sign out/,'CA preferences are distinct from global account settings');
assert.match(caSettings,/href="\/privacy#privacy-preferences"/,'CA settings links to account privacy choice');
assert.doesNotMatch(caSettings,/Save privacy preference|Allow enhanced AI|Withdraw enhanced AI consent/);
const personalTabBar=renderToStaticMarkup(React.createElement(SettingsTabs,{label:'Account settings',path:'/settings',tabs:[['general','General'],['billing','Plans & billing'],['security','Security'],['support','Support']],active:'general',query:{}}));
assert.match(personalTabBar,/href="\/settings\?tab=billing"/,'personal billing is available through account settings tabs');
assert.match(personalTabBar,/href="\/settings\?tab=security"/,'personal security is available through account settings tabs');
const personalSettings=renderToStaticMarkup(React.createElement(Settings,account));
assert.match(personalSettings,/href="\/privacy#privacy-preferences"/,'Personal settings links to account privacy choice');
assert.doesNotMatch(personalSettings,/Save privacy preference|Allow enhanced AI|Withdraw enhanced AI consent/);
assert.doesNotMatch(personalSettings,/Plan and payments|Help and privacy/,'General tab does not duplicate billing or support cards');
assert.doesNotMatch(personalSettings,/href="\/ca\//);
const AuthForm=compile('app/components/AuthForm.tsx',{
 '@/lib/legal-policy':compile('lib/legal-policy.ts'),
 '@/lib/disposable-email':compile('lib/disposable-email.ts'),
 '@/lib/navigation':compile('lib/navigation.ts'),
 '@/lib/motion':compile('lib/motion.ts'),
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
assert.equal(fs.existsSync('app/components/FeatureAccess.tsx'),false,'retired FeatureAccess remains deleted');
