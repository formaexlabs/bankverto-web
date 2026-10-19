"use client";

import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import Brand,{BrandMark} from "./Brand";
import ProcessingAvailability from "./ProcessingAvailability";
import {freePlanAllowance,type PublicFreePlan} from "@/lib/public-plan-copy";
import styles from "./HomeExperience.module.css";

const example=[
 {date:"02 Sep",raw:"UPI/SWIGGY/402018/FOOD ORDER",name:"Swiggy",category:"Food & dining",amount:"− ₹684.00"},
 {date:"04 Sep",raw:"ACH/EMPLOYER/SALARY/SEP2026",name:"Salary credit",category:"Income",amount:"+ ₹62,400.00"},
 {date:"08 Sep",raw:"NACH/HDFC ERGO/PREMIUM/882910",name:"HDFC ERGO",category:"Insurance",amount:"− ₹1,940.00"},
 {date:"11 Sep",raw:"UPI/MUMBAI METRO/TRANSIT/391021",name:"Mumbai Metro",category:"Transport",amount:"− ₹120.00"},
];
const steps=[
 {name:"Import",title:"Start with the statement you have.",body:"Add a PDF, CSV, JPG or PNG. Keep your own copy: originals are deleted after successful processing. Provide a PDF password when needed."},
 {name:"Review",title:"Review the extracted evidence.",body:"Read the extracted name and category beside the extracted bank description. Uncertain results stay flagged for your review."},
 {name:"Export",title:"Take the records you reviewed.",body:"Download CSV or Excel records. Eligible CA plans support ledger mapping and reviewed INR Tally XML exports."},
];

