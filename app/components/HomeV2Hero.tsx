'use client';

import {useState} from 'react';
import Link from 'next/link';
import {ArrowLeft,ArrowRight,Check,Table2} from 'lucide-react';
import ProcessingAvailability from './ProcessingAvailability';
import styles from './HomeV2Hero.module.css';

type Format='TABLE'|'CSV'|'XLSX'|'JSON';
const transactions=[
 {date:'02 Nov',iso:'2026-11-02',description:'Salary credit',category:'Income',narration:'SALARY CREDIT / REF 0172026 / IMPS',amount:42000,balance:112000},
 {date:'03 Nov',iso:'2026-11-03',description:'UPI payment',category:'Payment',narration:'UPI/QR/12089 / REF 8841X21 / MERCH',amount:-8420,balance:103580},
 {date:'04 Nov',iso:'2026-11-04',description:'Card purchase',category:'Shopping',narration:'POS 8213 CARD / REF 7801 / RETAIL',amount:-1249,balance:102331},
] as const;
const formatRupees=(value:number)=>'₹'+Math.abs(value).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const signedRupees=(value:number)=>(value>=0?'+':'−')+formatRupees(value);
const csvRows=[
 'Date,Transaction Description,Original Bank Narration,Amount,Running Balance',
 ...transactions.map(row=>[row.iso,row.description,'"'+row.narration+'"',row.amount.toFixed(2),row.balance.toFixed(2)].join(',')),
].join('\n');
const jsonRows=JSON.stringify(transactions.map(({iso,description,narration,amount,balance})=>({
 date:iso,transactionDescription:description,originalBankNarration:narration,
 amount:amount.toFixed(2),runningBalance:balance.toFixed(2),
})),null,2);

