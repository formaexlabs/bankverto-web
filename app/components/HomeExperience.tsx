"use client";
import ActionIcon from '@/app/components/ActionIcon';


import {useState} from "react";
import Link from "next/link";
import Brand from "./Brand";
import ProcessingAvailability from "./ProcessingAvailability";
import {freePlanAllowance,type PublicFreePlan} from "@/lib/public-plan-copy";
import styles from "./HomeExperience.module.css";
import {ArrowDownLeft,ArrowUpRight,FileText,Building2,UserRound} from 'lucide-react';

const example=[
 {date:"02 Sep",raw:"UPI/SWIGGY/402018/FOOD ORDER",name:"Swiggy",category:"Food & dining",amount:"− ₹684.00"},
 {date:"04 Sep",raw:"ACH/EMPLOYER/SALARY/SEP2026",name:"Salary credit",category:"Income",amount:"+ ₹62,400.00"},
 {date:"08 Sep",raw:"NACH/HDFC ERGO/PREMIUM/882910",name:"HDFC ERGO",category:"Insurance",amount:"− ₹1,940.00"},
 {date:"11 Sep",raw:"UPI/MUMBAI METRO/TRANSIT/391021",name:"Mumbai Metro",category:"Transport",amount:"− ₹120.00"},
];
const steps=[
 {name:"Import",title:"Start with the statement you have.",body:"Add PDF, CSV, images, OFX/QFX, camt.053 XML, MT940 or an Excel statement. Keep your own copy: originals are deleted after successful processing. Provide a PDF password when needed."},
 {name:"Review",title:"Review the extracted evidence.",body:"Read the extracted name and category beside the extracted bank description. Uncertain results stay flagged for your review."},
 {name:"Export",title:"Take the records you reviewed.",body:"Download CSV or Excel records. Eligible CA plans support ledger mapping and reviewed INR Tally XML exports."},
];

