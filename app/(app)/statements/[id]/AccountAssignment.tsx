"use client";
import {useRef,useState,useTransition} from "react";
import {useRouter} from "next/navigation";

type Account={id:string;name:string;institution:string|null;currency:string;last4?:string|null;active:boolean};

export default function AccountAssignment({documentId,value,accounts,detectedBankName=null,detectedLast4=null,detectedCurrency="INR"}:{documentId:string;value:string|null;accounts:Account[];detectedBankName?:string|null;detectedLast4?:string|null;detectedCurrency?:string|null}){
 const router=useRouter();
 const selectRef=useRef<HTMLSelectElement|null>(null);
 const [isPending,startTransition]=useTransition();
 const [selected,setSelected]=useState(value||"");
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const busy=saving||isPending;
 const activeAccounts=accounts.filter(a=>a.active);
 const detectedLabel=[detectedBankName,detectedLast4?`••••${detectedLast4}`:null].filter(Boolean).join(" ");
 const suggestedAccount=detectedLast4
  ?activeAccounts.find(a=>(a.last4||"").replace(/\D/g,"").slice(-4)===detectedLast4)
   || (detectedBankName?activeAccounts.find(a=>(a.institution||a.name).toUpperCase().includes(detectedBankName.toUpperCase())):undefined)
  :(detectedBankName?activeAccounts.find(a=>(a.institution||a.name).toUpperCase().includes(detectedBankName.toUpperCase())):undefined);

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

 async function createAndLink(){
  if(busy||!detectedLabel)return;
  setSaving(true);setError("");setMessage("");
  try{
   const currency=typeof detectedCurrency==="string"&&/^[A-Z]{3}$/.test(detectedCurrency)&&detectedCurrency!=="XXX"?detectedCurrency:"INR";
   const createRes=await fetch("/api/accounts",{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({
     name:detectedLabel,
     institution:detectedBankName||null,
     accountType:"bank",
     currency,
     last4:detectedLast4||null,
    }),
   });
   const created=await createRes.json().catch(()=>({}));
   if(!createRes.ok||typeof created.id!=="string")throw new Error(created.error||"Could not create account.");
   const linkRes=await fetch("/api/documents/"+encodeURIComponent(documentId),{
    method:"PATCH",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({financialAccountId:created.id}),
   });
   const linked=await linkRes.json().catch(()=>({}));
   if(!linkRes.ok)throw new Error(linked.error||"Account created, but could not link statement.");
   setSelected(created.id);
   const dupCount=Number(linked.duplicateCount||0);
   setMessage(dupCount>0?`Created & linked ${detectedLabel}. ${dupCount} overlapping duplicate ${dupCount===1?"transaction":"transactions"} flagged.`:"Created & linked "+detectedLabel+".");
   startTransition(()=>{router.refresh();});
  }catch(e){setError(e instanceof Error?e.message:"Could not create and link account.")}
  finally{setSaving(false)}
 }

 return <section className="card statement-account">
  <div><h2>Source account</h2><p className="muted">Group this statement with an account. Its transactions stay unchanged.</p></div>
  {!selected&&detectedLabel&&<div role="region" aria-label="Detected account suggestion" style={{gridColumn:"1 / -1",display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:12,padding:"12px 14px",borderRadius:12,background:"var(--cream-panel, #f5efe4)",border:"1px solid var(--border-subtle, rgba(40,35,31,0.14))"}}>
   <span style={{fontSize:14,fontWeight:500}}>Detected <strong>{detectedLabel}</strong> — {suggestedAccount?"Link existing account or create a new one":"Link existing account or Create & link in 1 click"}</span>
   <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
    {suggestedAccount
     ?<button type="button" className="capsule-btn capsule-outline" style={{height:36,padding:"6px 14px",fontSize:13,borderRadius:999}} disabled={busy} onClick={()=>void change(suggestedAccount.id)}>Link {suggestedAccount.name}</button>
     :(activeAccounts.length>0&&<button type="button" className="capsule-btn capsule-outline" style={{height:36,padding:"6px 14px",fontSize:13,borderRadius:999}} disabled={busy} onClick={()=>selectRef.current?.focus()}>Link existing account</button>)}
    <button type="button" className="capsule-btn capsule-primary" style={{height:36,padding:"6px 14px",fontSize:13,borderRadius:999}} disabled={busy} onClick={()=>void createAndLink()}>Create &amp; link in 1 click</button>
   </div>
  </div>}
  <label>Account<select ref={selectRef} disabled={busy} value={selected} onChange={e=>void change(e.target.value)}><option value="">Unassigned</option>{accounts.filter(a=>a.active||a.id===value).map(a=><option key={a.id} value={a.id}>{a.name}{a.institution?" · "+a.institution:""} · {a.currency}</option>)}</select></label>
  {error&&<p role="alert" className="status warn">{error}</p>}{message&&<p role="status" className="status ok">{message}</p>}
 </section>;
}

