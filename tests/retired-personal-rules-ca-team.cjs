// Retired from all public routes. Historical membership/RLS and the CA rule
// processing engine remain intact; only the requested features are removed.
const assert=require('node:assert/strict'),fs=require('node:fs');
for(const p of [
 'app/rules/page.tsx','app/rules/layout.tsx','app/api/personal/rules/route.ts',
 'app/(app)/ca/team/page.tsx','app/(app)/ca/team/layout.tsx','app/api/ca/team/route.ts'
])assert.equal(fs.existsSync(p),false,'retired route must not be compiled: '+p);
const nav=fs.readFileSync('app/components/AppNav.tsx','utf8');
for(const route of ['"/rules"','"/ca/team"']){
 assert(!nav.includes(route),'no sidebar, mobile or command-menu destination '+route);
}
const caSettings=fs.readFileSync('app/(app)/ca/settings/CASettingsClient.tsx','utf8');
assert(!caSettings.includes("/ca/team"),'no team shortcut in CA settings');
const pricing=fs.readFileSync('app/(public)/pricing/PricingCheckout.tsx','utf8');
for(const phrase of ['Client portal and team roles','Assign team members to clients','team allowances','staff seats'])
 assert(!pricing.includes(phrase),'pricing cannot advertise retired team management');
const access=fs.readFileSync('app/components/FeatureAccess.tsx','utf8');
assert(!access.includes('Team management'),'no retired upgrade/paywall panel');
const caRules=fs.readFileSync('app/api/ca/rules/route.ts','utf8');
assert(!caRules.includes('advanced_rules')&&!caRules.includes('/api/personal/rules'),
 'CA Rules API no longer accepts Personal route behavior');
const caRulesPage=fs.readFileSync('app/(app)/ca/rules/RulesView.tsx','utf8');
assert(!caRulesPage.includes('PersonalRules'),'CA rules UI no longer bundles Personal UI');
const migration=fs.readFileSync('supabase/migrations/20261011183000_retire_personal_rules_and_ca_team.sql','utf8');
for(const clause of [
 'DROP POLICY IF EXISTS workspace_financial_rules_owner_all',
 'CREATE POLICY ca_rules_manager_only',
 'REVOKE EXECUTE ON FUNCTION public.assign_ca_workspace_member_client',
 'REVOKE EXECUTE ON FUNCTION public.remove_ca_workspace_member',
 'REVOKE EXECUTE ON FUNCTION public.get_ca_team_directory',
 "features-'advanced_rules'"
])assert(migration.includes(clause),'migration has retirement guard: '+clause);
assert(!migration.includes('DELETE FROM'),'retirement must not delete customer records');
console.log('PASS retired Personal Rules/CA Team routes absent, no nav/settings/pricing promise, CA rule path and membership data preserved');
