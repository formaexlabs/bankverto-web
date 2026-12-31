const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8').replace(/\s+/g,' ');

// Legal policy constants stay pinned and synced with formatting on main.
const policy=read('lib/legal-policy.ts');
assert(policy.includes('TERMS_VERSION = "2026-11-01"'),'TERMS_VERSION must match active consent records');
assert(policy.includes('PRIVACY_VERSION = "2026-11-01"'),'PRIVACY_VERSION must match active consent records');
assert(policy.includes('POLICY_DISPLAY_VERSION = "2026-12-30"'),'POLICY_DISPLAY_VERSION must stay defined');
assert(policy.includes('PROCESSING_NOTICE_VERSION = "2026-11-22-groq-vision-6"'),'server and client agree on the upload-action notice');

// LegalDocumentLayout-based Terms & Privacy pages on main.
const terms=read('app/(public)/terms/page.tsx');
const privacy=read('app/(public)/privacy/page.tsx');
assert(terms.includes('<LegalDocumentLayout')&&terms.includes('title="Terms of Service"'),'Terms uses shared LegalDocumentLayout');
assert(terms.includes('Personal and CA plans (including Free)'),'Terms matches live Free-plan PAYG SQL enforcement');
assert(terms.includes('Refund Policy:')&&terms.includes('5–7 business days'),'Terms includes consolidated refund policy');
assert(!terms.includes('include applicable taxes')&&!terms.includes('including applicable taxes'),'no unverified total-tax claims');
assert(terms.includes('no partial-period credit or refund')&&terms.includes('Mumbai, Maharashtra'),'Terms preserves billing and governing-law disclosures');

assert(privacy.includes('<LegalDocumentLayout')&&privacy.includes('title="Privacy Policy"'),'Privacy uses shared LegalDocumentLayout');
assert(privacy.includes('Cloudflare Workers AI')&&privacy.includes('zero-data-retention'),'Privacy discloses Cloudflare Workers AI handling');
assert(privacy.includes('id: "privacy-preferences"')&&privacy.includes('Settings &rarr; Legal &amp; privacy'),'optional enhanced AI controls remain linked from Privacy');
assert(privacy.includes('id: "grievance"')&&privacy.includes('support@bankverto.com'),'grievance officer contact remains published');
assert(privacy.includes('id: "cookies"')&&privacy.includes('strictly necessary browser cookies'),'essential-only cookie model remains accurate');

// Assistant optional external-processing consent remains gated at the API boundary.
const assistantRoute=read('app/api/assistant/route.ts');
assert(assistantRoute.includes('ASSISTANT_NOTICE_VERSION')&&assistantRoute.includes('body?.aiNoticeVersion!==ASSISTANT_NOTICE_VERSION'),'external assistant processing requires current notice version');
assert(policy.includes('ASSISTANT_NOTICE_VERSION = "2026-11-27-cloudflare-2"'),'ASSISTANT_NOTICE_VERSION stays pinned');

// Historical immutable consent & notice migrations stay intact.
const noticeMigration=read('supabase/migrations/20261012182000_layered_statement_processing_notice.sql');
assert(noticeMigration.includes('2026-10-12-layered-2')&&noticeMigration.includes('2026-10-10-cloudflare-1'),'new notice version and compatibility are handled at the database boundary');
const actionMigration=read('supabase/migrations/20261012195000_upload_action_processing_request.sql');
assert(actionMigration.includes('2026-10-12-upload-action-3')&&actionMigration.includes('2026-10-12-layered-2'),'upload-action evidence is versioned and existing records remain valid');
const currentMigration=read('supabase/migrations/20261013184500_legal_policy_consent_20261013.sql');
assert(currentMigration.includes("v_terms='2026-10-13'")&&currentMigration.includes("v_privacy='2026-10-13'"),'new signup must record both current policy versions');
assert(currentMigration.includes("p_terms_version='2026-10-13'")&&currentMigration.includes("p_privacy_version='2026-10-13'"),'in-account acceptance must use current terms and privacy');
assert(currentMigration.includes("now()<'2026-10-20T00:00:00Z'"),'previous version compatibility must expire');
assert(currentMigration.includes('v_adult is distinct from true'),'signup adult confirmation stays mandatory');
assert(currentMigration.includes('revoke all on function public.record_signup_consent() from public,anon,authenticated'),'trigger must not become user-invokable');

const migration=read('supabase/migrations/20261011193000_legal_policy_version_20261011.sql');
const hardening=read('supabase/migrations/20261011193500_signup_adult_confirmation_hardening.sql');
assert(migration.includes("v_terms='2026-10-11'")&&migration.includes("v_privacy='2026-10-11'"));
assert(hardening.includes('v_adult is distinct from true'),'missing adult confirmation is denied');
assert(migration.includes("now()<'2026-10-12T00:00:00Z'"),'old version has a finite rollout window');

// Business disclosure, dedicated Policies acceptance page, and live payment gate.
const business=read('app/components/BusinessDisclosure.tsx');
assert(business.includes('Trading name:')&&business.includes('Legally responsible supplier:'));
const settings=read('app/(app)/settings/page.tsx');
const policies=read('app/(app)/policies/page.tsx');
assert(!settings.includes('PolicyAcceptance')&&!settings.includes('legal_acceptances'),'Settings stays focused on account controls');
assert(policies.includes('<PolicyAcceptance acceptedAt={acceptedAt}/>')&&policies.includes("eq('privacy_version',PRIVACY_VERSION)"),'current acceptance belongs on the dedicated Policies page');
assert(read('app/api/billing/create-subscription/route.ts').includes('liveBillingReadiness().ready'),'payments require live production configuration');
console.log('PASS tax and legal notices, current policy acceptance, signup migration and payment gate');
