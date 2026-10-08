"use client";
import PageHeader from '@/app/components/PageHeader';
import AppNav from '../components/AppNav';

import {useState} from "react";
import Link from "next/link";

const prompts=["Where did I spend the most?","What is my net cash flow?","How much am I spending on subscriptions?","What are my biggest expense categories?"];

export default function AssistantPage(){
 const [from,setFrom]=useState(""),[to,setTo]=useState("");
 const [question,setQuestion]=useState(""); const [answer,setAnswer]=useState(""); const [loading,setLoading]=useState(false); const [error,setError]=useState("");
 const [scope,setScope]=useState<{from:string;to:string;provider:string}|null>(null);
 async function ask(q=question){
   const value=q.trim(); if(!value||loading)return;
   setLoading(true);setError("");setAnswer("");setScope(null);
   try{const r=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:value,from:from||null,to:to||null})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Unable to answer.");setAnswer(d.answer||"No answer available.");if(d.date_range)setScope({...d.date_range,provider:d.provider});}
   catch(e){setError(e instanceof Error?e.message:"Unable to answer.");}finally{setLoading(false);}
 }
 return <main className="shell dashboard"><AppNav />
 <PageHeader><div><h1>Money Assistant</h1><p className="muted">Ask questions about the transactions Bankverto has processed for you.</p></div></PageHeader>
 <div className="assistant-layout"><section className="card assistant-panel" aria-busy={loading}><div className="form-intro"><span className="form-kicker">Transaction insights</span><h2>Ask about your finances</h2><p className="muted">Leave the dates blank to use the latest transaction and your plan&apos;s history limit. The answer will show the dates used.</p></div>
 <div className="analytics-filters"><label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div><label className="assistant-question-label">Your question<textarea className="assistant-question" value={question} onChange={e=>setQuestion(e.target.value)} placeholder="e.g. Where did I spend the most this month?" maxLength={1200} rows={4}/></label>
 <div className="assistant-submit"><span className="muted">{question.length}/1200</span><button className="btn primary" disabled={loading||!question.trim()} onClick={()=>ask()}>{loading?"Checking your transactions…":"Ask Money Assistant"}</button></div>
 {error&&<div role="alert" className="assistant-response"><strong>Answer unavailable</strong><p className="muted">{error}</p></div>}
 {answer&&<div role="status" className="assistant-response"><div className="eyebrow">{scope?.provider==='deterministic'?'Calculated summary':'Answer'}</div>{scope&&<p className="muted">Records from {scope.from} through {scope.to}.{scope.provider==='deterministic'?' The assistant is unavailable. These totals are calculated from your transactions.':''}</p>}<p>{answer}</p><p className="muted">Answers use your processed transactions. Missing statements can make them incomplete.</p></div>}
 </section><aside className="assistant-suggestions"><h2>Start with a question</h2><div className="assistant-prompts">{prompts.map(p=><button key={p} disabled={loading} className="btn" type="button" onClick={()=>{setQuestion(p);ask(p)}}>{p}</button>)}</div></aside></div></main>;
}

