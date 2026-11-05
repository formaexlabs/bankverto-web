"use client";

import {useState} from 'react';
import Link from 'next/link';
import {ArrowRight,ArrowUpRight,Check,ChevronDown,FileText,FileUp,FileSpreadsheet,Files,ScanLine,Download,Users,Building2,UserRound,Globe2} from 'lucide-react';
import Brand from './Brand';
import ActionIcon from './ActionIcon';
import ProcessingAvailability from './ProcessingAvailability';
import {freePlanAllowance,type PublicFreePlan} from '@/lib/public-plan-copy';
import styles from './HomeExperience.module.css';

const example=[
 {date:'02 Sep',raw:'UPI/SWIGGY/402018/FOOD ORDER',name:'Swiggy',category:'Food & dining',amount:'− ₹684.00'},
 {date:'04 Sep',raw:'ACH/EMPLOYER/SALARY/SEP2026',name:'Salary credit',category:'Income',amount:'+ ₹62,400.00'},
 {date:'08 Sep',raw:'NACH/HDFC ERGO/PREMIUM/882910',name:'HDFC ERGO',category:'Insurance',amount:'− ₹1,940.00'},
 {date:'11 Sep',raw:'UPI/MUMBAI METRO/TRANSIT/391021',name:'Mumbai Metro',category:'Transport',amount:'− ₹120.00'},
];
const steps=[
 {name:'Upload',body:'Add your statement in PDF, CSV, an image or a supported bank export.',Icon:FileUp},
 {name:'Review',body:'Check extracted names, dates and amounts. Uncertain rows stay flagged.',Icon:ScanLine},
 {name:'Export',body:'Download your checked records as Excel or CSV.',Icon:Download},
];

