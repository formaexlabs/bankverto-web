import Link from 'next/link';
import type {ReactNode} from 'react';
import type {LucideIcon} from 'lucide-react';
import {ArrowRight,ArrowUpRight,BookOpen,CheckCircle2,ChevronDown,Landmark,ScanLine,ShieldCheck,Users,WalletCards} from 'lucide-react';
import type {PublicProductPage} from '@/lib/public-product-pages';
import styles from './FeatureJourneys.module.css';
import BenefitReveal from './BenefitReveal';

type Detail={title:string;body:string;Icon:LucideIcon};
type Copy={
 label:string;title:string;accent:string;primary:string;primaryHref:string;note:string;
 featuresTitle:string;featuresIntro:string;features:Detail[];
 stepsTitle:string;steps:Detail[];
 focusLabel:string;focusTitle:string;focusBody:string;
 finalTitle:string;finalBody:string;questions:string[];
};
type Props={copy:Copy;page:PublicProductPage;preview:ReactNode;evidence:ReactNode};

function Action({copy}:{copy:Copy}){
 return <Link href={copy.primaryHref} className={styles.primary}>{copy.primary}<ArrowUpRight size={17} aria-hidden="true"/></Link>;
}
function Answers({copy,page}:{copy:Copy;page:PublicProductPage}){
 return <section className={styles.faq} aria-labelledby="questions-heading">
  <div><p className={styles.overline}>GOOD TO KNOW</p><h2 id="questions-heading">Questions worth asking.</h2><p>Available features depend on the workspace and plan. Check important amounts against the original record.</p></div>
  <div className={styles.questions}>{page.sections.map((item,i)=><details key={item[0]}><summary>{copy.questions[i]||item[0]}<ChevronDown size={18} aria-hidden="true"/></summary><p>{item[1]}</p></details>)}</div>
 </section>;
}
function End({copy}:{copy:Copy}){
 return <div className={styles.end}><div><p className={styles.overline}>READY TO BEGIN?</p><h2>{copy.finalTitle}</h2><p>{copy.finalBody}</p></div><Action copy={copy}/></div>;
}
function Converter({copy,page,preview,evidence}:Props){
 return <article className={styles.converter}>
  <section className={styles.converterHero} aria-labelledby="feature-headline">
   <div className={styles.conversionStamp}><span>STATEMENT / CONVERSION STUDIO</span><span>BRING · REVIEW · EXPORT</span></div>
   <div className={styles.converterIntro}><div><p className={styles.overline}>TURN A FILE INTO A CLEAR RECORD</p><h1 id="feature-headline">From statement to <em>working records.</em></h1></div><p>{page.intro}</p></div>
   <div className={styles.converterWorktop}>
    <div className={styles.converterTrack}><span className={styles.trackLabel}>YOUR PROCESS</span>
     {copy.steps.map((step,i)=><div key={step.title} className={styles.trackStep}><b>0{i+1}</b><div><strong>{step.title}</strong><small>{step.body}</small></div><step.Icon size={20} aria-hidden="true"/></div>)}
     <Action copy={copy}/><p className={styles.notice}>{copy.note}</p>
    </div>
    <div className={styles.converterPreview}>{preview}<div className={styles.converterMotion} aria-hidden="true"><span/><span/><span/></div></div>
   </div>
   <div className={styles.converterBottom}><span>SUPPORTED BANK STATEMENTS</span><b>PDF</b><b>Scans</b><b>Bank exports</b><span>ILLUSTRATIVE PREVIEW</span></div>
  </section>
  <section className={styles.converterDetails}><div><p className={styles.overline}>WHAT MAKES IT USEFUL</p><h2>{copy.featuresTitle}</h2><p>{copy.featuresIntro}</p></div>
   <div className={styles.converterDetailsList}>{copy.features.map(item=><div key={item.title}><item.Icon size={26} aria-hidden="true"/><div><h3>{item.title}</h3><p>{item.body}</p></div></div>)}</div>
  </section>
  <BenefitReveal tone="warm" text="A useful export is one you can trace back to the original statement."/>
  <section className={styles.evidenceSection}><div><p className={styles.overline}>{copy.focusLabel}</p><h2>{copy.focusTitle}</h2><p>{copy.focusBody}</p><Link href="/privacy" className={styles.textLink}>Read how source records are handled <ArrowUpRight size={17} aria-hidden="true"/></Link></div>{evidence}</section>
  <Answers copy={copy} page={page}/><End copy={copy}/>
 </article>;
}
function Personal({copy,page,preview}:Props){
 return <article className={styles.personal}>
  <section className={styles.personalHero} aria-labelledby="feature-headline">
   <div className={styles.personalTitle}><p className={styles.overline}>A SPACE FOR EVERYDAY MONEY</p><h1 id="feature-headline">Make sense of <em>your money.</em></h1>
    <p>{page.intro}</p><div className={styles.personalActions}><Action copy={copy}/><a href="#your-tools" className={styles.secondary}>Discover your tools <ArrowRight size={17} aria-hidden="true"/></a></div><small>{copy.note}</small>
   </div>
   <div className={styles.personalCanvas} aria-label="Illustrative money planning scene"><div className={styles.planningOrbit}><span className={styles.orbitCenter}><WalletCards size={42} strokeWidth={1.5} aria-hidden="true"/></span><span className={styles.orbitIncome}>YOUR ACCOUNTS</span><span className={styles.orbitBudget}>BUDGETS</span><span className={styles.orbitWorth}>NET WORTH</span></div>
    <div className={styles.personalDashboard}>{preview}</div>
   </div>
   <p className={styles.sampleLine}>Illustrative data · Net worth uses balances you enter, not a live bank feed</p>
  </section>
  <section className={styles.personalEditorial} id="your-tools"><div className={styles.personalLabel}><p className={styles.overline}>INSIDE PERSONAL FINANCE</p><h2>{copy.featuresTitle}</h2><p>{copy.featuresIntro}</p></div>
   <div className={styles.personalList}>{copy.features.map((item,i)=><article key={item.title}><span>0{i+1}</span><div><h3>{item.title}</h3><p>{item.body}</p></div><item.Icon size={23} aria-hidden="true"/></article>)}</div>
  </section>
  <section className={styles.personalPlan}><div><p className={styles.overline}>FROM ACTIVITY TO A PLAN</p><h2>{copy.stepsTitle}</h2></div><div className={styles.personalTimeline}>{copy.steps.map((step,i)=><div key={step.title}><b>{i+1}</b><h3>{step.title}</h3><p>{step.body}</p></div>)}</div></section>
  <BenefitReveal tone="paper" text="Understand the transactions, then decide what to budget and what to save."/>
  <div className={styles.personalHighlight}><Landmark size={27} aria-hidden="true"/><div><h2>{copy.focusTitle}</h2><p>{copy.focusBody}</p></div><Link href="/features#net-worth">Explore planning <ArrowUpRight size={17} aria-hidden="true"/></Link></div>
  <Answers copy={copy} page={page}/><End copy={copy}/>
 </article>;
}
function Practice({copy,page,preview,evidence}:Props){
 return <article className={styles.practice}>
  <section className={styles.practiceHero} aria-labelledby="feature-headline">
   <div className={styles.practiceMast}><span>CA / PRACTICE</span><span>CLIENT RECORDS · REVIEW · PREPARATION</span></div>
   <div className={styles.practiceHeroGrid}><div className={styles.practiceTitle}><p className={styles.overline}>A WORKBENCH FOR CLIENT RECORDS</p><h1 id="feature-headline">Every client. <em>In the right place.</em></h1><p>{page.intro}</p>
    <div className={styles.practiceActions}><Action copy={copy}/><a href="#practice-flow" className={styles.secondary}>See the workflow <ArrowRight size={17} aria-hidden="true"/></a></div><small>{copy.note}</small>
   </div><div className={styles.practiceDashboard}>{preview}</div></div>
   <div className={styles.practiceFooter}><span><Users size={18} aria-hidden="true"/> Organise</span><span><ScanLine size={18} aria-hidden="true"/> Review</span><span><BookOpen size={18} aria-hidden="true"/> Prepare</span><small>SAMPLE CLIENT DATA</small></div>
  </section>
  <section className={styles.practiceFlow} id="practice-flow"><div><p className={styles.overline}>IN A PRACTICE, DETAILS MATTER</p><h2>{copy.stepsTitle}</h2><p>Keep the original evidence and the correct client context attached as records move through review.</p></div>
   <div className={styles.practiceSteps}>{copy.steps.map((step,i)=><article key={step.title}><b>0{i+1}</b><step.Icon size={23} aria-hidden="true"/><div><h3>{step.title}</h3><p>{step.body}</p></div><ArrowUpRight size={18} aria-hidden="true"/></article>)}</div>
  </section>
  <BenefitReveal tone="dark" text="Client records belong with the right client, the right account and the original evidence."/>
  <section className={styles.practiceCapabilities}><div><p className={styles.overline}>BUILT FOR THE WORK</p><h2>{copy.featuresTitle}</h2><p>{copy.featuresIntro}</p></div><div className={styles.practiceRows}>{copy.features.map(item=><article key={item.title}><item.Icon size={24} aria-hidden="true"/><h3>{item.title}</h3><p>{item.body}</p></article>)}</div></section>
  <section className={styles.evidenceSection}><div><p className={styles.overline}>{copy.focusLabel}</p><h2>{copy.focusTitle}</h2><p>{copy.focusBody}</p><Link href="/privacy" className={styles.textLink}>Review data handling <ArrowUpRight size={17} aria-hidden="true"/></Link></div>{evidence}</section>
  <Answers copy={copy} page={page}/><End copy={copy}/>
 </article>;
}
export default function FeatureJourneys({kind,...props}:Props&{kind:'converter'|'personal'|'ca'}){
 if(kind==='converter')return <Converter {...props}/>;
 if(kind==='personal')return <Personal {...props}/>;
 return <Practice {...props}/>;
}
