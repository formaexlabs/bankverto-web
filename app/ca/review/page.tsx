"use client";
import AppNav from '../../components/AppNav';

import {useEffect,useState} from "react";
import Link from "next/link";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type Item={id:string;transaction_date:string;merchant_name:string|null;description:string|null;amount:number;currency:string;ai_confidence:number|null;duplicate_candidate:boolean;document_id:string;documents?:{original_filename:string}|null};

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

 return <main className="page"><AppNav /><AppNav />
   <div className="section-head">
     <div><div className="eyebrow">CA Workspace</div><h1>Review queue</h1><p className="muted">Transactions flagged for human review, including low-confidence or duplicate candidates.</p></div>
     <div style={{display:"flex",gap:8,alignItems:"center"}}><CAWorkspaceSwitcher/><Link className="btn" href="/ca/documents">Documents</Link><Link className="btn" href="/ca/team">Team</Link></div>
   </div>
   {error&&<div className="status warn">{error}</div>}
   <section className="card">
     {loading?<p className="muted">Loading…</p>:items.length===0?<p className="muted">Review queue is clear.</p>:
       <div className="table-wrap"><table><thead><tr><th>Date</th><th>Merchant</th><th>Amount</th><th>Document</th><th>AI confidence</th><th>Flags</th><th>Action</th></tr></thead>
       <tbody>{items.map(x=><tr key={x.id}>
         <td>{x.transaction_date}</td><td>{x.merchant_name||x.description||"—"}</td>
         <td>{x.currency||"INR"} {Number(x.amount||0).toLocaleString("en-IN")}</td>
         <td>{x.documents?.original_filename||"—"}</td>
         <td>{x.ai_confidence==null?"—":`${Math.round(Number(x.ai_confidence)*100)}%`}</td>
         <td>{x.duplicate_candidate?"Duplicate candidate":"Review required"}</td>
         <td><Link className="btn" href={`/statements/${x.document_id}`}>Open statement</Link></td>
       </tr>)}</tbody></table></div>}
   </section>
 </main>;
}
