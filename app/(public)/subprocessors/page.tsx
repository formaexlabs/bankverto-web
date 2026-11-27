import Link from 'next/link';
import LegalLayout from '../../components/LegalLayout';
import {publicPageMetadata} from '@/lib/seo';

export const metadata={...publicPageMetadata({path:'/subprocessors',title:'Service providers & data processing | Bankverto',description:'See which providers support Bankverto, what information they handle, and what to check before supplying client records or restricted financial data.'}),robots:{index:false,follow:true}};

export default function Providers(){
 return <LegalLayout title="Service providers" version="November 22, 2026"
  summary="These providers support the service. Their role depends on the feature you use. This list describes data handling; it is not evidence of a signed processing agreement or a guarantee of a particular storage region.">
  <h2>Providers and information</h2>
  <dl className="policy-facts">
   <div><dt>Supabase</dt><dd>Account authentication, database and private file storage. Handles account details, workspace records, uploaded files and extracted data. The primary Bankverto database is hosted in India. <a href="https://supabase.com/privacy" target="_blank" rel="noopener noreferrer">Supabase privacy notice</a> · <a href="https://supabase.com/legal/customer-resources/data-processing-addendum" target="_blank" rel="noopener noreferrer">Processing terms</a>.</dd></div>
   <div><dt>Vercel</dt><dd>Application hosting, processing services and job delivery. Handles service requests and the data needed to execute the requested processing. Hosting or operational processing may take place outside India. <a href="https://vercel.com/legal/privacy-policy" target="_blank" rel="noopener noreferrer">Vercel privacy notice</a> · <a href="https://vercel.com/legal/dpa" target="_blank" rel="noopener noreferrer">Processing terms</a>.</dd></div>
   <div><dt>Cloudflare Workers AI</dt><dd>Statement extraction and transaction-description enrichment. Extraction uses statement page images, embedded text, and consented generic spreadsheet records, which may contain personal and financial details. Enrichment uses selected narration and merchant context. <a href="https://developers.cloudflare.com/workers-ai/platform/data-usage/" target="_blank" rel="noopener noreferrer">Workers AI data use</a>.</dd></div>
   <div><dt>PostHog</dt><dd>Optional consent-based website and product navigation analytics. Receives only allowlisted page categories, workspace category, pseudonymous visitor/session identifiers and a coarse referral category; not bank statements or transaction contents. The configured analytics project uses the US region. <a href="https://posthog.com/privacy" target="_blank" rel="noopener noreferrer">PostHog privacy notice</a>.</dd></div>
   <div><dt>Razorpay</dt><dd>Payment checkout and subscription processing when used. Receives information required for payment and provides payment references/status to Bankverto. Razorpay also handles information under its own legal and payment obligations; it is not a subprocessor for every activity it performs. <a href="https://razorpay.com/privacy-policy/" target="_blank" rel="noopener noreferrer">Razorpay privacy notice</a>.</dd></div>
  </dl>
  <h2>Professional and regulated records</h2>
  <p>A CA practice determines the purposes for its client processing and which members may access the records. If you need controller–processor terms, a US financial-services vendor contract, a transfer assessment or a particular residency arrangement, <Link href="/contact#privacy">contact us before uploading those records</Link>. A provider’s public terms or certification does not establish that Bankverto has completed your required agreement.</p>
  <h2>Locations and onward providers</h2>
  <p>The primary database location does not describe every place data may be processed. Providers may use their own infrastructure and onward providers under their terms. Ask us for the processing details relevant to your intended use; do not assume information remains in your country or that a required international transfer safeguard has already been completed.</p>
  <h2>Questions and changes</h2>
  <p>Use the <Link href="/contact#privacy">privacy contact</Link> for provider questions or an objection concerning a proposed use. Any notice, authorization or objection procedure in a separately agreed processing contract also applies. The <Link href="/privacy">Privacy Policy</Link> explains processing choices, deletion and rights requests.</p>
 </LegalLayout>;
}