export default function HomeV2Hero({anonymousPreview=false}:{anonymousPreview?:boolean}){
 const [format,setFormat]=useState<Format>('TABLE');
 const [selected,setSelected]=useState(0);
 return <section className={styles.hero} data-revamp-hero aria-labelledby="bv-hero-heading">
  <div className={styles.inner}>
   <div className={styles.copy}>
    <p className={styles.eyebrow}>BANKVERTO / THE FINANCIAL RECORDS WORKSPACE</p>
    <h1 id="bv-hero-heading" className={styles.headline}>Convert Bank Statements<span>to Excel, CSV &amp; Tally XML.</span></h1>
    <p className={styles.description}>From a bank file to a calm, reviewable ledger. Keep the original narration beside every amount, check what needs attention, and export the records you trust.</p>
    <div className={styles.actions}>
     <Link className={styles.primary} href="/upload">Start with a statement <ArrowRight size={18} aria-hidden="true"/></Link>
     {anonymousPreview&&<a className={styles.secondary} href="/try-converter">Try a limited preview <ArrowRight size={17} aria-hidden="true"/></a>}
     <a className={styles.secondary} href="#conversion-preview">Explore a sample <ArrowRight size={17} aria-hidden="true"/></a>
    </div>
    <div className={styles.availability}><ProcessingAvailability/></div>
    <p className={styles.foot}><Check size={16} aria-hidden="true"/> Supported PDF, image and bank exports · Sign-in required for full conversion</p>
    <nav className={styles.workspaceRoutes} aria-label="Explore Bankverto workspaces"><Link href="/personal-finance"><span><small>FOR YOUR FINANCES</small><strong>Personal Finance</strong></span><ArrowRight size={17} aria-hidden="true"/></Link><Link href="/accountant-workspace"><span><small>FOR YOUR PRACTICE</small><strong>CA Workspace</strong></span><ArrowRight size={17} aria-hidden="true"/></Link></nav>
   </div>
   <div id="conversion-preview" className={styles.stage} aria-label="Interactive synthetic example of a bank statement and reviewable transactions">
    <span className={styles.sampleNote}><span className={styles.sampleDot} aria-hidden="true"/>SYNTHETIC SAMPLE · NO FILE PROCESSED</span>
    <div className={styles.paper} aria-hidden="true">
     <span className={styles.paperKicker}>STATEMENT / EXAMPLE ONLY</span>
     <strong className={styles.paperBank}>Northstar Bank</strong>
     <span className={styles.paperAccount}>ACCOUNT ACTIVITY · NOV 2026</span>
     <div className={styles.paperMeta}><span>Opening balance</span><b>₹70,000.00</b></div>
     <div className={styles.paperDivider}/>
     <div className={styles.paperRows}>{transactions.map((row,index)=><p key={row.iso} className={index===selected?styles.paperCurrent:''}><span>{row.iso}</span><span>{row.narration}</span><strong>{signedRupees(row.amount)}</strong></p>)}</div>
     <div className={styles.paperMeta}><span>Closing balance</span><b>₹1,02,331.00</b></div>
    </div>
    <div className={styles.result}>
     <div className={styles.resultHeading}>
      <div><Table2 size={20} aria-hidden="true"/><strong>Structured preview</strong></div><span>3 TRANSACTIONS</span>
     </div>
     <div className={styles.formatNav}>
      <span>PREVIEW AS</span>
      <div className={styles.formatTabs} role="group" aria-label="Choose synthetic sample output format">{(['TABLE','CSV','XLSX','JSON'] as const).map(item=><button key={item} type="button" aria-pressed={format===item} aria-controls="bv-sample-output" onClick={()=>setFormat(item)}>{item}</button>)}</div>
     </div>
     <div id="bv-sample-output" className={styles.output} aria-live="polite" aria-label={format+' synthetic output sample'}>
      {format==='TABLE'||format==='XLSX'?<div className={styles.outputTable}>
       {format==='XLSX'&&<div className={styles.sheetLabel}>Sheet 1 · Statement transactions (illustrative preview)</div>}
       <div className={styles.rowHead}><span>Date</span><span>Transaction</span><span>Amount</span></div>
       {transactions.map((row,index)=><button key={row.iso} type="button" className={index===selected?styles.selectedRow:undefined} aria-pressed={index===selected} onMouseEnter={()=>setSelected(index)} onFocus={()=>setSelected(index)} onClick={()=>setSelected(index)}>
        <span className={styles.rowDate}>{row.date}</span><span className={styles.rowDescription}><strong>{row.description}</strong><small>{row.category} · Source row {index+1}</small></span><b className={row.amount>=0?styles.positive:undefined}>{signedRupees(row.amount)}</b>
       </button>)}
      </div>:<pre className={styles.codePreview} tabIndex={0} aria-label={format+" sample, scroll to read all fields"}>{format==='CSV'?csvRows:jsonRows}</pre>}
     </div>
     <div className={styles.sourceDetail}>
      <div className={styles.evidenceToolbar}><span>ORIGINAL BANK NARRATION · Row {selected+1} of {transactions.length}</span><div role="group" aria-label="Inspect source rows"><button type="button" aria-label="Previous source row" disabled={selected===0} onClick={()=>setSelected(index=>Math.max(0,index-1))}><ArrowLeft size={16} aria-hidden="true"/></button><button type="button" aria-label="Next source row" disabled={selected===transactions.length-1} onClick={()=>setSelected(index=>Math.min(transactions.length-1,index+1))}><ArrowRight size={16} aria-hidden="true"/></button></div></div>
      <div className={styles.evidenceContent} aria-live="polite" aria-atomic="true"><code>{transactions[selected].narration}</code><dl><div><dt>Transaction amount</dt><dd>{signedRupees(transactions[selected].amount)}</dd></div><div><dt>Running balance</dt><dd>{formatRupees(transactions[selected].balance)}</dd></div></dl></div>
     </div>
     <div className={styles.resultFooter}><span>Opening ₹70,000.00</span><strong>Closing ₹1,02,331.00</strong></div>
    </div>
    <div className={styles.stageSteps} aria-hidden="true"><span><b>01</b> Original statement</span><span><b>02</b> Reviewable ledger</span><span><b>03</b> Your export</span></div>
   </div>
  </div>
 </section>;
}