export default function HomeExperience({personalFree,caFree}:{personalFree:PublicFreePlan|null;caFree:PublicFreePlan|null}){
 const personalAllowance=freePlanAllowance(personalFree);
 const caAllowance=freePlanAllowance(caFree);
 const [selected,setSelected]=useState(0);
 const row=example[selected];
 return <main className={styles.home} data-home-page>
  <header className={styles.nav}>
   <div className={styles.navInner}><Brand/>
    <nav className={styles.links} aria-label="Main navigation"><a href="#workflow">How it works</a><Link href="/bank-statement-converter">Converter</Link><Link href="/personal-finance">Personal Finance</Link><Link href="/accountant-workspace">CA Workspace</Link><Link href="/pricing">Pricing</Link></nav>
    <div className={styles.navActions}><Link className={styles.signin} href="/login">Sign in</Link><Link className="btn primary" href="/signup">Create account <ActionIcon name="external"/></Link></div>
    <details className={styles.mobileNav} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus()}}}>
     <summary>Menu <ActionIcon name="menu"/></summary>
     <nav aria-label="Mobile main navigation" onClick={event=>{if(event.target instanceof Element&&event.target.closest('a'))event.currentTarget.closest('details')?.removeAttribute('open')}}><a href="#workflow">How it works</a><Link href="/bank-statement-converter">Converter</Link><Link href="/personal-finance">Personal Finance</Link><Link href="/accountant-workspace">CA Workspace</Link><Link href="/pricing">Pricing</Link><Link href="/login">Sign in</Link><Link href="/signup">Create account</Link></nav>
    </details>
   </div>
  </header>

  <section className={styles.hero} data-home-hero><div className={styles.heroInner}>
   <div className={styles.heroCopy}>
    <h1>Convert bank statements to Excel or CSV.</h1>
    <p className={styles.lede}>Upload your statements, check the transactions and take your records with you.</p>
    <ProcessingAvailability/>
    <div className={styles.capabilities} aria-label="Supported capabilities"><span><Files size={17} aria-hidden="true"/>PDF, images & bank exports</span><span><Download size={17} aria-hidden="true"/>Excel & CSV output</span><span><Globe2 size={17} aria-hidden="true"/>Source currencies preserved</span></div>
    <aside className={styles.practiceNote}><strong>Working with client statements?</strong><p>Keep each client’s files and reviews together in a dedicated CA workspace.</p><div><Link className={styles.primary} href="/signup?next=%2Fworkspaces%2Fnew">Set up your practice <ArrowUpRight size={16} aria-hidden="true"/></Link><Link className={styles.secondary} href="/pricing">Compare plans</Link></div></aside>
   </div>
   <div className={styles.converter}>
    <div className={styles.converterHeading}><strong>Bank statement converter</strong><span>Excel / CSV</span></div>
    <Link className={styles.uploadEntry} href="/upload"><FileUp size={42} strokeWidth={1.5} aria-hidden="true"/><strong>Start with your statement</strong><span className={styles.primary}>Upload a statement <ArrowRight size={18} aria-hidden="true"/></span><small>Sign in or create an account to continue</small></Link>
    <p>PDF · CSV · Excel · OFX / QFX · camt.053 XML · MT940 · JPG / PNG</p>
   </div>
  </div></section>

  <section id="workflow" className={styles.section}><div className={styles.split}>
   <div className={styles.workflowPreview} aria-label="Example statement workflow"><div className={styles.windowBar}><i/><i/><i/><span>Sample data</span></div><div className={styles.workflowBody}><div className={styles.fileName}><FileText size={28} aria-hidden="true"/><div><strong>September_statement.pdf</strong><span>Four example transactions</span></div></div><div className={styles.miniSteps}><span>Upload</span><ArrowRight size={14} aria-hidden="true"/><span>Review</span><ArrowRight size={14} aria-hidden="true"/><span>Export</span></div><dl className={styles.exampleFacts}><div><dt>Statement currency</dt><dd>INR</dd></div><div><dt>Money in</dt><dd>₹62,400.00</dd></div><div><dt>Money out</dt><dd>₹2,744.00</dd></div></dl><a className={styles.previewLink} href="#sample">Explore the sample <ArrowRight size={16} aria-hidden="true"/></a></div></div>
   <div className={styles.sectionCopy}><h2>From statement to records you can use.</h2><p>Bring the file you have. Bankverto extracts the transactions so you can review them before exporting.</p><ol className={styles.stepList}>{steps.map(({name,body,Icon},index)=><li key={name}><Icon size={22} strokeWidth={1.5} aria-hidden="true"/><div><h3>{index+1}. {name}</h3><p>{body}</p></div></li>)}</ol></div>
  </div></section>

  <section id="sample" className={styles.section}><div className={styles.split}>
   <div className={styles.sectionCopy}><h2>A clearer view of every transaction.</h2><p>Keep dates, descriptions, categories and amounts together. Select an example to see the original bank description.</p><ul className={styles.checks}><li><Check size={18} aria-hidden="true"/>Names and categories you can review</li><li><Check size={18} aria-hidden="true"/>Exact values in the statement’s currency</li><li><Check size={18} aria-hidden="true"/>Excel and CSV exports</li></ul></div>
   <div className={styles.outputPreview}><div className={styles.outputHeading}><FileSpreadsheet size={22} aria-hidden="true"/><strong>Statement workspace</strong><span>Sample data</span></div><div className={styles.previewRows} aria-label="Example transactions">{example.map((item,index)=><button key={item.raw} type="button" aria-pressed={index===selected} onClick={()=>setSelected(index)}><span>{item.date}</span><span><strong>{item.name}</strong><small>{item.category}</small></span><b>{item.amount}</b></button>)}</div><div className={styles.evidence} aria-live="polite"><span>Original bank description</span><code>{row.raw}</code><dl><div><dt>Counterparty</dt><dd>{row.name}</dd></div><div><dt>Category</dt><dd>{row.category}</dd></div><div><dt>Source amount</dt><dd>{row.amount}</dd></div></dl></div></div>
  </div></section>

  <section className={styles.section+' '+styles.tinted}><div className={styles.split}>
   <div className={styles.sectionCopy}><h2>One client at a time. One place for the work.</h2><p>Organise client statements, review the rows that need attention and prepare records for your books.</p><ul className={styles.featureRows}><li><Users size={21} aria-hidden="true"/>Keep statements with the right client</li><li><ScanLine size={21} aria-hidden="true"/>Review uncertain names and transactions</li><li><FileSpreadsheet size={21} aria-hidden="true"/>Export checked records on eligible plans</li></ul><Link className={styles.textLink} href="/signup?next=%2Fworkspaces%2Fnew">Open a CA workspace <ArrowUpRight size={17} aria-hidden="true"/></Link></div>
   <div className={styles.practicePreview} aria-label="Example practice workspace"><div className={styles.windowBar}><i/><i/><i/><span>Example workspace</span></div><div className={styles.practicePreviewBody}><div className={styles.miniNav}><Brand/><span>Clients</span><span>Statements</span><span>Review</span></div><div className={styles.practicePreviewHeading}><h3>Client statements</h3><span>Sample data</span></div><div className={styles.fileName}><FileText size={26} aria-hidden="true"/><div><strong>September_statement.pdf</strong><span>4 transactions · INR</span></div><span className={styles.ready}>For review</span></div><div className={styles.practiceValues}><span>Money in<strong>₹62,400.00</strong></span><span>Money out<strong>₹2,744.00</strong></span></div><div className={styles.reviewNote}><ScanLine size={22} aria-hidden="true"/><p>Compare names and categories with the original description.</p></div></div></div>
  </div></section>

  <section className={styles.section}><div className={styles.split}>
   <div className={styles.formatsPreview}><div className={styles.formatTitle}><Files size={26} aria-hidden="true"/><span>Your statement, your format</span></div><div className={styles.formatGrid}>{['PDF','CSV','XLS / XLSX','OFX / QFX','camt.053','MT940','JPG / PNG'].map(format=><span key={format}><FileText size={21} aria-hidden="true"/>{format}</span>)}</div><p><Globe2 size={19} aria-hidden="true"/>Indian and international statements</p></div>
   <div className={styles.sectionCopy}><h2>Different formats. Familiar records.</h2><p>Import supported PDFs, images, spreadsheets and native bank exports. The currency comes from your statement, with separate totals for different currencies.</p><p>Bank-specific layouts can need review or fail validation. Check the extracted rows against your own original before relying on them.</p><Link className={styles.textLink} href="/upload">Start with a statement <ArrowUpRight size={17} aria-hidden="true"/></Link></div>
  </div></section>

  <section id="built-for" className={styles.section+' '+styles.tinted}><div className={styles.container}>
   <div className={styles.centerHeading}><h2>For your own finances.<br/>For your practice.</h2><p>Choose the workspace that fits the records you are working with.</p></div>
   <div className={styles.audiences}><article><UserRound size={28} strokeWidth={1.5} aria-hidden="true"/><h3>Personal finances</h3><p>Review your statements, understand spending and keep your financial records together.</p><small>{personalAllowance?'Personal Free · '+personalAllowance:'Start with Personal Free.'}</small><Link href="/signup">Create a personal workspace <ArrowUpRight size={17} aria-hidden="true"/></Link></article><article><Building2 size={28} strokeWidth={1.5} aria-hidden="true"/><h3>CA practice</h3><p>Keep clients separate, check statement transactions and prepare accounting exports on eligible plans.</p><small>{caAllowance?'CA Free · '+caAllowance:'Start with CA Free.'}</small><Link href="/signup?next=%2Fworkspaces%2Fnew">Set up your practice <ArrowUpRight size={17} aria-hidden="true"/></Link></article></div>
  </div></section>

  <section className={styles.section}><div className={styles.container+' '+styles.questions}><h2>Before you start.</h2><div className={styles.faq}>
   <details><summary>How do I export a bank statement?<ChevronDown size={20} aria-hidden="true"/></summary><p>Sign in, upload a supported statement, check the extracted transactions, then download Excel or CSV from your workspace.</p></details>
   <details><summary>Can I start for free?<ChevronDown size={20} aria-hidden="true"/></summary><p>Yes. Personal Free and CA Free have separate monthly allowances. Current limits and paid features are listed on the <Link href="/pricing">pricing page</Link>.</p></details>
   <details><summary>Can I use international statements?<ChevronDown size={20} aria-hidden="true"/></summary><p>Supported formats can contain international currencies and regional dates. Every bank, layout and language is not verified. Checkout offers only enabled charging currencies.</p></details>
   <details><summary>What should I check before using the results?<ChevronDown size={20} aria-hidden="true"/></summary><p>Compare amounts, dates, names, categories and any flagged rows with your original statement. Extraction and AI enrichment can make mistakes.</p></details>
   <details><summary>What happens to the original file?<ChevronDown size={20} aria-hidden="true"/></summary><p>Originals are deleted after successful processing. Keep your own copy. Interrupted or failed uploads may remain for recovery. Read the <Link href="/privacy#statement-processing">Privacy Policy</Link> for processing and retention details.</p></details>
  </div></div></section>

  <section className={styles.closing}><div className={styles.container}><h2>Put your statements to work.</h2><p>Start with the records you have. Review them at your own pace.</p><Link className={styles.primary} href="/signup">Create free account <ArrowUpRight size={18} aria-hidden="true"/></Link><Link href="/pricing">Compare plans <ArrowRight size={17} aria-hidden="true"/></Link></div></section>
 </main>;
}
