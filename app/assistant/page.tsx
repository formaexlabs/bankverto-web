"use client";
import AppNav from '../components/AppNav';

import {useState} from "react";
import Link from "next/link";

const prompts=["Where did I spend the most?","What is my net cash flow?","How much am I spending on subscriptions?","What are my biggest expense categories?"];

export default function AssistantPage(){
 const [from,setFrom]=useState(""),[to,setTo]=useState("");
 const [question,setQuestion]=useState(""); const [answer,setAnswer]=useState(""); const [loading,setLoading]=useState(false); const [error,setError]=useState("");
 async function ask(q=question){
   const value=q.trim(); if(!value||loading)return;
   setLoading(true);setError("");setAnswer("");
   try{const r=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:value,from:from||null,to:to||null})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Unable to answer.");setAnswer(d.answer||"No answer available.");}
   catch(e){setError(e instanceof Error?e.message:"Unable to answer.");}finally{setLoading(false);}
 }
 return <main className="shell dashboard"><AppNav />
 <div className="topline"><div><div className="eyebrow">Personal Finance</div><h1>Money Assistant</h1><p className="muted">Ask questions about the transactions Bankverto has processed for you.</p></div></div>
 <section className="card" style={{maxWidth:900}}><div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:18}}>{prompts.map(p=><button key={p} disabled={loading} className="btn" type="button" onClick={()=>{setQuestion(p);ask(p)}}>{p}</button>)}</div>
 <div className="analytics-filters"><label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div><textarea aria-label="Question for Money Assistant" value={question} onChange={e=>setQuestion(e.target.value)} placeholder="e.g. Where did I spend the most this month?" maxLength={1200} rows={4} style={{width:"100%",resize:"vertical"}}/>
 <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:10}}><span className="muted">{question.length}/1200</span><button className="btn primary" disabled={loading||!question.trim()} onClick={()=>ask()}>{loading?"Analyzing…":"Ask Money Assistant"}</button></div>
 {error&&<div className="card" style={{marginTop:18}}><strong>Something went wrong</strong><p className="muted">{error}</p></div>}
 {answer&&<div className="card" style={{marginTop:18,whiteSpace:"pre-wrap"}}><div className="eyebrow">Answer</div><p style={{lineHeight:1.7}}>{answer}</p><p className="muted" style={{marginBottom:0}}>Answers are based on processed Bankverto transaction data and may be incomplete when statements are missing.</p></div>}
 </section></main>;
}

