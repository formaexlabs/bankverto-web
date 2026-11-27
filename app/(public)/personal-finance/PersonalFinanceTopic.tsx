import Link from 'next/link';
import Brand from '../../components/Brand';
import styles from '../../components/FeatureLanding.module.css';
import type {aiMoneyAssistant, subscriptionTracker} from '@/lib/personal-finance-topics';

export default function PersonalFinanceTopic({topic}: {topic: typeof subscriptionTracker | typeof aiMoneyAssistant}) {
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
      <Link href="/signup" className={styles.headerAction}>Get started</Link>
     </div>
    </div>
   </header>
   <div className={styles.wrap}>
    <nav className={styles.breadcrumb} aria-label="Breadcrumb">
     <Link href="/">Home</Link>
     <span aria-hidden="true">/</span>
     <Link href="/personal-finance">Personal Finance</Link>
    </nav>
    <article className={styles.topicArticle}>
     <h1>{topic.title}</h1>
     <p>{topic.intro}</p>
     {topic.sections.map(([heading, body]) => (
      <section key={heading}>
       <h2>{heading}</h2>
       <p>{body}</p>
      </section>
     ))}
     <Link href="/pricing" className={styles.headerAction}>Compare Personal Finance plans</Link>
    </article>
   </div>
  </main>
 );
}
