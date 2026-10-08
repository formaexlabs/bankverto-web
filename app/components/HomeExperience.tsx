"use client";

import {useLayoutEffect,useRef,useState} from "react";
import Link from "next/link";
import {gsap} from "gsap";
import {ScrollTrigger} from "gsap/ScrollTrigger";
import Brand from "./Brand";
import styles from "./HomeExperience.module.css";

gsap.registerPlugin(ScrollTrigger);
const example=[
 {date:"02 Sep",raw:"UPI/SWIGGY/402018/FOOD ORDER",name:"Swiggy",category:"Food & dining",amount:"− ₹684.00"},
 {date:"04 Sep",raw:"ACH/EMPLOYER/SALARY/SEP2026",name:"Salary credit",category:"Income",amount:"+ ₹62,400.00"},
 {date:"08 Sep",raw:"NACH/HDFC ERGO/PREMIUM/882910",name:"HDFC ERGO",category:"Insurance",amount:"− ₹1,940.00"},
 {date:"11 Sep",raw:"UPI/MUMBAI METRO/TRANSIT/391021",name:"Mumbai Metro",category:"Transport",amount:"− ₹120.00"},
];
const steps=[
 {name:"Import",title:"Start with the statement you have.",body:"Add a PDF, CSV, JPG or PNG. Upload several files together, and provide a PDF password when needed."},
 {name:"Review",title:"Keep the source within reach.",body:"Read the extracted name and category beside the original description. Uncertain results stay flagged for your review."},
 {name:"Export",title:"Take a checked ledger with you.",body:"Download CSV or Excel records. Paid accounting tools include ledger mapping and a Tally voucher check before export."},
];

