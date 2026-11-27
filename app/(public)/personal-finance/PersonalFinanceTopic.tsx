import Link from 'next/link';
import {headers} from 'next/headers';
import Brand from '../../components/Brand';
import styles from '../../components/FeatureLanding.module.css';
import {PUBLIC_SITE_ORIGIN,safeJsonLd} from '@/lib/seo';
import type {aiMoneyAssistant, subscriptionTracker} from '@/lib/personal-finance-topics';

export default async function PersonalFinanceTopic({topic}: {topic: typeof subscriptionTracker | typeof aiMoneyAssistant}) {
 const nonce=(await headers()).get('x-nonce')||undefined;
 const url=PUBLIC_SITE_ORIGIN+topic.path;
 const schema={'@context':'https://schema.org','@graph':[
  {'@type':'WebPage','@id':url+'#webpage',url,name:topic.title,description:topic.description,isPartOf:{'@id':PUBLIC_SITE_ORIGIN+'/#website'},breadcrumb:{'@id':url+'#breadcrumb'}},
  {'@type':'BreadcrumbList','@id':url+'#breadcrumb',itemListElement:[['Home','/'],['Personal Finance','/personal-finance'],[topic.title,topic.path]].map(([name,path],i)=>({'@type':'ListItem',position:i+1,name,item:PUBLIC_SITE_ORIGIN+path}))},
 ]};
 return (
  <main className={styles.page}>
   <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(schema)}}/>
   <header className={styles.siteHeader}>
    <div className={styles.headerInner}>
     <Brand/>
     <nav className={styles.topNav} aria-label="Product navigation">
      <Link href="/features">Features</Link>
      <Link href="/personal-finance">Personal Finance</Link>
      <Link href="/pricing">Pricing</Link>
     </nav>
     <div className={styles.headerActions}>
      <Link href="/signup" className={styles.headerAction}>Get started</Link>
     </div>
    </div>
   </header>
   <div className={styles.wrap}>
    <nav className={styles.breadcrumb} aria-label="Breadcrumb">
     <Link href="/">Home</Link><span aria-hidden="true">/</span>
     <Link href="/personal-finance">Personal Finance</Link><span aria-hidden="true">/</span>
     <span aria-current="page">{topic.title}</span>
    </nav>
    <div className={styles.guideLayout}>
     <article className={styles.topicArticle}>
      <p className={styles.guideEyebrow}>PERSONAL FINANCE / WORKFLOW GUIDE</p>
      <h1>{topic.title}</h1>
      <p className={styles.guideIntro}>{topic.intro}</p>
      <ol className={styles.guideSteps}>
       {topic.sections.map(([heading,body],i)=><li key={heading}><span className={styles.guideStepNumber} aria-hidden="true">{String(i+1).padStart(2,'0')}</span><section><h2>{heading}</h2><p>{body}</p></section></li>)}
      </ol>
      <section className={styles.guideExample} aria-labelledby="example">
       <h2 id="example">{topic.example.heading}</h2>
       <div className={styles.guideTable}><table><thead><tr>{topic.example.columns.map(c=><th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{topic.example.rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>
       <p>{topic.example.explanation}</p>
      </section>
      <section className={styles.guideExample}><h2 id="frequently-asked-questions">Frequently asked questions</h2>{topic.faqs.map(([q,a],i)=><details key={q}><summary id={'faq-'+(i+1)}>{q}</summary><p>{a}</p></details>)}</section>
      <nav className={styles.guideRelated} aria-label="Related Personal Finance guides"><h2>Explore related tools</h2>{topic.related.map(([label,path])=><Link key={path} href={path}>{label}</Link>)}</nav>
     </article>
     <aside className={styles.guideAside}><div className={styles.guideActionPanel}><h2>Explore Personal Finance</h2><p>Actual statement processing requires an eligible account. Features and available history depend on the workspace plan.</p><Link href="/pricing" className={styles.headerAction}>Compare Personal Finance plans</Link><Link href="/privacy#statement-processing" className={styles.guidePrivacy}>How statement data is handled</Link></div></aside>
    </div>
   </div>
  </main>
 );
}
