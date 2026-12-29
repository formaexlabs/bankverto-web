import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRazorpayOrder,createRazorpayPlan,findRazorpayPlanByCode,razorpayKeyId,razorpaySubscriptionTotalCount} from '../lib/razorpay.ts';

process.env.RAZORPAY_KEY_ID='rzp_test_bankverto';
process.env.RAZORPAY_KEY_SECRET='secret';
process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID='rzp_test_legacy_key_id';
assert.equal(razorpayKeyId(),'rzp_test_bankverto','server key ID takes precedence');
delete process.env.RAZORPAY_KEY_ID;
assert.equal(razorpayKeyId(),'rzp_test_legacy_key_id','public key ID fallback remains compatible');
process.env.RAZORPAY_KEY_ID='rzp_test_bankverto';
delete process.env.RAZORPAY_MONTHLY_TOTAL_COUNT;
delete process.env.RAZORPAY_YEARLY_TOTAL_COUNT;

const originalFetch=globalThis.fetch;
try{
 let calls=[];
 globalThis.fetch=async(url,init={})=>{
  calls.push({url:String(url),init});
  return new Response(JSON.stringify({
   id:'plan_created',
   period:'monthly',
   interval:1,
   item:{amount:14900,currency:'INR'},
   notes:{bankverto_plan_code:'personal_plus'},
  }),{status:200,headers:{'Content-Type':'application/json'}});
 };
 const created=await createRazorpayPlan({code:'personal_plus',name:'Bankverto Plus monthly',amountPaise:14900,period:'monthly',description:'Plus'});
 assert.equal(created.id,'plan_created');
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,'https://api.razorpay.com/v1/plans');
 assert.equal(calls[0].init.method,'POST');
 const body=JSON.parse(String(calls[0].init.body));
 assert.deepEqual(body.notes,{bankverto_plan_code:'personal_plus'});
 assert.equal(body.item.amount,14900);
 assert.equal(body.item.currency,'INR');

 calls=[];
 for(const amountPaise of [0,99,100.5,-100,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]){
  await assert.rejects(()=>createRazorpayOrder({amountPaise,receipt:'bv_synthetic',notes:{}}),/at least 100 paise/);
 }
 for(const receipt of ['', 'a'.repeat(41)]){
  await assert.rejects(()=>createRazorpayOrder({amountPaise:100,receipt,notes:{}}),/receipt/);
 }
 assert.equal(calls.length,0,'invalid monetary terms never reach Razorpay');
 await createRazorpayOrder({amountPaise:100,receipt:'bv_synthetic',notes:{bankverto_user_id:'user_synthetic'}});
 assert.equal(calls[0].url,'https://api.razorpay.com/v1/orders');
 assert.deepEqual(JSON.parse(calls[0].init.body),{
  amount:100,currency:'INR',receipt:'bv_synthetic',notes:{bankverto_user_id:'user_synthetic'},
 });

 calls=[];
 globalThis.fetch=async(url)=>{
  calls.push(String(url));
  return new Response(JSON.stringify({items:[
   {id:'plan_other',period:'monthly',interval:1,item:{amount:99900,currency:'INR'},notes:{bankverto_plan_code:'unrelated'}},
   {id:'plan_plus',period:'monthly',interval:1,item:{amount:14900,currency:'INR'},notes:{bankverto_plan_code:'personal_plus'}},
  ]}),{status:200,headers:{'Content-Type':'application/json'}});
 };
 const recovered=await findRazorpayPlanByCode({code:'personal_plus',amountPaise:14900,period:'monthly'});
 assert.equal(recovered.id,'plan_plus');
 assert.equal(calls[0],'https://api.razorpay.com/v1/plans?count=100&skip=0');

 globalThis.fetch=async()=>new Response(JSON.stringify({items:[
  {id:'plan_old',period:'monthly',interval:1,item:{amount:15000,currency:'INR'},notes:{bankverto_plan_code:'personal_plus'}},
 ]}),{status:200,headers:{'Content-Type':'application/json'}});
 assert.equal(await findRazorpayPlanByCode({code:'personal_plus',amountPaise:14900,period:'monthly'}),null,'superseded plan at different price must be ignored');

 globalThis.fetch=async()=>new Response(JSON.stringify({items:[
  {id:'plan_old',period:'monthly',interval:1,item:{amount:15000,currency:'INR'},notes:{bankverto_plan_code:'personal_plus'}},
  {id:'plan_current',period:'monthly',interval:1,item:{amount:14900,currency:'INR'},notes:{bankverto_plan_code:'personal_plus'}},
 ]}),{status:200,headers:{'Content-Type':'application/json'}});
 assert.equal((await findRazorpayPlanByCode({code:'personal_plus',amountPaise:14900,period:'monthly'}))?.id,'plan_current','single exact-term match must be recovered alongside superseded plan');

 globalThis.fetch=async()=>new Response(JSON.stringify({items:[
  {id:'plan_a',period:'monthly',interval:1,item:{amount:14900,currency:'INR'},notes:{bankverto_plan_code:'personal_plus'}},
  {id:'plan_b',period:'monthly',interval:1,item:{amount:14900,currency:'INR'},notes:{bankverto_plan_code:'personal_plus'}},
 ]}),{status:200,headers:{'Content-Type':'application/json'}});
 await assert.rejects(()=>findRazorpayPlanByCode({code:'personal_plus',amountPaise:14900,period:'monthly'}),/razorpay_plan_conflict/);

 assert.equal(razorpaySubscriptionTotalCount('monthly'),120);
 assert.equal(razorpaySubscriptionTotalCount('yearly'),10);
 process.env.RAZORPAY_MONTHLY_TOTAL_COUNT='60';
 process.env.RAZORPAY_YEARLY_TOTAL_COUNT='5';
 assert.equal(razorpaySubscriptionTotalCount('monthly'),60);
 assert.equal(razorpaySubscriptionTotalCount('yearly'),5);
 process.env.RAZORPAY_MONTHLY_TOTAL_COUNT='121';
 await assert.rejects(async()=>razorpaySubscriptionTotalCount('monthly'),/between 1 and 120/);
 for(const malformed of ['12months','1.5','1e2','0x10','Infinity','NaN','-1','0','121','']) {
   process.env.RAZORPAY_MONTHLY_TOTAL_COUNT=malformed;
   if(malformed==='')assert.equal(razorpaySubscriptionTotalCount('monthly'),120);
   else await assert.rejects(async()=>razorpaySubscriptionTotalCount('monthly'),/between 1 and 120/,
      'invalid provider subscription terms must never be truncated: '+malformed);
 }
 for(const malformed of ['5years','1.5','1e1','11','0','-2']) {
   process.env.RAZORPAY_YEARLY_TOTAL_COUNT=malformed;
   await assert.rejects(async()=>razorpaySubscriptionTotalCount('yearly'),/between 1 and 10/);
 }
 process.env.RAZORPAY_MONTHLY_TOTAL_COUNT='120';
 process.env.RAZORPAY_YEARLY_TOTAL_COUNT='10';
 assert.equal(razorpaySubscriptionTotalCount('monthly'),120);
 assert.equal(razorpaySubscriptionTotalCount('yearly'),10);
 delete process.env.RAZORPAY_MONTHLY_TOTAL_COUNT;
 delete process.env.RAZORPAY_YEARLY_TOTAL_COUNT;
 console.log('PASS deferred Razorpay catalog sync is tagged, recoverable and term-checked');
}finally{
 globalThis.fetch=originalFetch;
}