export default function HomeExperience(){
 const root=useRef<HTMLElement>(null);
 const [selected,setSelected]=useState(0),[step,setStep]=useState(1);
 const selectedRow=example[selected];
 useLayoutEffect(()=>{
  if(!root.current)return;
  const media=gsap.matchMedia();
  media.add({motion:"(prefers-reduced-motion: no-preference)",wide:"(min-width:921px)"},context=>{
   if(!context.conditions?.motion)return;
   gsap.from("[data-hero-line]",{y:22,opacity:.75,duration:.7,stagger:.09,ease:"power3.out"});
   gsap.from("[data-home-preview]",{y:24,scale:.98,opacity:.75,duration:.9,ease:"power3.out"});
   gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach(panel=>gsap.from(panel,{y:24,opacity:.8,duration:.6,ease:"power3.out",scrollTrigger:{trigger:panel,start:"top 90%",once:true}}));
   if(context.conditions.wide)gsap.to("[data-home-preview]",{y:-24,scrollTrigger:{trigger:"[data-home-hero]",start:"top top",end:"bottom top",scrub:.8}});
  },root);
  return()=>media.revert();
 },[]);
 return <main ref={root} className={styles.home} data-home-page>
  <header className={styles.nav}>
   <Brand/>
   <nav className={styles.links} aria-label="Main navigation"><a href="#workflow">How it works</a><a href="#built-for">Workspaces</a><Link href="/pricing">Pricing</Link></nav>
   <details className={styles.mobileNav}><summary>Explore</summary><nav aria-label="Mobile main navigation"><a href="#workflow">How it works</a><a href="#built-for">Workspaces</a><Link href="/pricing">Pricing</Link><Link href="/login">Sign in</Link></nav></details>
   <div className={styles.navActions}><Link className={styles.signin} href="/login">Sign in</Link><Link className="btn primary" href="/signup">Start free <span aria-hidden="true">↗</span></Link></div>
  </header>
  <section className={styles.hero} data-home-hero>
   <div className={styles.heroCopy}>
    <p className={styles.kicker} data-hero-line><span aria-hidden="true"/> A little clarity goes a long way</p>
    <h1 data-hero-line>Your money.<br/>In <em>plain sight.</em></h1>
    <p className={styles.lede} data-hero-line>Less deciphering. More understanding. Turn your bank statements into a clear ledger, with the original evidence always close.</p>
    <div className={styles.heroActions} data-hero-line><Link className="btn primary large" href="/signup">Upload your first statement <span aria-hidden="true">↗</span></Link><a className={styles.inlineLink} href="#workflow">Take a closer look <span aria-hidden="true">↓</span></a></div>
    <p className={styles.allowance}>5 free uploads · 500 pages each month<br/><span>No card needed. Personal and CA workspaces.</span></p>
   </div>
   <div className={styles.preview} data-home-preview>
    <div className={styles.previewHead}><span className={styles.previewMark} aria-hidden="true">B.</span><div><strong>A statement, made readable.</strong><span>Interactive example · sample data</span></div><span className={styles.pageNumber}>0{selected+1} / 04</span></div>
    <div className={styles.previewRows} aria-label="Example transactions">{example.map((row,index)=><button type="button" key={row.raw} aria-pressed={index===selected} className={`${styles.previewRow} ${index===selected?styles.selected:''}`} onClick={()=>setSelected(index)}><span className={styles.rowIndex}>0{index+1}</span><span><strong>{row.name}</strong><small>{row.category}</small></span><b className={index===1?styles.income:''}>{row.amount}</b><span className={styles.rowArrow} aria-hidden="true">↗</span></button>)}</div>
    <div className={styles.evidence} key={selected} aria-live="polite"><div><span>Original bank description</span><small>{selectedRow.date}</small></div><code>{selectedRow.raw}</code><p><span aria-hidden="true">↳</span> The name is clarified. The amount stays {selectedRow.amount}.</p></div>
    <div className={styles.previewFoot}><span>Click a transaction to trace it back.</span><span aria-hidden="true">↖</span></div>
   </div>
   <span className={styles.heroNumber} aria-hidden="true">Statement → understanding</span>
  </section>
  <div className={styles.capabilities} aria-label="Supported capabilities"><span>PDF / CSV / JPG / PNG</span><span>Batch uploads</span><span>Source evidence</span><span>CSV & Excel exports</span></div>
  <section id="workflow" className={styles.workflow} data-reveal>
   <div className={styles.sectionHeading}><p className={styles.kicker}>01 / The workflow</p><h2>Every transaction<br/>has a <em>paper trail.</em></h2><p>Bankverto connects the record to its source. You decide when it’s ready.</p></div>
   <div className={styles.workflowContent}>
    <div className={styles.stepButtons} role="group" aria-label="Explore the workflow">{steps.map((item,index)=><button type="button" key={item.name} aria-pressed={index===step} onClick={()=>setStep(index)}><span>0{index+1}</span>{item.name}<i aria-hidden="true">{index===step?'↗':'→'}</i></button>)}</div>
    <div className={styles.stepDetail} key={step} aria-live="polite"><span className={styles.stepTag}>{steps[step].name}</span><h3>{steps[step].title}</h3><p>{steps[step].body}</p>
     {step===0?<div className={styles.fileExample}><span aria-hidden="true">↥</span><div><strong>September_statement.pdf</strong><small>PDF · Example source file</small></div><span>Ready to upload</span></div>:step===1?<div className={styles.reviewExample}><div><small>From the statement</small><code>UPI/SWIGGY/402018/FOOD ORDER</code></div><span aria-hidden="true">↓</span><div><small>For your review</small><strong>Swiggy <span>Food & dining</span></strong><b>− ₹684.00</b></div></div>:<div className={styles.exportExample}>{['CSV','Excel','Tally XML'].map((format,index)=><div key={format}><strong>{format}</strong><span>{index===2?'Paid accounting tools':'Included in Free'}</span></div>)}</div>}
    </div>
   </div>
  </section>
  <section id="built-for" className={styles.audiences}>
   <div className={styles.sectionHeading} data-reveal><p className={styles.kicker}>02 / Two ways to work</p><h2>Your finances.<br/>Your <em>practice.</em></h2></div>
   <article className={styles.personal} data-reveal><span className={styles.audienceNumber}>01 / Personal finance</span><h3>Know where<br/>it all went.</h3><p>Clean names, useful categories and a clearer view of spending. Plan a budget, check your cash flow, and ask questions about your records.</p><ul><li>Transaction review & source checks</li><li>Analytics, budgets & Money Assistant</li><li>CSV & Excel exports</li></ul><Link href="/signup">Open a personal workspace <span aria-hidden="true">↗</span></Link></article>
   <article className={styles.practice} data-reveal><span className={styles.audienceNumber}>02 / CA practices</span><h3>More clients.<br/>Less untangling.</h3><p>Keep each client’s statements together. Review uncertain rows, reconcile records and prepare accounting exports with a shared practice workspace.</p><ul><li>Client-scoped documents & review</li><li>Reconciliation & checked exports</li><li>Rules & team workflows on paid plans</li></ul><small>CA Free is available. Paid checkout is not available yet.</small><Link href="/signup">Set up your practice <span aria-hidden="true">↗</span></Link></article>
  </section>
  <section className={styles.principles} data-reveal><div><p className={styles.kicker}>03 / Stay in control</p><h2>Clarity you<br/>can <em>check.</em></h2></div><dl><div><dt><span>01</span> Your originals stay close</dt><dd>Read the statement alongside extracted transactions. Ambiguous results require a closer look.</dd></div><div><dt><span>02</span> Amounts come from the source</dt><dd>AI helps with names and categories. Source extraction and financial checks handle dates, amounts and balances.</dd></div><div><dt><span>03</span> Access follows the workspace</dt><dd>Sign-in and workspace permissions control access to private records. <Link href="/privacy">Read our privacy notice ↗</Link></dd></div></dl></section>
  <section className={styles.questions} data-reveal><h2>A few things<br/>before you start.</h2><dl><div><dt>What can I upload?</dt><dd>PDF, CSV, JPG and PNG files up to 25 MB each. Unsupported or ambiguous statement layouts may need review or fail validation.</dd></div><div><dt>Can I use it for free?</dt><dd>Yes. Personal Free and CA Free each include five uploads and 500 pages per month. Deleting files does not reset usage. <Link href="/pricing">See the allowances ↗</Link></dd></div><div><dt>What happens if a name is wrong?</dt><dd>Open the original evidence, correct the name or category, and save the reviewed record. Amounts remain protected from AI changes.</dd></div></dl></section>
  <section className={styles.cta} data-reveal><p className={styles.kicker}>The next step is a statement.</p><h2>Let’s make it<br/><em>make sense.</em></h2><div><Link className="btn primary large" href="/signup">Start with Bankverto <span aria-hidden="true">↗</span></Link><p>Five free uploads each month.<br/>No card needed.</p></div></section>
 </main>;
}
