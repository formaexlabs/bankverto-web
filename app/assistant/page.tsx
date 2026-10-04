"use client";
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
 <div className="topline"><div><div className="eyebrow">Personal Finance</div><h1>Money Assistant</h1><p className="muted">Ask questions about the transactions Bankverto has processed for you.</p></div></div>
 <section className="card assistant-panel" aria-busy={loading}><p className="muted">Blank dates use the latest transaction and the history window included in your plan. Each answer shows its actual date range.</p><div className="assistant-prompts">{prompts.map(p=><button key={p} disabled={loading} className="btn" type="button" onClick={()=>{setQuestion(p);ask(p)}}>{p}</button>)}</div>
 <div className="analytics-filters"><label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div><textarea className="assistant-question" aria-label="Question for Money Assistant" value={question} onChange={e=>setQuestion(e.target.value)} placeholder="e.g. Where did I spend the most this month?" maxLength={1200} rows={4}/>
 <div className="assistant-submit"><span className="muted">{question.length}/1200</span><button className="btn primary" disabled={loading||!question.trim()} onClick={()=>ask()}>{loading?"Analyzing…":"Ask Money Assistant"}</button></div>
 {error&&<div role="alert" className="card" style={{marginTop:18}}><strong>Answer unavailable</strong><p className="muted">{error}</p></div>}
 {answer&&<div role="status" className="card" style={{marginTop:18,whiteSpace:"pre-wrap"}}><div className="eyebrow">{scope?.provider==='deterministic'?'Calculated summary':'Answer'}</div>{scope&&<p className="muted">Records from {scope.from} through {scope.to}.{scope.provider==='deterministic'?' AI interpretation is unavailable; this summary uses calculated transaction totals.':''}</p>}<p style={{lineHeight:1.7}}>{answer}</p><p className="muted" style={{marginBottom:0}}>Answers are based on processed Bankverto transaction data and may be incomplete when statements are missing.</p></div>}
 </section></main>;
}

