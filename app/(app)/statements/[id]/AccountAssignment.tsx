"use client";
import {useState,useTransition} from "react";
import {useRouter} from "next/navigation";

type Account={id:string;name:string;institution:string|null;currency:string;active:boolean};

export default function AccountAssignment({documentId,value,accounts}:{documentId:string;value:string|null;accounts:Account[]}){
 const router=useRouter();
 const [isPending,startTransition]=useTransition();
 const [selected,setSelected]=useState(value||"");
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const busy=saving||isPending;
 async function change(next:string){
  if(busy)return;
  const previous=selected;setSelected(next);setSaving(true);setError("");setMessage("");
  try{
   const response=await fetch("/api/documents/"+encodeURIComponent(documentId),{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({financialAccountId:next||null})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||"Could not update account.");
   const dupCount=Number(data.duplicateCount||0);
   setMessage(dupCount>0?`Statement account updated. ${dupCount} overlapping duplicate ${dupCount===1?"transaction":"transactions"} flagged and excluded from totals.`:"Statement account updated.");
   startTransition(()=>{router.refresh();});
  }catch(e){setSelected(previous);setError(e instanceof Error?e.message:"Could not update account.")}
  finally{setSaving(false)}
 }
 return <section className="card statement-account">
  <div><h2>Source account</h2><p className="muted">Group this statement with an account. Its transactions stay unchanged.</p></div>
  <label>Account<select disabled={busy} value={selected} onChange={e=>void change(e.target.value)}><option value="">Unassigned</option>{accounts.filter(a=>a.active||a.id===value).map(a=><option key={a.id} value={a.id}>{a.name}{a.institution?" · "+a.institution:""} · {a.currency}</option>)}</select></label>
  {error&&<p role="alert" className="status warn">{error}</p>}{message&&<p role="status" className="status ok">{message}</p>}
 </section>;
}

