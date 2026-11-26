import Link from 'next/link';
import LegalLayout from '../components/LegalLayout';

const contents=[
 ['information','Information we use'],['your-choices','Your processing choices'],['optional-analytics','Optional website analytics'],
 ['statement-processing','Statements and AI'],['retention','Retention and deletion'],
 ['international','International processing'],['rights','Your privacy rights'],
 ['regional-rights','Regional rights'],['children','Children and security'],['format-support-notice','Optional format support'],
].map(([id,label])=>({id,label}));

export default function Privacy(){
 return <LegalLayout title="Privacy policy" version="November 1, 2026" reviewed="November 22, 2026" contents={contents}
  summary="We use your information to run your account and process the records you choose. Original statements are removed after successful processing. You can review, export or delete extracted records and contact us about your privacy rights.">
  <h2 id="responsibility">Who handles your information</h2>
  <p>Bankverto is an independently operated software service using Formaexlabs as its trading name. Our <Link href="/contact#privacy">public privacy contact</Link> is available without signing in. Bankverto determines how account, billing, security and support information is used. For client records in a CA workspace, the practice determines the processing purposes and Bankverto provides the processing it requests. The practice must establish its authority to supply the records and grant access.</p>
  <p>Professional customers should contact us before uploading records that require a separate data-processing agreement, regulated service-provider terms or specific transfer arrangements. A subscription or upload acknowledgement does not by itself establish those arrangements.</p>

  <h2 id="information">Information we use and why</h2>
  <dl className="policy-facts">
   <div><dt>Account and workspace</dt><dd>Email, sign-in records and membership let us authenticate you and control access.</dd></div>
   <div><dt>Statements and records</dt><dd>Files, extracted transactions, names, dates, currencies, amounts, balances, descriptions and references provide the review, analysis and exports you request. Corrections and saved rules support future reviews.</dd></div>
   <div><dt>Practice records</dt><dd>Client details, manually entered invoices, transaction matches and audit entries support the CA practice tools selected by its managers.</dd></div>
   <div><dt>Usage and payments</dt><dd>Upload/page counts enforce allowances. Payment and subscription references support access, reconciliation, refunds and disputes.</dd></div>
   <div><dt>Support and security</dt><dd>Messages, replies, request references and service/security events help us resolve requests and investigate misuse.</dd></div>
  </dl>
  <p>Most information comes from you or the practice that supplies your records. Payment providers supply payment status and references; service providers generate operational events. Statements can include other people’s information and reveal sensitive details through payment descriptions. Supply only records you have authority to process. Never include bank passwords, card PINs or OTPs in support messages.</p>
  <p>Bankverto uses necessary cookies and browser storage for sign-in, selected workspaces and interrupted uploads or exports. Optional PostHog website analytics are disabled by default and start only with your permission. We record coarse page categories, workspace type, random analytics identifiers and limited referral categories, not financial records or full URLs with query strings. You may revoke that preference on the Cookie Policy page. We do not use advertising cookies. See the <Link href="/cookies">Cookie Policy</Link> for the types of storage, purposes and retention details.</p>

  <h2 id="your-choices">Your processing choices</h2>
  <p>The statement-processing notice below explains how uploads are handled. Choosing “Upload &amp; process” requests the processing described here; we record the notice version, document, account and time. Necessary browser storage and acceptance of general terms do not replace this processing notice. You can decline by not uploading, or stop further work through statement deletion where your role permits. Export needed records first, or contact us for help.</p>
  <p>Where EU or UK law applies, we use account and requested service information to perform our contract; service-security and fraud-prevention records for our legitimate interests in protecting the service and its users; and records required by law to meet legal obligations. We use consent where required for a particular activity. For client records, the practice establishes its own lawful basis and instructions. Withdrawing consent affects future consent-based processing and can make the related feature unavailable; it does not undo processing already lawfully completed.</p>

  <h2 id="optional-analytics">Optional website analytics</h2>
  <p>With your permission, PostHog receives non-financial page-view metadata to help us understand marketing traffic and product navigation. We suppress raw account, statement, client and workspace identifiers in page paths. PostHog is hosted in the United States; no optional analytics are sent before you consent. You can change that choice in the <Link href="/cookies">Cookie Policy</Link>. Declining does not affect core service access.</p>

  <h2 id="statement-processing">Statements and external AI</h2>
  <p>Where offered, expanded AI transaction naming and categorization is an optional, separate upload choice. Minimized narrations and debit/credit direction are sent to Cloudflare Workers AI for suggested descriptions and categories; names and other personal information can remain despite redaction. The expanded step does not send statement images, transaction amounts or balances. Leaving the option unchecked keeps the existing workflow. Previously accepted processing notices do not authorize this expanded step.</p>
  <p>Keep your original files. We delete them after successful processing and temporarily retain interrupted or failed uploads for recovery. Uploading requests statement extraction and external AI enrichment, which may occur outside India. For practice records, only upload client files you are authorised to process.</p>
  <p>Bankverto extracts statement records and uses Cloudflare Workers AI as an external processor for transaction enrichment, not on-device AI. Selected descriptions and merchant context are sent to Cloudflare. Names or other personal information may remain despite reference redaction. We do not send the original full PDF to Workers AI for this text-enrichment step. AI can make mistakes; check names, categories and extracted values against your own original.</p>
  <p>Bankverto sends images of statement pages and any embedded text from those pages to Cloudflare Workers AI to read transactions and any running balances visible on each page. The images can contain names, addresses, account identifiers, balances and transaction details. Bankverto opens password-protected PDFs before rendering pages and keeps the PDF password within Bankverto.</p>
  <h3 id="money-assistant-processing">Money Assistant</h3>
  <p>Money Assistant summaries and budget templates are calculated within Bankverto. Your question and financial totals used for these features are not sent to an external AI provider.</p>
  <p>Cloudflare’s published Workers AI terms say customer content is not used to train models. Its retention terms include legal, security and feature-specific exceptions, and operational metadata may be retained. We call Workers AI directly. This does not establish zero provider retention or India-only processing. See our <Link href="/subprocessors">service providers</Link> for their roles and notices.</p>

  <h2 id="sharing">Who can access records</h2>
  <p>Personal records are restricted to your account and authorized service administration. CA workspace owners, authorized staff and client-portal users have access according to their membership and client assignments. Supabase, Vercel and Cloudflare provide storage, hosting and processing; Razorpay handles payments when you use checkout. Information may also be disclosed where legally required or necessary to investigate abuse or protect legal rights.</p>
  <p>We do not sell personal information, share it for cross-context behavioural advertising or use it for targeted advertising. We do not use statement classification to decide lending, insurance, employment or other eligibility. There is no advertising opt-out switch to turn on: these advertising uses are not part of the service. A browser Global Privacy Control signal does not change this policy.</p>

  <h2 id="retention">Retention and deletion</h2>
  <dl className="policy-facts">
   <div><dt>Original statements</dt><dd>After extracted transactions are saved successfully, we delete originals from active file storage and remove OCR/AI recovery checkpoints. Worker temporary files are cleared when extraction ends, including errors and timeouts. Source previews and downloads are then unavailable; keep your own original.</dd></div>
   <div><dt>Interrupted or failed work</dt><dd>Failed or interrupted inputs and checkpoints have a seven-day recovery window from job creation. Existing recovery jobs receive seven days from rollout. After expiry, processing cannot resume and cleanup is queued. Active processing leases and applicable retention holds can delay erasure; holds do not extend the recovery window. You can delete a statement or request removal earlier. Failed deletions are retried; a saved transaction does not guarantee that a storage outage has already allowed cleanup to finish.</dd></div>
   <div><dt>Browser upload recovery</dt><dd>Opaque upload-resume references and encrypted transfer metadata expire after 24 hours and are cleared on sign-out or account change. Stopping a transfer preserves any saved statement; deletion is a separate action.</dd></div>
   <div><dt>Extracted records</dt><dd>Transactions and review evidence remain until you or an authorized manager delete them. Separately entered invoices remain until the manager removes them or deletes the related client/workspace. Deleting a transaction removes its invoice-match association.</dd></div>
   <div><dt>Exports</dt><dd>Background export download links expire after seven days. Keep any downloaded copy securely; deleting an account cannot recall copies already downloaded by you or another authorized recipient.</dd></div>
   <div><dt>Account and service records</dt><dd>Account details support your active account. Usage counters prevent repeat quota claims; statement deletion does not restore allowance. Acceptance records preserve the version agreed. Payment, support and audit records may remain for reconciliation, complaints, legal obligations or unresolved disputes.</dd></div>
   <div><dt>Security and backups</dt><dd>The application security-event trail is scheduled for 190-day retention. Other provider logs and backups follow their own arrangements. Storage failures, unreferenced objects or provider backups require separate reconciliation; deletion from the active application does not erase every provider copy immediately.</dd></div>
  </dl>
  <p>We assess requests against these purposes and any legal hold, explain exceptions, and can provide account-specific retention information. Provider backup rotation and restoration checks are separate from active storage deletion. We do not claim a single retention period covers every system or jurisdiction.</p>

  <h2 id="international">International processing</h2>
  <p>Our primary database is hosted in India. Hosting, AI, support and payment providers may process information elsewhere. Your location does not determine every processing location. Where Indian rules apply to sensitive financial information, transfers require the relevant protection and a necessary lawful contract or consent. Where EU or UK transfer restrictions apply, any required contractual safeguard and transfer assessment must cover the actual parties, destinations and onward transfers. A checkbox alone does not establish those safeguards.</p>
  <p>Contact us before providing records subject to a residency requirement or a restricted international transfer. We do not represent website availability, a currency selector or a provider’s certification as proof that every international processing arrangement has been completed.</p>

  <h2 id="rights">Request access, correction or deletion</h2>
  <p>Use <Link href="/support">Help & privacy requests</Link> or email our <Link href="/contact#privacy">privacy contact</Link> to request access, correction, a portable copy, deletion, restriction, objection or withdrawal of consent. Identify your account or practice and the request. We may make proportionate identity and authority checks before releasing or deleting records. Do not send an identity document unless a secure, necessary verification method has been agreed.</p>
  <p>If a practice supplied the records, it may need to respond as the organization responsible for them. We explain any referral, refusal or retention exception. To appeal or request a review, reply in the same email thread or reopen your Help ticket and say “Privacy appeal”. You do not need an active subscription to raise a request, and we do not penalize you for exercising applicable rights.</p>

  <h2 id="regional-rights">Rights in your region</h2>
  <h3>India</h3>
  <p>You can request information, correction, erasure, consent withdrawal and grievance redressal under the law that applies. DPDP Act and Rules rights apply as their relevant provisions come into force; commencement is phased. Contact us about a grievance first. Where available under the applicable law, you may then approach the Data Protection Board of India. This notice does not claim every DPDP provision is already in force.</p>
  <h3>EU, EEA and UK</h3>
  <p>Applicable rights can include access, correction, erasure, restriction, portability, objection and withdrawal of consent. Requests are ordinarily answered within one month; where the law permits an extension, we explain the reason within that first month. You can complain to your local supervisory authority or the UK Information Commissioner’s Office. Bankverto does not make solely automated decisions with legal or similarly significant effects about you.</p>
  <h3>United States</h3>
  <p>State rights vary with residence, the applicable law and its thresholds or exemptions. They may include confirming processing, access, correction, deletion, portability, limits on certain sensitive-data uses, and opting out of sale, sharing, targeted advertising or certain profiling. California residents may request disclosure of information categories, sources, purposes and recipients. Our information and sharing sections describe those activities; contact us for disclosures relevant to your account.</p>
  <p>Where a US state law applies, we follow its response and appeal deadlines, ordinarily 45 days for an initial substantive response, with permitted extensions explained. An authorized agent can contact us; we may verify both the agent’s authority and your identity as the law permits. Use the review route above if you disagree with our decision, and contact the relevant state authority where the law provides that remedy.</p>
  <h3>United Arab Emirates</h3>
  <p>Rights and transfer requirements depend on the applicable federal or free-zone framework, including any sector-specific rules. Contact us to request access, correction, deletion or review. Availability of Bankverto does not establish approval under a UAE financial-services regime.</p>

  <h2 id="children">Children, security and changes</h2>
  <p>Accounts are for adults aged 18 or older; signup requires an explicit adult confirmation. The service has no parental-consent workflow. Do not upload a child’s records or information requiring special-category consent unless the required authority and arrangements have first been established with us and, for practice records, the responsible organization.</p>
  <p>We use private storage, access controls and restricted backend credentials to reduce risk. These controls cannot guarantee perfect security. Report suspected exposure through the <Link href="/contact#privacy">privacy contact</Link>. Where notification is required, we notify the relevant organization, people or authority under the applicable obligations. We identify policy changes by version and request a new choice when required. Reading this notice is separate from agreeing to the Terms or authorizing a particular upload.</p>
  <section aria-labelledby="format-support-notice">
   <h2 id="format-support-notice">Optional format support — separate notice</h2>
   <p>Effective 29 October 2026. Notice <code>2026-10-29-format-support-1</code> applies only if you separately choose to share a copy for troubleshooting a failed statement. General policy acceptance does not authorize this upload. It is not permission for training or a certification corpus.</p>
   <p>New access expires after 14 days or when you withdraw sharing. Scheduled cleanup deletes the copy after previously issued short-lived upload tokens expire; retries can delay physical deletion. Minimal consent and support receipts remain under the account and service-record rules above.</p>
  </section>
 </LegalLayout>;
}