const syncRoute=fs.readFileSync('app/api/billing/sync-plans/route.ts','utf8');
const activationMigration=fs.readFileSync('supabase/migrations/20261003073500_activate_billing_catalog_after_provider_sync.sql','utf8');
assert.match(syncRoute,/findRazorpayPlanByCode\(spec\)[\s\S]*plan\.razorpay_plan_id[\s\S]*providerPlan\.id/,'configured Razorpay plan IDs must be revalidated before activation');
assert.match(syncRoute,/razorpayReadinessStatus\(\)[\s\S]*apiConfigured[\s\S]*webhookConfigured[\s\S]*providerReachable/,'sync route must fail closed until Razorpay API, webhook, and connectivity are ready');
assert.match(syncRoute,/action:["']activate_catalog["']/,'provider sync must activate the local catalog only after all plans are synchronized through the trusted bridge');
assert.match(activationMigration,/count\(distinct p\.razorpay_plan_id\)/i,'activation must require distinct provider plan IDs');
assert.match(activationMigration,/revoke all on function public\.activate_billing_catalog_after_provider_sync\(\) from public, anon, authenticated/i,'activation RPC must stay service-role-only');

const changeRoute=fs.readFileSync('app/api/billing/change-plan/route.ts','utf8');
assert.match(changeRoute,/provider\?\.id[\s\S]*provider\.plan_id/,'subscription change must validate the provider response');
assert.match(changeRoute,/provider_confirmed[\s\S]*action:["']change_subscription["'][\s\S]*plan_id:target\.id[\s\S]*immediate/,'immediate provider-confirmed changes must be delegated to the trusted billing bridge');
const envExample=fs.readFileSync('.env.example','utf8');
assert.match(envExample,/^RAZORPAY_KEY_SECRET=/m);
assert.match(envExample,/^RAZORPAY_WEBHOOK_SECRET=/m);
assert.doesNotMatch(envExample,/^NEXT_PUBLIC_.*RAZORPAY.*SECRET/m,'Razorpay secret must never be exposed as a public env variable');

const statusRoute=fs.readFileSync('app/api/billing/admin-status/route.ts','utf8');
const activationPanel=fs.readFileSync('app/(app)/admin/RazorpayActivation.tsx','utf8');
assert.match(statusRoute,/\.rpc\('is_admin'\)/,'Razorpay readiness must be limited to the sole approved administrator');
assert.match(statusRoute,/razorpayReadinessStatus/,'admin readiness must verify provider connectivity server-side');
assert.match(statusRoute,/billingBridgeConfigured/,'admin readiness must verify the trusted processing billing bridge');
assert.match(statusRoute,/action:["']catalog_status["']/,'admin readiness must load inactive PAYG catalog through the trusted bridge');
assert.match(statusRoute,/readyForSync:provider\.apiConfigured&&provider\.webhookConfigured&&provider\.providerReachable[\s\S]*provider\.mode==='live'&&serverDatabaseConfigured&&processing\.ready&&checkoutConfiguration\.ready/,'catalog sync must require live provider keys, webhook, processing and technical configuration');
assert.doesNotMatch(statusRoute,/RAZORPAY_KEY_SECRET[^\n]*json/i,'secret values must never be returned');
assert.match(activationPanel,/\/api\/billing\/sync-plans/,'admin activation panel must use the hardened sync route');
assert.match(activationPanel,/serverDatabaseConfigured/,'admin activation panel must surface server billing database readiness');
assert.match(activationPanel,/disabled=\{busy\s*\|\|\s*!status\?\.readyForSync\s*\|\|\s*status\?\.activated\}/,'activation must remain unavailable until all server-side billing config is ready');

const cancelRoute=fs.readFileSync('app/api/billing/cancel-subscription/route.ts','utf8');
const changePlanRoute=fs.readFileSync('app/api/billing/change-plan/route.ts','utf8');
assert.match(cancelRoute,/billingBridgeConfigured\(\)[\s\S]*razorpayCancelSubscription[\s\S]*action:["']cancel_subscription["']/,'cancellation must establish the trusted billing bridge before the provider mutation and reconcile through it');
assert.match(changePlanRoute,/billingBridgeConfigured\(\)[\s\S]*razorpayUpdateSubscription[\s\S]*action:["']change_subscription["']/,'plan changes must establish the trusted billing bridge before the provider mutation and reconcile through it');

const commercialMigration=fs.readFileSync('supabase/migrations/20261003102000_commercial_entitlement_hardening.sql','utf8');
assert.match(commercialMigration,/code='ca_free'[\s\S]*page_limit=500|page_limit=500[\s\S]*code='ca_free'/i,'CA Free must be capped at 500 pages');
assert.match(commercialMigration,/seat_limit=1[\s\S]*client_limit=5/i,'CA Free must cap seats and clients');
assert.match(commercialMigration,/has_plan_feature\(\(select auth\.uid\(\)\),workspace_id,'custom_rules'\)/i,'custom rules must be database-paywalled');
assert.match(commercialMigration,/has_plan_feature\(\(select auth\.uid\(\)\),workspace_id,'ledger_mapping'\)/i,'ledger mappings must be database-paywalled');
assert.match(commercialMigration,/p_feature_key:'document_requests'|document_requests/i,'document requests must be represented in the commercial gate');
const assistantRoute=fs.readFileSync('app/api/assistant/route.ts','utf8');
const processRoute=fs.readFileSync('app/api/process/route.ts','utf8');
const exportsLib=fs.readFileSync('lib/exports/request.ts','utf8');
assert.match(assistantRoute,/consume_api_quota[^\n]*assistant/,'Money Assistant must consume its server rate bucket');
assert.match(processRoute,/consume_api_quota[^\n]*processing/,'manual processing dispatch must consume its server rate bucket');
assert.match(exportsLib,/consume_api_quota[^\n]*export/,'direct exports must consume the export rate bucket');

const collaborationMigration=fs.readFileSync('supabase/migrations/20261003103500_close_collaboration_downgrade_gaps.sql','utf8');
assert.match(collaborationMigration,/ca_document_requests_select_scoped[\s\S]*has_plan_feature\(\(select auth\.uid\(\)\),workspace_id,'document_requests'\)/i,'document-request reads must be plan-gated after downgrade');
assert.match(collaborationMigration,/workspace_invites_manager_insert[\s\S]*has_plan_feature\(\(select auth\.uid\(\)\),workspace_id,'team_roles'\)/i,'team invites must be plan-gated in RLS');
assert.equal(fs.existsSync('app/api/ca/requests/route.ts'),false,'retired document request API stays removed');
assert.equal(fs.existsSync('app/api/ca/invites/route.ts'),false,'retired invitation API stays removed');
assert.equal(fs.existsSync('lib/retired-feature-response.ts'),false,'obsolete retired helper stays removed');

const featureTierMigration=fs.readFileSync('supabase/migrations/20261003133000_feature_tier_enforcement.sql','utf8');
const pricingSource=fs.readFileSync('app/(public)/pricing/PricingCheckout.tsx','utf8');
assert.equal(fs.existsSync('app/api/budgets/route.ts'),false,'retired budgets API stays removed');
const moneyAssistant=fs.readFileSync('app/api/assistant/route.ts','utf8');
assert.match(featureTierMigration,/features=coalesce\(features,'\[\]'::jsonb\)-'api_access'/,'API access must be removed from the canonical plan catalog');
assert.match(featureTierMigration,/delete from public\.plan_feature_entitlements where feature_key='api_access'/,'API access must be removed from entitlement mirrors');
assert.doesNotMatch(pricingSource,/API access/i,'pricing must not advertise API access');
assert.match(featureTierMigration,/basic_budget_limit_reached/,'Free budgeting must have a hard database limit');
assert.match(featureTierMigration,/limit case when v_advanced then 8 else 3 end/,'analytics depth must be plan-aware in the database');
assert.match(moneyAssistant,/assistant_pro[\s\S]*assistant_advanced[\s\S]*assistant_basic/,'Money Assistant rate capacity must be tier-aware');
assert.match(moneyAssistant,/historyDays=longRange===true\?3650:advanced===true\?730:90/,'Money Assistant history must expand by tier');



const billingBridge=fs.readFileSync('lib/billing-bridge.ts','utf8');
const createSubscriptionRoute=fs.readFileSync('app/api/billing/create-subscription/route.ts','utf8');
const createPaygRoute=fs.readFileSync('app/api/billing/create-payg-order/route.ts','utf8');
const verifyCheckoutRoute=fs.readFileSync('app/api/billing/verify-checkout/route.ts','utf8');
const webhookRoute=fs.readFileSync('app/api/billing/webhook/route.ts','utf8');
const billingRouteSources=[syncRoute,cancelRoute,changePlanRoute,createSubscriptionRoute,createPaygRoute,verifyCheckoutRoute,statusRoute].join('\n');
const serviceAdmin=fs.readFileSync('lib/supabase/service-admin.ts','utf8');
const webhookReconciliation=fs.readFileSync('lib/billing/webhook-reconciliation.ts','utf8');
assert.match(billingBridge,/^import ['"]server-only['"][\s\S]*createServiceAdmin/,'billing writes require the server-only database client');
assert.doesNotMatch(billingBridge,/\bserviceBridgeConfiguration\b|\/v1\/internal\/billing/);
assert.doesNotMatch(billingRouteSources,/createAdminClient|adminClientConfigured|service-admin|SUPABASE_SERVICE_ROLE_KEY/,'checkout and catalog routes must continue to use the trusted billing bridge');
assert.match(createSubscriptionRoute,/action:["']reserve_subscription["'][\s\S]*action:["']set_subscription_provider["']/,'subscription checkout must reserve and reconcile through the trusted bridge');
assert.match(createPaygRoute,/action:\s*["']reserve_payg["'][\s\S]*action:\s*["']set_payg_order["']/,'PAYG checkout must reserve and reconcile through the trusted bridge');
assert.match(verifyCheckoutRoute,/verifyRazorpayOrderSignature[\s\S]*action:["']authorize_payment["']/,'verified order signatures must reconcile through the trusted bridge');
assert.match(webhookRoute,/verifyRazorpayWebhook\(raw, signature\)[\s\S]*await reconcileVerifiedBillingWebhook\(verified\)/,'the authenticated webhook reconciles directly');
assert.doesNotMatch(webhookRoute,/\bbillingBridge\b/,'webhook reconciliation has no Modal dependency');
assert.match(serviceAdmin,/^import ['"]server-only['"][\s\S]*process\.env\.SUPABASE_SERVICE_ROLE_KEY/,'the service-role client must remain server-only');
assert.match(webhookReconciliation,/^import ['"]server-only['"][\s\S]*db\.rpc\('apply_billing_webhook'/,'direct reconciliation must use the existing privileged database procedure');
assert.match(envExample,/^SUPABASE_SERVICE_ROLE_KEY=(?:<[^>]*>)?$/m,'the sample must use a placeholder rather than a real credential');
assert.doesNotMatch(envExample,/^NEXT_PUBLIC_.*SUPABASE.*SERVICE_ROLE.*=/m);

assert.equal(fs.existsSync('lib/supabase/admin.ts'),false,'obsolete frontend service-role helper must stay removed');


const refundMigration=fs.readFileSync('supabase/migrations/20261006174500_reconcile_razorpay_refunds.sql','utf8');
assert.match(refundMigration,/refund\.processed/,'refund webhook must reconcile payment state');
assert.match(refundMigration,/partially_refunded[\s\S]*refunded/,'refund reconciliation must distinguish partial and full refunds');
assert.match(refundMigration,/payg_refund_reversal/,'full PAYG refunds must reverse purchased page credits');
assert.match(refundMigration,/payment_transaction_id, reason/,'PAYG ledger must permit one purchase and one refund reversal per payment without duplicates');

const razorpaySource=fs.readFileSync('lib/razorpay.ts','utf8');
assert.match(razorpaySource,/RAZORPAY_REQUIRED_WEBHOOK_EVENTS[\s\S]*refund\.processed/,'Razorpay webhook contract must include refund processing');
assert.match(statusRoute,/razorpayWebhookRequirements/,'admin readiness must expose the exact webhook endpoint and required events');
assert.match(activationPanel,/Webhook endpoint[\s\S]*status\.webhook\.events/,'admin activation panel must show the provider webhook contract');

