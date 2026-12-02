import Link from 'next/link';
import LegalDocumentLayout from '@/components/public/LegalDocumentLayout';
import BusinessDisclosure from '../../components/BusinessDisclosure';
import {SUPPORT_EMAIL,SUPPORT_EMAIL_URL} from '@/lib/contact';
import {publicPageMetadata} from '@/lib/seo';

export const metadata=publicPageMetadata({
 path:'/contact',
 title:'Contact & Customer Care | BankVerto',
 description:'Contact BankVerto without signing in for customer support, refund requests, cancellation help, privacy requests and consumer complaints.',
});

export default function Contact(){
 return <LegalDocumentLayout title="Contact & customer care" version="October 23, 2026" showContact={false}
  summary="Email is available without an account. If you can sign in, Help also lets you submit a request, track replies and download a receipt.">
  <h2>Customer support</h2>
  <p>For account access, statement processing, billing or privacy help, email <a href={SUPPORT_EMAIL_URL}>{SUPPORT_EMAIL}</a>. You do not need to create an account to contact us. Signed-in users can also use <Link href="/support">Help & privacy requests</Link>.</p>
  <h2 id="billing">Payments, cancellation and refunds</h2>
  <p>Email <a href={`${SUPPORT_EMAIL_URL}?subject=BankVerto%20billing%20or%20refund%20request`}>a billing or refund request</a> with the account email used for the purchase, the Personal or CA workspace concerned, the payment reference if available, the date, the amount and a short explanation. Do not send a full bank statement as proof of payment. Read the <Link href="/refunds">Refunds & cancellation policy</Link> for eligibility and payment-provider timings.</p>
  <p>Cancel in Billing for the workspace that holds the subscription. If you cannot sign in or cancellation fails, email us promptly and state that you want to stop future renewals. A cancellation request and a refund request are separate; tell us if you need both.</p>
  <h2 id="privacy">Privacy and data requests</h2>
  <p>Email <a href={`${SUPPORT_EMAIL_URL}?subject=BankVerto%20privacy%20request`}>a privacy request</a> to ask for access, correction, export, deletion, withdrawal of consent, restriction or to raise an objection. Identify the account or practice and the records concerned using document IDs where possible. If a CA practice supplied your information, name the practice so we can route the request appropriately. We may ask for proportionate identity or authority checks before disclosing or deleting records. See the <Link href="/privacy#regional-rights">regional privacy rights</Link> for response periods and exceptions. To appeal a privacy decision, reply in the same thread or reopen your Help ticket and state “Privacy appeal”.</p>
  <h2 id="complaints">Complaints and follow-up</h2>
  <p>Put “Complaint” in your email subject and describe the problem and the outcome you seek. Indian consumer complaints are to be acknowledged within 48 hours and resolved within one month of receipt. An in-app receipt records your submission; it is not a decision on your complaint.</p>
  <p>If a response is overdue or does not address the issue, reply to the same email or reopen your Help ticket, include any existing reference and ask for a review. You can also contact the <a href="https://consumerhelpline.gov.in/" target="_blank" rel="noopener noreferrer">National Consumer Helpline</a> or approach the consumer commission with jurisdiction. Contacting BankVerto does not waive your statutory rights.</p>
  <h2>Share only what is needed</h2>
  <p>Never send passwords, OTPs, UPI PINs, card PINs, full card or bank-account numbers, or Aadhaar/PAN copies in a support message. Mask unrelated information in screenshots. BankVerto does not ask you to make another payment to receive a refund.</p>
  <BusinessDisclosure/>
 </LegalDocumentLayout>;
}
