import Link from 'next/link';
import {ArrowRight,FileCheck2,FileUp} from 'lucide-react';
import Brand from '../components/Brand';
import styles from '../components/FeatureLanding.module.css';
import {PUBLIC_SITE_ORIGIN,safeJsonLd} from '@/lib/seo';
import {headers} from 'next/headers';
import {statementConversionGuides} from '@/lib/statement-conversion-guides';

export default async function StatementConversionGuide({guide}: {guide: (typeof statementConversionGuides)[number]}) {
 const nonce=(await headers()).get('x-nonce')||undefined;
 const accountingExport = guide.slug === 'bank-statement-to-tally-xml';
 const faqs=[
  ['Which file should I upload?', guide.intro],
  ['Can I use a password-protected bank statement?', 'Yes, when you have the correct password and authorization to access the PDF. Enter the PDF password at the processing prompt. Bankverto does not bypass encryption.'],
  ['What happens if the source has unreadable fields?', 'Review unresolved fields using the original statement. Valid transaction rows remain available; incomplete source rows are not included in financial totals or exports until their missing fields are confirmed.'],
  ['Will Excel amounts behave like numbers?', 'Ordinary transaction amounts are stored as numeric cells in Excel. Values beyond Excel’s exact precision are preserved as text so rounding does not silently change the source amount.'],
  ['Is the original bank narration preserved?', 'The extracted source narration is retained separately from merchant or category suggestions. Compare it to the source before using the records.'],
  ['Can I export without a paid plan?', 'Sign in to see the upload allowance and export formats included in your workspace. Tally accounting exports and some other formats require an eligible plan.'],
  ['Can I import the result directly into my accounting software?', accountingExport?'Use the Tally voucher preview, map the ledger names to your actual company and validate a test import before posting. The Tally format is experimental until an import is verified.':'Excel and CSV support compatible spreadsheet and accounting workflows. Check field mappings, dates and currency before importing; a file extension alone does not guarantee compatibility.'],
 ];
 const related = statementConversionGuides.filter(item => item.slug !== guide.slug);
 return (
  <main className={styles.page}>
   <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd({'@context':'https://schema.org','@graph':[{'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:PUBLIC_SITE_ORIGIN},{'@type':'ListItem',position:2,name:'Features',item:PUBLIC_SITE_ORIGIN+'/features'},{'@type':'ListItem',position:3,name:guide.title,item:PUBLIC_SITE_ORIGIN+guide.path}]},{'@type':'FAQPage',mainEntity:faqs.map(([name,text])=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}}))}]})}}/>
   <header className={styles.siteHeader}>
    <div className={styles.headerInner}>
     <Brand/>
     <nav className={styles.topNav} aria-label="Product navigation">
      <Link href="/features">Features</Link>
      <Link href="/pricing">Pricing</Link>
     </nav>
     <div className={styles.headerActions}>
      <Link href={accountingExport ? '/accountant-workspace' : '/upload'} className={styles.headerAction}>
       {accountingExport ? 'CA Workspace' : 'Upload a statement'}
      </Link>
     </div>
    </div>
   </header>
   <div className={styles.wrap}>
    <nav className={styles.breadcrumb} aria-label="Breadcrumb">
     <Link href="/">Home</Link>
     <span aria-hidden="true">/</span>
     <Link href="/features#convert">Statement conversion</Link>
     <span aria-hidden="true">/</span>
     <span aria-current="page">{accountingExport ? 'Tally XML' : 'Format guide'}</span>
    </nav>
    <div className={styles.guideLayout}>
     <article className={styles.topicArticle}>
      <p className={styles.guideEyebrow}>BANK STATEMENT CONVERSION / GUIDE</p>
      <h1>{guide.title}</h1>
      <p className={styles.guideIntro}>{guide.intro}</p>
      <ol className={styles.guideSteps}>
       {guide.sections.map(([heading,body],index) => (
        <li key={heading}>
         <span className={styles.guideStepNumber} aria-hidden="true">{String(index+1).padStart(2,'0')}</span>
         <section>
          <h2>{heading}</h2>
          <p>{body}</p>
         </section>
        </li>
       ))}
      </ol>
      <section>
       <h2 id="sample-output">Example: original narration to transaction output</h2>
       <p>This is a fictional example, not a real customer statement or a live extraction. Check every converted transaction against the actual bank statement.</p>
       <p><code>21/11/2026 UPI/EXAMPLE-SHOP 750.00 DR</code></p>
       <div style={{overflowX:'auto'}}><table><caption>Sample {accountingExport?'voucher review':'spreadsheet'} row</caption><thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Direction</th>{accountingExport&&<th>Voucher</th>}</tr></thead><tbody><tr><td>2026-11-21</td><td>Example Shop</td><td>750.00</td><td>Debit</td>{accountingExport&&<td>Payment</td>}</tr></tbody></table></div>
      </section>
      <section>
       <h2 id="compare-methods">Compare conversion methods</h2>
       <div style={{overflowX:'auto'}}><table><thead><tr><th>Method</th><th>Best for</th><th>Review needed</th></tr></thead><tbody><tr><td>Bankverto</td><td>PDF, image and supported bank export workflows</td><td>Compare source rows, flags and mappings.</td></tr><tr><td>Manual copy and paste</td><td>Short, small statements</td><td>Verify every cell, especially wrapped narration and signs.</td></tr><tr><td>Bank CSV</td><td>Accounts offering structured exports</td><td>Confirm the date range, currency and column conventions.</td></tr></tbody></table></div>
      </section>
      <section>
       <h2 id="frequently-asked-questions">Frequently asked questions</h2>
       {faqs.map(([question,answer],i)=><details key={question}><summary id={'faq-'+(i+1)}>{question}</summary><p>{answer}</p></details>)}
      </section>
      <nav className={styles.guideRelated} aria-label="Related bank statement conversion guides">
       <h2>Other conversion guides</h2>
       {related.map(item => <Link key={item.path} href={item.path}><span>{item.title}</span><ArrowRight size={17} aria-hidden="true"/></Link>)}
      </nav>
     </article>
     <aside className={styles.guideAside} aria-label="Start a statement conversion">
      <div className={styles.guideActionPanel}>
       <p className={styles.guideEyebrow}>YOUR NEXT STEP</p>
       <FileUp size={25} strokeWidth={1.5} aria-hidden="true"/>
       <h2>{accountingExport ? 'Prepare a client export.' : 'Start with your statement.'}</h2>
       <p>{accountingExport
        ? 'Open your CA Workspace, choose a completed client statement and review voucher mappings before exporting.'
        : 'Upload a supported bank statement, check the extracted transactions against the original and choose an available export format.'}</p>
       <Link className={styles.headerAction} href={accountingExport ? '/accountant-workspace' : '/upload'}>
        {accountingExport ? 'Explore CA Workspace' : 'Convert a statement'} <ArrowRight size={17} aria-hidden="true"/>
       </Link>
       <p className={styles.guideActionHint}>Sign-in required. Available exports and limits depend on your workspace and plan.</p>
       <div className={styles.guideEvidence}><FileCheck2 size={17} strokeWidth={1.5} aria-hidden="true"/><span>Review dates, amounts and original bank narration before relying on exported records.</span></div>
       <Link className={styles.guidePrivacy} href="/privacy#statement-processing">How Bankverto handles source files</Link>
      </div>
     </aside>
    </div>
   </div>
  </main>
 );
}
