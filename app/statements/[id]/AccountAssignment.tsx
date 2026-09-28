"use client";
import {useState} from "react";

type Account={id:string;name:string;institution:string|null;currency:string;active:boolean};

export default function AccountAssignment({documentId,value,accounts}:{documentId:string;value:string|null;accounts:Account[]}){
 const [selected,setSelected]=useState(value||"");
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 async function change(next:string){
  const previous=selected;setSelected(next);setSaving(true);setError("");setMessage("");
  try{
   const response=await fetch("/api/documents/"+encodeURIComponent(documentId),{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({financialAccountId:next||null})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||"Could not update account.");
   setMessage("Statement account updated.");
  }catch(e){setSelected(previous);setError(e instanceof Error?e.message:"Could not update account.")}
  finally{setSaving(false)}
 }
 return <section className="card statement-account">
  <div><div className="eyebrow">Financial account</div><h2>Source account</h2><p className="muted">Use this only to organize statements. It does not rewrite extracted transaction evidence.</p></div>
  <label>Account<select disabled={saving} value={selected} onChange={e=>void change(e.target.value)}><option value="">Unassigned</option>{accounts.filter(a=>a.active||a.id===value).map(a=><option key={a.id} value={a.id}>{a.name}{a.institution?" · "+a.institution:""} · {a.currency}</option>)}</select></label>
  {error&&<p role="alert" className="status warn">{error}</p>}{message&&<p role="status" className="status ok">{message}</p>}
 </section>;
}
