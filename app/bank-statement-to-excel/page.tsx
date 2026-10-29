import {headers} from 'next/headers';
import Link from 'next/link';
import Brand from '../components/Brand';
import {publicPageMetadata,safeJsonLd,PUBLIC_SITE_ORIGIN} from '@/lib/seo';

export const metadata=publicPageMetadata({
 path:'/bank-statement-to-excel',
 title:'Convert Bank Statements to Excel & CSV | Bankverto',
 description:'Convert PDF bank statements to Excel or CSV. Learn how to check dates, debit and credit amounts, review bank narration and prepare records for accounting.',
});

export default async function StatementToExcel(){
 const nonce=(await headers()).get('x-nonce')||undefined;
 const schema={
  '@context':'https://schema.org','@type':'WebPage',
  name:'Convert bank statements to Excel and CSV',
  url:PUBLIC_SITE_ORIGIN+'/bank-statement-to-excel',
  isPartOf:{'@id':PUBLIC_SITE_ORIGIN+'/#website'},
 };
 return <main className="shell legal-page">
  <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(schema)}}/>
  <nav className="nav" aria-label="Guide navigation"><Brand/><Link href="/pricing">Pricing</Link><Link href="/contact">Contact</Link></nav>
  <article className="card legal-card">
   <header className="policy-heading"><div><p className="muted">BANK STATEMENT CONVERSION</p><h1>From bank statement to a reviewable spreadsheet.</h1></div></header>
   <div className="policy-body">
    <p>Convert a statement into transaction rows, check the result against the original, and export to Excel or CSV. Bankverto provides Personal and CA workspaces so records stay in the right account or client context.</p>
    <p><Link href="/upload">Upload a statement</Link> · <Link href="/pricing">Compare plans and limits</Link></p>
    <h2>1. Start with the best available source</h2>
    <p>Download the original statement from your bank when possible. A digital PDF usually contains clearer text than a screenshot of a printed statement. CSV and supported native statement files can also avoid OCR errors. Scanned PDFs and JPG or PNG images depend on the quality and legibility of the source.</p>
    <p>Keep page order intact. Include the full transaction table rather than cropping away column headings, opening balances or the date range. If a PDF requires a password, use the password prompt in the upload workflow. Never provide your banking login or OTP.</p>
    <h2>2. Select the correct workspace</h2>
    <p>Sign in before uploading. Choose the financial account in your Personal workspace, or the correct client in your CA workspace. This keeps transaction review, exports and usage associated with the intended records. Upload limits and available features depend on the selected plan.</p>
    <h2>3. Review the extracted transactions</h2>
    <p>Check the first and last transaction dates, transaction count, debit and credit direction, amounts and running balances where available. Review any flagged or uncertain rows. Compare the transaction description with the original bank narration; references and bank abbreviations may need interpretation rather than being treated as merchant names.</p>
    <p>A spreadsheet that opens successfully is not proof that every transaction was extracted correctly. Look for missing pages, repeated rows, foreign-currency entries and transactions split across page boundaries. Correct uncertain values before using the export for reconciliation, tax work or bookkeeping.</p>
    <h2>4. Choose Excel or CSV</h2>
    <p>Use Excel when you want a workbook for filtering, sorting and reviewing transactions. Use CSV when the receiving application expects a plain table. CSV does not preserve workbook formatting, formulas or multiple sheets. When importing CSV, select UTF-8 and check how your application interprets dates and decimal separators.</p>
    <p>Download from the statement or transaction view after review. Keep the column headers and confirm the export covers the intended statement or date range. Accounting imports may require a separate mapping step; an Excel or CSV export is not a direct connection to QuickBooks or Xero.</p>
    <h2>Privacy and source retention</h2>
    <p>Bankverto uses private storage for uploaded statements and removes successful source documents after processing. Extracted records remain available for review and export. Failed processing may retain a source for recovery. Keep your own original if you need it for future checks. Read the <Link href="/privacy">privacy policy</Link> and <Link href="/subprocessors">service provider information</Link> before uploading sensitive records.</p>
    <h2>For accountants and CA practices</h2>
    <p>Review one client and period at a time, reconcile the exported totals, and check your destination application’s import requirements. Before importing a full accounting file, test a small sample and check duplicate-import behaviour. Conversion supports your review; it does not replace professional judgement or guarantee acceptance by another application.</p>
    <p><Link href="/upload">Convert your statement</Link> · <Link href="/support">Get help with an extraction</Link></p>
   </div>
  </article>
 </main>;
}
