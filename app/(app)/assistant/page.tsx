"use client";
import BudgetTemplate from '@/app/components/BudgetTemplate';
import PageHeader from '@/app/components/PageHeader';
import styles from '@/app/components/WorkspaceDesk.module.css';

import {ASSISTANT_NOTICE_VERSION} from '@/lib/legal-policy';
import {useState} from "react";
import Link from "next/link";

const prompts=["Where did I spend the most?","What was my net account movement?","Which expense categories were largest?"];

export default function AssistantPage(){
 const [useAI,setUseAI]=useState(false),[aiAnswer,setAiAnswer]=useState(false);
 const [from,setFrom]=useState(""),[to,setTo]=useState("");
 const [question,setQuestion]=useState(""); const [answer,setAnswer]=useState(""); const [loading,setLoading]=useState(false); const [error,setError]=useState("");
 const [scope,setScope]=useState<{from:string;to:string}|null>(null);
 const [submittedQuestion,setSubmittedQuestion]=useState("");
 async function ask(q=question){
   const value=q.trim(); if(!value||loading)return;
   setLoading(true);setError("");setAnswer("");setScope(null);setAiAnswer(false);setSubmittedQuestion(value);
   try{const r=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:value,from:from||null,to:to||null,useAI,aiNoticeVersion:useAI?ASSISTANT_NOTICE_VERSION:undefined})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Unable to answer.");if(typeof d.answer!=="string"||!d.answer.trim())throw Error("No verified answer was returned. Try again.");setAnswer(d.answer);setAiAnswer(d.provider==='cloudflare_workers_ai');if(d.date_range)setScope(d.date_range);}
   catch(e){setError(e instanceof Error?e.message:"Unable to answer.");}finally{setLoading(false);}
 }
 return <main className={"shell dashboard "+styles.desk+' '+styles.assistant}>
 <PageHeader iconKey="assistant" className={styles.header}><div><h1>Money Assistant</h1><p className="muted">Review spending and account movement. You can also build a budget from imported statements.</p></div></PageHeader>
 <div className={styles.assistantLayout}><section className={styles.composer} aria-labelledby="question-heading" aria-busy={loading}><div className="form-intro"><h2 id="question-heading">Ask about your finances</h2><p className="muted">Dates are optional. Leave them blank to use the latest transaction and your plan&apos;s history limit; the answer will show the dates used. <Link href="/privacy#money-assistant-processing">Privacy details</Link>.</p></div>
 <div className={styles.dateScope}><label>From<input type="date" value={from} disabled={loading} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={to} disabled={loading} onChange={e=>setTo(e.target.value)}/></label></div><label className="assistant-question-label">Your question<textarea className="assistant-question" value={question} disabled={loading} onChange={e=>setQuestion(e.target.value)} placeholder="e.g. Where did I spend the most this month?" maxLength={1200} rows={4}/></label>
 <div className={styles.promptList}><span>Suggested questions</span>{prompts.map(p=><button key={p} disabled={loading} type="button" onClick={()=>setQuestion(p)}>{p}</button>)}</div>
 <label className="field-hint"><input type="checkbox" checked={useAI} disabled={loading} onChange={e=>setUseAI(e.target.checked)}/> Use optional AI answer: send my question and minimized financial summaries to Cloudflare Workers AI. <Link href="/privacy#money-assistant-processing">Processing notice</Link>.</label><div className="assistant-submit"><span className="muted">{question.length}/1200</span><button className="btn primary" disabled={loading||!question.trim()} onClick={()=>ask()}>{loading?"Checking your transactions…":"Ask Money Assistant"}</button></div>
 </section><section className={styles.answerPane} aria-labelledby="answer-heading" aria-busy={loading}><div className={styles.panelHead}><h2 id="answer-heading">Financial summary</h2><span>Based on imported records</span></div>
 {submittedQuestion&&<p className={styles.askedQuestion}>{submittedQuestion}</p>}
 {loading&&<p className={styles.emptyAnswer} role="status">Checking the selected records…</p>}
 {!loading&&!answer&&!error&&<div className={styles.emptyAnswer}><h3>No summary yet</h3><p>Choose a suggested question or write your own. Dates are optional; the answer will show the records used.</p></div>}
 {error&&<div role="alert" className="assistant-response"><strong>Answer unavailable</strong><p className="muted">{error}</p></div>}
 {answer&&<div role="status" className="assistant-response"><div className="eyebrow">{aiAnswer?"AI-assisted answer":"Calculated summary"}</div>{scope&&<p className="muted">Records from {scope.from} through {scope.to}.</p>}<p>{answer}</p><nav aria-label="Related finance views"><Link href="/analytics">Analytics</Link> · <Link href="/plan?tab=budgets">Budgets</Link> · <Link href="/plan?tab=subscriptions">Subscriptions</Link> · <Link href="/accounts">Accounts</Link></nav><p className="muted">Answers use your processed transactions. Missing statements can make them incomplete.</p></div>}
 </section></div><details className={styles.assistantTemplate}><summary>Build a budget from recent spending</summary><p>Preview average category spending from the last two completed months. Review each suggested limit before applying it.</p><BudgetTemplate/></details></main>;
}
