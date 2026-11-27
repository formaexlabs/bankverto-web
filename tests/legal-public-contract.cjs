const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8').replace(/\s+/g,' ');
const terms=read('app/(public)/terms/page.tsx');
const privacy=read('app/(public)/privacy/page.tsx');
const refunds=read('app/(public)/refunds/page.tsx');
const cookies=read('app/(public)/privacy/CookiePolicy.tsx');
const help=read('app/(app)/support/page.tsx');
const layout=read('app/components/LegalLayout.tsx');
const disclosure=read('app/components/BusinessDisclosure.tsx');
const footer=read('app/components/Footer.tsx');
const signup=read('app/components/AuthForm.tsx');
const api=read('app/api/legal/accept/route.ts');
const migration=read('supabase/migrations/20261013184500_legal_policy_consent_20261013.sql');
const contact=read('app/(public)/contact/page.tsx');

for(const [name,document] of Object.entries({terms,privacy,refunds,cookies,help})){
  assert(document.length>1000,'public legal/support route must not be placeholder: '+name);
}
for(const doc of [terms,privacy]){
  assert(doc.includes('version="November 1, 2026"'),'material policy revisions must display their date');
}
assert(!layout.includes("version='October 10, 2026'"),
 'future legal routes cannot inherit obsolete version dates');
for(const href of ['/terms','/privacy','/refunds','/support','/contact']){
  assert(footer.includes('"' + href + '"'),'public legal and customer-care links must remain available: '+href);
}
assert(terms.includes('fixed number of billing cycles'));
assert(refunds.includes('configured billing cycles'));
assert(terms.includes("Tax treatment depends on the supplier&apos;s verified registration"));
assert(refunds.includes('statutory remedies'));
assert(help.includes('48 hours')&&help.includes('one month'),
 'consumer complaint deadlines must remain prominently stated');
assert(contact.includes('without an account')&&contact.includes('SUPPORT_EMAIL_URL'),
 'public contact must remain usable independently of authenticated Help');
assert(!contact.includes('createClient')&&!contact.includes('auth.getUser'),
 'public customer care must not depend on authentication');
assert(refunds.includes('5–7 working days')&&refunds.includes('after initiation'),
 'refund estimate must start after provider initiation, not request submission');
assert(refunds.includes('does not impose a seven-day limit on complaints'),
 'voluntary unused-purchase window must not limit statutory remedies');
assert(contact.includes('48 hours')&&contact.includes('one month')&&contact.includes('reopen'),
 'complaint deadlines and follow-up must be discoverable without sign-in');
assert(privacy.includes('<Link href="/privacy#cookies">Cookie Policy</Link>'),'Cookie Policy stays visible through Privacy');
assert(privacy.includes('href="/privacy#subprocessors"'),'service provider disclosures remain linked through Privacy');
assert(privacy.includes('href="/contact#privacy"'),
 'privacy requests must remain available without sign-in');
assert(privacy.includes('Cloudflare Workers AI as an external processor'));
assert(privacy.includes('not on-device AI'));
assert(privacy.includes('may remain despite reference redaction'));
assert(privacy.includes('You may use local summaries without sending this information'));
assert(privacy.includes('Necessary browser storage'));
assert(!privacy.includes('Cookie choices and agreement'));
assert(privacy.includes('Storage failures, unreferenced objects or provider backups'),
 'storage deletion copy must not promise immediate global erasure');
assert(privacy.includes('id="money-assistant-processing"'));
assert(privacy.includes('id="statement-processing"'));
assert(!privacy.includes(String.fromCharCode(92)+'u2019'),
 'legal pages cannot render escaped Unicode literals');
assert(cookies.includes('Only necessary cookies'));
assert(cookies.includes('Up to 30 days per refreshed cookie'));
assert(disclosure.includes("b.name&&")&&disclosure.includes("b.officer&&"),
 'never fabricate unverified supplier identity or an officer');
assert(signup.includes('confirmAdult:adult'));
assert(api.includes('validPolicyAcceptance(body)'));
assert(api.includes('accept_current_legal_terms'));
assert(migration.includes("v_terms='2026-10-13'"));
assert(migration.includes("p_terms_version='2026-10-13'"));
assert(migration.includes("now()<'2026-10-20T00:00:00Z'"));
assert(migration.includes('grant execute on function public.accept_current_legal_terms(text,text,boolean) to authenticated'));
assert(migration.includes('revoke all on function public.record_signup_consent() from public,anon,authenticated'));
console.log('PASS current policy versions, public legal links, provider disclosures, bounded billing, deletion honesty, and signup migration');
