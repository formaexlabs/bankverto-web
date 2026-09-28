"use client";
import {formatDecimal} from '@/lib/decimal-format';
import AppNav from '../../components/AppNav';

import {useEffect,useState} from "react";
import Link from "next/link";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";
import {directionLabel,identityRole,merchantQualityLabel,railLabel,typeLabel} from "@/lib/transaction-identity";

type Item={id:string;transaction_date:string;value_date:string|null;transaction_time:string|null;bank_reference:string|null;running_balance:string|null;statement_sequence:number|null;source_page:number|null;source_row:number|null;merchant_name:string|null;merchant_name_source:string|null;merchant_name_confidence:number|null;merchant_name_incomplete:boolean;merchant_raw:string|null;description:string|null;transaction_label:string|null;transaction_type:string|null;payment_rail:string|null;identity_type:string|null;direction:string;amount:string;currency:string;ai_confidence:number|null;duplicate_candidate:boolean;document_id:string;documents?:{original_filename:string}|null};

export default function CAReview(){
 const [items,setItems]=useState<Item[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");

 useEffect(()=>{
   fetch("/api/ca/review"+window.location.search,{cache:"no-store"})
     .then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not load review queue");setItems(d.transactions||[]);})
     .catch(e=>setError(e instanceof Error?e.message:"Could not load review queue"))
     .finally(()=>setLoading(false));
 },[]);

 return <main className="page"><AppNav />
   <div className="section-head">
     <div><div className="eyebrow">CA Workspace</div><h1>Review queue</h1><p className="muted">Transactions flagged for human review, including low-confidence or duplicate candidates.</p></div>
     <div style={{display:"flex",gap:8,alignItems:"center"}}><CAWorkspaceSwitcher/><Link className="btn" href="/ca/documents">Documents</Link><Link className="btn" href="/ca/team">Team</Link></div>
   </div>
   {error&&<div className="status warn">{error}</div>}
   <section className="card">
     {loading?<p className="muted">Loading…</p>:items.length===0?<p className="muted">Review queue is clear.</p>:
       <div className="table-wrap"><table className="identity-ledger"><thead><tr><th>Date</th><th>Counterparty / evidence</th><th>What happened</th><th>Amount</th><th>Document</th><th>Flags</th><th>Action</th></tr></thead>
       <tbody>{items.map(x=><tr key={x.id}>
         <td><div className="statement-date"><strong>{x.transaction_date}</strong>{x.transaction_time&&<span>{x.transaction_time}</span>}{x.value_date&&x.value_date!==x.transaction_date&&<span>Value {x.value_date}</span>}</div></td><td><div className="merchant-cell"><span className="evidence-label">{identityRole(x.identity_type)}</span><strong>{x.merchant_name||x.description||"—"}</strong><span className={"name-quality "+(x.merchant_name_incomplete?"needs-review":"")}>{merchantQualityLabel(x.merchant_name_source,x.merchant_name_incomplete)}</span>{x.merchant_raw&&<details className="bank-narration"><summary>View source evidence</summary><span>{x.merchant_raw}</span><div className="transaction-audit-meta">{x.bank_reference&&<p><b>Bank reference</b>{x.bank_reference}</p>}{x.running_balance!=null&&<p><b>Running balance</b>{x.currency||"XXX"} {formatDecimal(x.running_balance)}</p>}<p><b>Statement position</b>{x.statement_sequence?"Row "+x.statement_sequence:"Source row "+(x.source_row??"—")}{x.source_page?" · Page "+x.source_page:""}</p></div></details>}</div></td>
         <td><div className="transaction-meaning"><strong>{x.transaction_label||directionLabel(x.direction)}</strong><span><i>{railLabel(x.payment_rail)}</i><i>{typeLabel(x.transaction_type)}</i></span></div></td>
         <td><div className={'ledger-amount '+x.direction}><strong>{x.direction==='debit'?'−':'+'}{x.currency||"XXX"} {formatDecimal(x.amount)}</strong><span>{directionLabel(x.direction)}</span></div></td>
         <td>{x.documents?.original_filename||"—"}</td>
         <td>{x.duplicate_candidate?"Duplicate candidate":"Review required"}</td>
         <td><Link className="btn" href={`/statements/${x.document_id}`}>Open statement</Link></td>
       </tr>)}</tbody></table></div>}
   </section>
 </main>;
}
