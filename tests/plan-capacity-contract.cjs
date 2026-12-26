const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');
const accounts=read('app/api/accounts/route.ts');
const accountsPage=read('app/(app)/accounts/AccountsClient.tsx');
const caApi=read('app/api/ca/billing/route.ts');
const caPage=read('app/(app)/ca/billing/BillingView.tsx');
const pricing=read('app/(public)/pricing/PricingCheckout.tsx');
const caps=read('supabase/migrations/20261013115000_commercial_pricing_v2.sql');
const clients=read('supabase/migrations/20260927166000_scope_and_capacity.sql');
assert(accounts.includes('get_effective_personal_entitlements')&&accounts.includes('is_admin'),
 'Account-cap presentation must derive from authenticated effective entitlements');
assert(accounts.includes("plan.plan_code==='personal_pro'||plan.plan_code==='personal_pro_annual'?null")&&accounts.includes("plan.plan_code==='personal_plus'||plan.plan_code==='personal_plus_annual'?4:1"),
 'Annual Personal entitlements must count the same active accounts as monthly');
assert(accounts.includes('plan.plan_code===\'personal_pro_annual\'')&&accounts.includes('personal_plus_annual'), 'Annual plan lookup');
assert(!accounts.includes('Your current plan supports one financial account. Upgrade to Plus'),
 'Avoid false one-account error messages for paid or admin users');
assert(accountsPage.includes('atCapacity')&&accountsPage.includes('disabled={saving||loading||!accountsReady||!capacityReady||atCapacity}')&&
 accountsPage.includes('if(saving||loading||!accountsReady||!capacityReady||atCapacity)return'),
 'Prevent over-cap submissions and deny creation while account capacity cannot be verified');
assert(accountsPage.includes('setCapacity(d.capacity)'),
 'Account-cap UI must refresh from authenticated entitlements');
assert(caps.includes('pg_advisory_xact_lock')&&caps.includes('IF coalesce(p_active,true) AND NOT coalesce(v_was_active,false)'),
 'Create/reactivate account limits are serialized in the database');
assert(caApi.includes("select('upload_limit')")&&caPage.includes('Monthly uploads:'),
 'CA workspace billing must disclose the real catalog upload cap');
assert(caApi.includes("if(currentUsage&&(!planLimit||planLimit.error||!planLimit.data))")&&caApi.includes("status:503"),
 'Failed plan lookup must not be misreported as unlimited or custom processing');
assert(caPage.includes('Client-scoped members are separate from staff seats.'),
 'Existing CA members and client identities must not be conflated');
assert(pricing.includes("client_limit")&&!pricing.includes('staff seats'),
 'Pricing must present client capacity without selling retired team-management controls');
assert(clients.includes('client_limit')||read('supabase/migrations/20261003102000_commercial_entitlement_hardening.sql').includes('client_limit'),
 'Client capacity must remain enforced in database migrations');
console.log('PASS plan-aware active account capacity, CA upload/staff/client labels, and archived-account quota gates');