export default function HomeExperience({personalFree,caFree}:{personalFree:PublicFreePlan|null;caFree:PublicFreePlan|null}){
 const personalAllowance=freePlanAllowance(personalFree);
 const caAllowance=freePlanAllowance(caFree);
 const root=useRef<HTMLElement>(null);
 const [selected,setSelected]=useState(0),[step,setStep]=useState(1);
 const selectedRow=example[selected];
 useEffect(()=>{
  const element=root.current,preference=window.matchMedia('(prefers-reduced-motion: reduce)');
  if(!element||preference.matches)return;
  const animations=new Set<Animation>();
  const reveal=(target:Element)=>{
   const animation=target.animate([{opacity:.94,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:350,easing:'cubic-bezier(.2,.75,.25,1)'});
   animations.add(animation);void animation.finished.then(()=>animations.delete(animation)).catch(()=>{});
  };
  element.querySelectorAll('[data-hero-line],[data-home-preview]').forEach(reveal);
  const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
   if(entry.isIntersecting){observer.unobserve(entry.target);if(!preference.matches)reveal(entry.target)}
  }),{threshold:.08});
  element.querySelectorAll('[data-reveal]').forEach(panel=>observer.observe(panel));
  const cancel=()=>{if(preference.matches){observer.disconnect();animations.forEach(animation=>animation.cancel())}};
  preference.addEventListener('change',cancel);
  return()=>{observer.disconnect();preference.removeEventListener('change',cancel);animations.forEach(animation=>animation.cancel())};
 },[]);
 return <main ref={root} className={styles.home} data-home-page>
  <header className={styles.nav}>
   <Brand/>
   <nav className={styles.links} aria-label="Main navigation"><a href="#workflow">How it works</a><a href="#built-for">Workspaces</a><Link href="/pricing">Pricing</Link></nav>
   <details className={styles.mobileNav}><summary>Explore</summary><nav aria-label="Mobile main navigation"><a href="#workflow">How it works</a><a href="#built-for">Workspaces</a><Link href="/pricing">Pricing</Link><Link href="/login">Sign in</Link><Link href="/signup">Start free</Link></nav></details>
   <div className={styles.navActions}><Link className={styles.signin} href="/login">Sign in</Link><Link className="btn primary" href="/signup">Start free <span aria-hidden="true">↗</span></Link></div>
  </header>
  <section className={styles.hero} data-home-hero>
   <div className={styles.heroCopy}>
    <p className={styles.kicker} data-hero-line><span aria-hidden="true"/> Built for Indian finances and CA practices</p>
    <h1 data-hero-line>Your bank statements.<br/>Clearly organised.</h1>
    <p className={styles.lede} data-hero-line>Review bank statements, UPI payments and your April–March records. Prepare your own finances or your client’s books, with extracted descriptions and protected financial values ready for review.</p>
    <ProcessingAvailability/>
    <div className={styles.heroActions} data-hero-line><Link className="btn primary large" href="/signup">Open Bankverto <span aria-hidden="true">↗</span></Link><a className={styles.inlineLink} href="#workflow">Take a closer look <span aria-hidden="true">↓</span></a></div>
    <p className={styles.allowance}>{personalAllowance?`Personal Free · ${personalAllowance}`:<><Link href="/pricing">View current Free plan limits ↗</Link></>}</p>
   </div>
   <div className={styles.preview} data-home-preview>
    <div className={styles.previewHead}><span className={styles.previewMark} aria-hidden="true"><BrandMark/></span><div><strong>Statement workspace</strong><span>Illustrative data · Interactive example</span></div><span className={styles.pageNumber}>Sample data</span></div>
    <div className={styles.previewBody}><div className={styles.transactionPane}><div className={styles.paneHeading}><strong>Transactions</strong><span>4 records</span></div>
    <div className={styles.previewRows} aria-label="Example transactions">{example.map((row,index)=><button type="button" key={row.raw} aria-pressed={index===selected} className={`${styles.previewRow} ${index===selected?styles.selected:''}`} onClick={()=>setSelected(index)}><span className={styles.rowIndex}>0{index+1}</span><span><strong>{row.name}</strong><small>{row.category}</small></span><b className={index===1?styles.income:''}>{row.amount}</b><span className={styles.rowArrow} aria-hidden="true">↗</span></button>)}</div>
    </div><div className={styles.sourcePane}><div className={styles.paneHeading}><strong>Extracted details</strong><span>Statement references</span></div>
    <div className={styles.evidence} key={selected} aria-live="polite"><div><span>Extracted bank description</span><small>{selectedRow.date}</small></div><code>{selectedRow.raw}</code><dl className={styles.recordFields}><div><dt>Counterparty</dt><dd>{selectedRow.name}</dd></div><div><dt>Category</dt><dd>{selectedRow.category}</dd></div><div><dt>Source amount</dt><dd className={selected===1?styles.income:''}>{selectedRow.amount}</dd></div></dl><p><span aria-hidden="true">↳</span> The name is clarified. The original amount is preserved.</p></div>
    </div></div><div className={styles.previewFoot}><span>Select a transaction to see its extracted details.</span></div>
   </div>
  </section>
  <div className={styles.capabilities} aria-label="Supported capabilities"><span>PDF / CSV / JPG / PNG</span><span>Batch uploads</span><span>Extracted evidence</span><span>CSV & Excel exports</span></div>
  <section id="workflow" className={styles.workflow} data-reveal>
   <div className={styles.sectionHeading}><p className={styles.kicker}>01 / The workflow</p><h2>From upload to checked records.</h2><p>Three steps. One workspace. You decide when your records are ready.</p></div>
   <div className={styles.workflowContent}>
    <div className={styles.stepButtons} role="group" aria-label="Explore the workflow">{steps.map((item,index)=><button type="button" key={item.name} aria-pressed={index===step} onClick={()=>setStep(index)}><span>0{index+1}</span>{item.name}<i aria-hidden="true">{index===step?'↗':'→'}</i></button>)}</div>
    <div className={styles.stepDetail} key={step} aria-live="polite"><div className={styles.stepCopy}><span className={styles.stepTag}>0{step+1} / {steps[step].name}</span><h3>{steps[step].title}</h3><p>{steps[step].body}</p></div>
     {step===0?<div className={styles.fileExample}><span aria-hidden="true">↥</span><div><strong>September_statement.pdf</strong><small>PDF · Example source file</small></div><span>Ready to upload</span></div>:step===1?<div className={styles.reviewExample}><div><small>From the statement</small><code>UPI/SWIGGY/402018/FOOD ORDER</code></div><span aria-hidden="true">↓</span><div><small>For your review</small><strong>Swiggy <span>Food & dining</span></strong><b>− ₹684.00</b></div></div>:<div className={styles.exportExample}>{['CSV','Excel','Tally XML'].map((format,index)=><div key={format}><strong>{format}</strong><span>{index===2?'Paid accounting tools':'Included in Free'}</span></div>)}</div>}
    </div>
   </div>
  </section>
  <section id="built-for" className={styles.audiences}>
   <div className={styles.sectionHeading} data-reveal><p className={styles.kicker}>02 / Your workspace</p><h2>Personal finances. Professional practice.</h2><p>Separate workspaces, designed around the way you work.</p></div>
   <article className={styles.personal} data-reveal><span className={styles.audienceNumber}>Personal finance</span><h3>Personal finances.<br/>Made clearer.</h3><p>Clean names, useful categories and a clearer view of spending. Plan a budget, check your cash flow, and ask questions about your records.</p><ul><li>Transaction review & extracted evidence</li><li>Analytics, budgets & Money Assistant</li><li>CSV & Excel exports</li></ul><Link href="/signup">Open a personal workspace <span aria-hidden="true">↗</span></Link></article>
   <article className={styles.practice} data-reveal><span className={styles.audienceNumber}>CA practices</span><h3>Client records.<br/>Ready for review.</h3><p>Keep each client’s extracted records together. Review uncertain rows, reconcile records and prepare accounting exports in a practice workspace.</p><ul><li>Client-scoped documents & review</li><li>Reconciliation & checked exports</li><li>Rules & accounting tools on eligible plans</li></ul><small>{caAllowance?`CA Free · ${caAllowance}`:'CA Free is available with a separate monthly allowance.'}</small><Link href="/signup?next=%2Fworkspaces%2Fnew">Set up your practice <span aria-hidden="true">↗</span></Link></article>
  </section>
  <section className={styles.principles} data-reveal><div className={styles.sectionHeading}><p className={styles.kicker}>03 / Stay in control</p><h2>Confidence starts with the source.</h2><p>Clear evidence, protected amounts and access that follows your workspace.</p></div><dl><div><dt><span>01</span> Keep your own originals</dt><dd>Original files are deleted after successful processing. Keep your own copy to check ambiguous results.</dd></div><div><dt><span>02</span> Amounts come from the source</dt><dd>AI helps with names and categories. Source extraction and financial checks handle dates, amounts and balances.</dd></div><div><dt><span>03</span> Access follows the workspace</dt><dd>Sign-in and workspace permissions control access to private records. <Link href="/privacy">Read our privacy notice ↗</Link></dd></div></dl></section>
  <section className={styles.questions} data-reveal><div className={styles.sectionHeading}><p className={styles.kicker}>04 / Before you start</p><h2>A few useful answers.</h2></div><dl><div><dt>What can I upload?</dt><dd>PDF, CSV, JPG and PNG files up to 25 MB each. Unsupported or ambiguous statement layouts may need review or fail validation.</dd></div><div><dt>Can I use it for free?</dt><dd>Personal Free and CA Free have separate monthly allowances. Deleting statements does not restore used allowance. <Link href="/pricing">Compare current limits ↗</Link></dd></div><div><dt>What happens if a name is wrong?</dt><dd>Compare the extracted narration with your own statement copy, correct the name or category, and save the reviewed record. Amounts remain protected from AI changes.</dd></div></dl></section>
  <section className={styles.cta} data-reveal><p className={styles.kicker}>The next step is a statement.</p><h2>Bring your next statement.<br/>We’ll help make sense of it.</h2><div><Link className="btn primary large" href="/signup">Start with Bankverto <span aria-hidden="true">↗</span></Link><p>Personal and CA Free plans available.</p></div></section>
 </main>;
}
