import type {Metadata} from 'next';
import Link from 'next/link';
import LegalDocumentLayout from '@/components/public/LegalDocumentLayout';
import {publicPageMetadata} from '@/lib/seo';

export const metadata:Metadata=publicPageMetadata({
 path:'/security',
 title:'Security | Bankverto',
 description:'How Bankverto handles your statements: access controls, file retention, processing providers and how to report a security concern.',
});

// Conservative: only behaviour that is implemented in the product. Needs legal review before publishing certifications or SLAs.
export default function SecurityPage(){
 return <LegalDocumentLayout title="Security" version="December 2, 2026" showContact={false} summary="Your statements are private to your account, original files are removed after successful processing, and you can reach us directly about any concern.">
  <h2 id="access">Access to your data</h2>
  <p>Accounts are protected by sign-in, and each workspace&apos;s records are restricted to its own members at the database level. CA workspaces keep client records separate.</p>
  <h2 id="files">Statement files</h2>
  <p>Original uploads are deleted after they are processed successfully. If processing fails, the original is kept for up to 7 days so the upload can be recovered, then removed.</p>
  <h2 id="processing">Processing providers</h2>
  <p>Statements are read by an AI model hosted by our processing provider. The current list of providers is in the <Link href="/privacy#subprocessors">privacy policy</Link>.</p>
  <h2 id="payments">Payments</h2>
  <p>Payments are handled by Razorpay. Bankverto does not store your card details.</p>
  <h2 id="report">Reporting a concern</h2>
  <p>If you believe you have found a security issue, write to us through the <Link href="/contact">contact page</Link> with the details. Please do not include real statement data in your report.</p>
 </LegalDocumentLayout>;
}
