import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import LegalLayout from '../../components/LegalLayout';
import SupportContact from '../../components/SupportContact';
import BusinessDisclosure from '../../components/BusinessDisclosure';
import {redirect} from 'next/navigation';


export default async function Support(){
 const client=await createClient();
 const {data:{user}}=await client.auth.getUser();
 if(user)redirect('/settings?tab=support');
 return <LegalLayout title="Help & privacy requests" showContact={false} version="October 10, 2026" summary="You can contact Bankverto without creating an account or signing in. For account-specific requests, we may need to verify your identity before sharing or removing records.">
  <h2>Get help with Bankverto</h2><SupportContact/><p>For billing, privacy and complaint follow-up without signing in, review our <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link> or email us directly.</p>
  <h2>Privacy, deletion and billing</h2><p>Use the same email for access, correction, portability, deletion, processing objections or billing questions. Tell us what you need and whether the information belongs to a personal account or an organization’s workspace. Share only the details needed to identify the request.</p>
  <p>If a practice uploaded your information, identify the practice where possible so we can direct the request to the appropriate organization. You can contact us even if you no longer have access to your account.</p>
  <BusinessDisclosure/><h2>Consumer grievances</h2><p>For an Indian consumer complaint, include your request or payment reference and the outcome you seek. Complaints are to be acknowledged within 48 hours and resolved within one month. You can also contact the <a href="https://consumerhelpline.gov.in/" target="_blank" rel="noopener noreferrer">National Consumer Helpline</a>. Please use email if account access is unavailable.</p>
  <h2>Track an existing request</h2><p>Sign in to submit and track requests from your account. Email remains available if you cannot sign in.</p><Link className="btn primary" href="/login?next=/support">Sign in to track requests</Link>
 </LegalLayout>;
}
