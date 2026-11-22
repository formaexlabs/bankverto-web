import Link from 'next/link';
import Brand from '../components/Brand';
import styles from '../components/FeatureLanding.module.css';
import {statementConversionGuides} from '@/lib/statement-conversion-guides';

export default function StatementConversionGuide({guide}: {guide: (typeof statementConversionGuides)[number]}) {
 const accountingExport = guide.slug === 'bank-statement-to-tally-xml';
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
    </nav>
    <article className={styles.topicArticle}>
     <h1>{guide.title}</h1>
     <p>{guide.intro}</p>
     {guide.sections.map(([heading, body]) => (
      <section key={heading}>
       <h2>{heading}</h2>
       <p>{body}</p>
      </section>
     ))}
     <Link href="/pricing" className={styles.headerAction}>Compare plans and exports</Link>
    </article>
   </div>
  </main>
 );
}
