import Link from 'next/link';
import {ArrowRight,FileCheck2,FileUp} from 'lucide-react';
import Brand from '../components/Brand';
import styles from '../components/FeatureLanding.module.css';
import {statementConversionGuides} from '@/lib/statement-conversion-guides';

export default function StatementConversionGuide({guide}: {guide: (typeof statementConversionGuides)[number]}) {
 const accountingExport = guide.slug === 'bank-statement-to-tally-xml';
 const related = statementConversionGuides.filter(item => item.slug !== guide.slug);
 return (
  <main className={styles.page}>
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