export default function HomeExperience({personalFree,caFree}:{personalFree:PublicFreePlan|null;caFree:PublicFreePlan|null}){
 const personalAllowance=freePlanAllowance(personalFree);
 const caAllowance=freePlanAllowance(caFree);
 const [selected,setSelected]=useState(0),[step,setStep]=useState(1);
 const selectedRow=example[selected];
 return <main className={styles.home} data-home-page>
  <header className={styles.nav}>
   <Brand/>
   <nav className={styles.links} aria-label="Main navigation"><a href="#workflow">How it works</a><a href="#built-for">Workspaces</a><Link href="/pricing">Pricing</Link></nav>
   <details className={styles.mobileNav} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus()}}}><summary>Menu <span aria-hidden="true"><ActionIcon name="menu"/></span></summary><nav aria-label="Mobile main navigation" onClick={event=>{if(event.target instanceof Element&&event.target.closest('a'))event.currentTarget.closest('details')?.removeAttribute('open')}}><a href="#workflow">How it works</a><a href="#built-for">Workspaces</a><Link href="/pricing">Pricing</Link><Link href="/login">Sign in</Link><Link href="/signup">Create account</Link></nav></details>
   <div className={styles.navActions}><Link className={styles.signin} href="/login">Sign in</Link><Link className="btn primary" href="/signup">Create account <span aria-hidden="true"><ActionIcon name="external"/></span></Link></div>
  </header>
  <section className={styles.hero} data-home-hero>
   <div className={styles.heroCopy}>
    <h1>Bank statements,<br/>ready for review.</h1>
    <p className={styles.lede}>Import bank statements, review transactions and export your records.</p>
    <ProcessingAvailability/>
    <div className={styles.heroActions}><Link className="btn primary large" href="/signup">Create free account <span aria-hidden="true"><ActionIcon name="external"/></span></Link><a className={styles.inlineLink} href="#workflow">See the workflow <span aria-hidden="true"><ActionIcon name="down"/></span></a></div>
   </div>
   <div className={styles.preview} data-ui>
    <div className={styles.previewHead}><FileText size={22} aria-hidden="true"/><div><strong>Statement workspace</strong><span>Interactive example · Sample data</span></div></div>
    <div className={styles.sampleFlow} aria-label="Sample statement cash flow"><div><ArrowDownLeft size={18} aria-hidden="true"/><span>Money in<strong>₹62,400.00</strong></span></div><div><ArrowUpRight size={18} aria-hidden="true"/><span>Money out<strong>₹2,744.00</strong></span></div><div className={styles.sampleBars} aria-hidden="true"><i/><i/></div></div>
    <div className={styles.previewBody}><div className={styles.transactionPane}><div className={styles.paneHeading}><strong>Transactions</strong><span>4 records</span></div>
    <div className={styles.previewRows} aria-label="Example transactions">{example.map((row,index)=><button type="button" key={row.raw} aria-pressed={index===selected} className={`${styles.previewRow} ${index===selected?styles.selected:''}`} onClick={()=>setSelected(index)}><span><strong>{row.name}</strong><small>{row.date} · {row.category}</small></span><b className={index===1?styles.income:''}>{row.amount}</b></button>)}</div>
    </div><div className={styles.sourcePane}><div className={styles.paneHeading}><strong>Extracted details</strong><span>Statement references</span></div>
    <div className={styles.evidence} key={selected} aria-live="polite"><div><span>Extracted bank description</span><small>{selectedRow.date}</small></div><code>{selectedRow.raw}</code><dl className={styles.recordFields}><div><dt>Counterparty</dt><dd>{selectedRow.name}</dd></div><div><dt>Category</dt><dd>{selectedRow.category}</dd></div><div><dt>Source amount</dt><dd className={selected===1?styles.income:''}>{selectedRow.amount}</dd></div></dl><p><ActionIcon name="forward"/> Check the description, name and category before saving.</p></div>
    </div></div><div className={styles.previewFoot}><span>Select a transaction to see its extracted details.</span></div>
   </div>
  </section>
  <div className={styles.capabilities} aria-label="Supported capabilities"><span>PDF, CSV & images</span><span>Native bank formats & Excel</span><span>Extracted evidence</span><span>CSV & Excel exports</span></div>
  <section id="workflow" className={styles.workflow}>
   <div className={styles.sectionHeading}><h2>From upload to checked records.</h2><p>Check the extracted descriptions, names and categories before exporting.</p></div>
   <div className={styles.workflowContent}>
    <div className={styles.stepButtons} role="group" aria-label="Explore the workflow">{steps.map((item,index)=><button type="button" key={item.name} aria-pressed={index===step} onClick={()=>setStep(index)}>{item.name}<ActionIcon name={index===step?"external":"forward"}/></button>)}</div>
    <div className={styles.stepDetail} key={step} aria-live="polite"><div className={styles.stepCopy}><h3>{steps[step].title}</h3><p>{steps[step].body}</p></div>
     {step===0?<div className={styles.fileExample}><span aria-hidden="true"><ActionIcon name="upload"/></span><div><strong>September_statement.pdf</strong><small>PDF · Example source file</small></div><span>Ready to upload</span></div>:step===1?<div className={styles.reviewExample}><div><small>From the statement</small><code>UPI/SWIGGY/402018/FOOD ORDER</code></div><span aria-hidden="true"><ActionIcon name="down"/></span><div><small>For your review</small><strong>Swiggy <span>Food & dining</span></strong><b>− ₹684.00</b></div></div>:<div className={styles.exportExample}>{['CSV','Excel','Tally XML'].map((format,index)=><div key={format}><strong>{format}</strong><span>{index===2?'Paid accounting tools':'Included in Free'}</span></div>)}</div>}
    </div>
   </div>
  </section>
  <section id="built-for" className={styles.audiences}>
   <div className={styles.sectionHeading}><h2>Choose your workspace.</h2><p>Keep your own finances separate from your practice’s client records.</p></div>
   <article className={styles.personal}><span className={styles.workspaceIcon} aria-hidden="true"><UserRound size={28}/></span><h3>Personal finances</h3><p>Review transactions, check spending, plan a budget and ask questions about your records.</p><ul><li>Transaction review & extracted evidence</li><li>Analytics, budgets & Money Assistant</li><li>CSV & Excel exports</li></ul><Link href="/signup">Open a personal workspace <span aria-hidden="true"><ActionIcon name="external"/></span></Link></article>
   <article className={styles.practice}><span className={styles.workspaceIcon} aria-hidden="true"><Building2 size={28}/></span><h3>CA practice</h3><p>Keep each client’s extracted records together. Review uncertain rows, reconcile records and prepare accounting exports in a practice workspace.</p><ul><li>Client-scoped documents & review</li><li>Reconciliation & checked exports</li><li>Rules & accounting tools on eligible plans</li></ul><small>{caAllowance?`CA Free · ${caAllowance}`:'CA Free is available with a separate monthly allowance.'}</small><Link href="/signup?next=%2Fworkspaces%2Fnew">Set up your practice <span aria-hidden="true"><ActionIcon name="external"/></span></Link></article>
  </section>
  <section className={styles.principles}><div className={styles.sectionHeading}><h2>Keep the source in view.</h2><p>Review names and categories against the source before relying on them.</p></div><dl><div><dt>Keep your own originals</dt><dd>Original files are deleted after successful processing. Keep your own copy to check ambiguous results.</dd></div><div><dt>Amounts come from the source</dt><dd>AI helps with names and categories. Source extraction and financial checks handle dates, amounts and balances.</dd></div><div><dt>Access follows the workspace</dt><dd>Sign-in and workspace permissions control access to private records. <Link href="/privacy">Read our privacy notice <ActionIcon name="external"/></Link></dd></div></dl></section>
  <section className={styles.questions}><div className={styles.sectionHeading}><h2>Before you upload</h2></div><div className={styles.faq}><details><summary>What can I upload?<ActionIcon name="disclosure"/></summary><p>PDF, CSV, JPG, PNG, OFX, QFX, camt.053 XML, MT940 and Excel (.xls/.xlsx), up to 25 MB each. Native importers support defined formats; bank-specific layouts may need review or fail validation.</p></details><details><summary>Can I use it for free?<ActionIcon name="disclosure"/></summary><p>Personal Free and CA Free have separate monthly allowances. {personalAllowance?`Personal Free: ${personalAllowance}. `:''}Deleting statements does not restore used allowance. <Link href="/pricing">Compare current limits <ActionIcon name="external"/></Link></p></details><details><summary>Can I use international statements?<ActionIcon name="disclosure"/></summary><p>Supported formats can contain multiple currencies and regional dates. Support is not verified for every bank or layout. Checkout only offers enabled charging currencies; INR Tally exports have separate requirements.</p></details></div></section>
 </main>;
}
