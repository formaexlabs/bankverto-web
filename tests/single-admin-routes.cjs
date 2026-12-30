const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
const sources=[
 'app/(app)/admin/page.tsx','app/(app)/admin/coverage/page.tsx','app/(app)/admin/diagnostics/page.tsx',
 'app/api/billing/admin-status/route.ts','app/api/billing/sync-plans/route.ts'
];
for(const path of sources){
 const s=fs.readFileSync(path,'utf8');
 assert(s.includes(".rpc('is_admin')"),path+' relies on server-verified owner identity');
 assert(!s.includes("profile?.role"),path+' cannot trust a plain role label');
}
const adminPage=fs.readFileSync('app/(app)/admin/page.tsx','utf8');
assert(adminPage.includes("from './AdminWorkspace.module.css'"),'Admin uses route-scoped presentation styles');
for(const label of ['Total Users','Workspaces','Active Cycle Pages','Open Support Tickets'])
	assert(adminPage.includes(label),'activity metric remains visible: '+label);
assert(adminPage.includes('className={AdminWorkspaceStyles.kpiGrid}'),
	'all four KPI counts share one labeled metrics surface');
assert(adminPage.includes("totalUsers === null ? 'Unavailable'"),'unavailable activity counts remain explicit');
assert(!adminPage.includes('Document outcomes'),'document outcomes are not hidden in a separate disclosure');
const inbox=fs.readFileSync('app/(app)/admin/SupportInbox.tsx','utf8');
assert(inbox.includes("fetch('/api/support/messages?ticketId='"),'support conversation endpoint remains unchanged');
assert(/fetch\('\/api\/support\/messages',\s*\{\s*method:\s*'POST'/.test(inbox),'support reply endpoint remains unchanged');
assert(/fetch\('\/api\/support\/messages',\s*\{\s*method:\s*'PATCH'/.test(inbox),'support status endpoint remains unchanged');
assert.equal(fs.existsSync('app/components/AppNav.tsx'),false,'retired AppNav remains deleted');
const layoutCode=fs.readFileSync('app/(app)/admin/layout.tsx','utf8');
assert(layoutCode.includes('notFound()')&&layoutCode.includes(".rpc('is_admin')"),'all /admin pages gated on server');
const grantPlanRoute=fs.readFileSync('app/api/admin/grant-plan/route.ts','utf8');
assert(!/\.from\(['"]profiles['"]\)\.select\(['"]id,email['"]\)/.test(grantPlanRoute),'grant-plan must never query nonexistent profiles.email column');
assert(!grantPlanRoute.includes(".ilike('email'"),'grant-plan must not filter profiles by email');
assert(grantPlanRoute.includes('admin.auth.admin.listUsers('),'grant-plan resolves email via Auth admin listUsers');
assert(grantPlanRoute.includes('PLATFORM_ADMIN_USER_ID')&&grantPlanRoute.includes(".rpc('is_admin')"),'grant-plan enforces single-admin guard');
for(const caCode of ['ca_solo','ca_solo_annual','ca_practice','ca_practice_annual','ca_firm','ca_firm_annual']){
 assert(grantPlanRoute.includes(`'${caCode}'`),'grant-plan allowlist must include '+caCode);
}
assert(grantPlanRoute.includes("workspace_id: isCaPlan ? targetWorkspaceId : null"),'Personal plan grants must keep subscriptions.workspace_id = null');
assert(
 /isCaPlan\s*\?\s*baseOpenQuery\.eq\('workspace_id',\s*targetWorkspaceId\)\s*:\s*baseOpenQuery\.eq\('user_id',\s*targetUserId\)\.is\('workspace_id',\s*null\)/.test(grantPlanRoute),
 'grant-plan CA openSubs query must match by workspace_id only (not user_id) to align with subscriptions_one_ca_live',
);
assert(grantPlanRoute.includes("? 'grant_plan'"),'grant-plan must default action to grant_plan for backward compatibility');
assert(grantPlanRoute.includes("action === 'grant_payg_pages'"),'grant-plan must support grant_payg_pages action');
assert(grantPlanRoute.includes('pages > 25000')&&grantPlanRoute.includes('validityMonths > 36'),'grant_payg_pages must enforce bounds');
assert(grantPlanRoute.includes("reason: 'admin_grant'"),'grant_payg_pages must tag ledger rows with admin_grant');
assert(!grantPlanRoute.includes('target_email:'),'grant-plan must not write emails to audit_logs metadata');
const baseCss=fs.readFileSync('app/styles/base.css','utf8');
assert(baseCss.includes('.capsule-secondary {'),'base.css must define .capsule-secondary for PAYG/secondary buttons');
for(const upgradePath of ['app/(app)/ca/upgrade/UpgradeClient.tsx','app/(app)/upgrade/UpgradeClient.tsx']){
 const upgradeSrc=fs.readFileSync(upgradePath,'utf8');
 assert(upgradeSrc.includes('loadRazorpayCheckout()'),upgradePath+' must use loadRazorpayCheckout()');
 assert(!upgradeSrc.includes('strategy="lazyOnload"'),upgradePath+' must not rely on lazyOnload Razorpay Script tag');
 assert(upgradeSrc.includes('payment.failed'),upgradePath+' must handle Razorpay payment.failed');
 assert(upgradeSrc.includes('ondismiss'),upgradePath+' must handle Razorpay modal.ondismiss');
}
const migration=fs.readFileSync('supabase/migrations/20261011190000_single_platform_admin.sql','utf8');
for(const clause of ['CREATE UNIQUE INDEX one_platform_admin_role','CREATE TRIGGER enforce_platform_admin_identity',
 'CREATE TABLE bankverto_internal.platform_admin_owner','CREATE OR REPLACE FUNCTION public.is_admin()','REVOKE ALL ON SCHEMA bankverto_internal'])
 assert(migration.includes(clause),'database defense required: '+clause);
assert(!migration.includes("INSERT INTO bankverto_internal.platform_admin_owner"),'migration cannot guess account ownership');
let activeUser=null,allowed=false,error=null,readCalls=0;
const file='app/(app)/admin/layout.tsx';
const m=new Module(file,module);m.filename=file;m.paths=module.paths;
const original=m.require.bind(m);
m.require=name=>{
 if(name==='next/navigation')return{notFound:()=>{throw Error('NOT_FOUND')}};
 if(name==='@/lib/supabase/server')return{createClient:async()=>({
  auth:{getUser:async()=>({data:{user:activeUser}})},
  rpc:async method=>{assert.equal(method,'is_admin');readCalls++;return{data:allowed,error}}
 })};
 return original(name);
};
m._compile(ts.transpileModule(layoutCode,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
const render=()=>m.exports.default({children:'PRIVATE_ADMIN_CONTENT'});
(async()=>{
 await assert.rejects(render,/NOT_FOUND/);assert.equal(readCalls,0,'anonymous never invokes owner lookup');
 activeUser={id:'test-foreign'};await assert.rejects(render,/NOT_FOUND/);
 allowed=true;error={message:'database unavailable'};await assert.rejects(render,/NOT_FOUND/);
 error=null;const allowedResult=await render();
 assert.equal(allowedResult.props.children,'PRIVATE_ADMIN_CONTENT','only approved role proceeds');
 console.log('PASS server-only /admin not-found boundary and all billing/coverage owner gates');
})().catch(e=>{console.error(e);process.exitCode=1});
