"use client";
import FeatureAccess from "../../components/FeatureAccess";
import AppNav from '../../components/AppNav';
import {FormEvent,useCallback,useEffect,useState} from "react";
import Link from "../CAWorkspaceLink";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type Rule={id:string;name:string;pattern:string;merchant_name:string|null;category_id:string|null;enabled:boolean};
type Category={id:string;name:string};

export default function CARules(){
 const [restricted,setRestricted]=useState(false);
 const [planRequired,setPlanRequired]=useState(false);
 const [items,setItems]=useState<Rule[]>([]),[cats,setCats]=useState<Category[]>([]);
 const [name,setName]=useState(""),[pattern,setPattern]=useState(""),[merchant,setMerchant]=useState(""),[category,setCategory]=useState("");
 const [error,setError]=useState(""),[message,setMessage]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[toggling,setToggling]=useState("");

 const load=useCallback(async()=>{
  setLoading(true);setError("");setRestricted(false);
  try{
   const suffix=window.location.search;
   const [rulesResponse,categoriesResponse]=await Promise.all([fetch("/api/ca/rules"+suffix,{cache:"no-store"}),fetch("/api/ca/categories"+suffix,{cache:"no-store"})]);
   const [ruleData,categoryData]=await Promise.all([rulesResponse.json().catch(()=>({})),categoriesResponse.json().catch(()=>({}))]);
   if(rulesResponse.status===403){setRestricted(true);setPlanRequired(ruleData.code==="plan_required")}if(!rulesResponse.ok)throw Error(ruleData.error||"Could not load rules.");
   if(!categoriesResponse.ok)throw Error(categoryData.error||"Could not load categories.");
   setItems(ruleData.rules||[]);setCats(categoryData.categories||[]);
  }catch(e){setError(e instanceof Error?e.message:"Could not connect. Please retry.")}
  finally{setLoading(false)}
 },[]);
 useEffect(()=>{void load()},[load]);

 async function create(e:FormEvent){e.preventDefault();if(saving)return;setSaving(true);setError("");setMessage("");
  try{const r=await fetch("/api/ca/rules"+window.location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,pattern,merchantName:merchant||null,categoryId:category||null})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Could not create rule.");setName("");setPattern("");setMerchant("");setCategory("");setMessage("Rule created.");await load()}
  catch(e){setError(e instanceof Error?e.message:"Could not create rule.")}
  finally{setSaving(false)}
 }
 async function toggle(x:Rule){setToggling(x.id);setError("");setMessage("");
  try{const r=await fetch("/api/ca/rules"+window.location.search,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:x.id,enabled:!x.enabled})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Could not update rule.");setMessage(x.enabled?"Rule disabled.":"Rule enabled.");await load()}
  catch(e){setError(e instanceof Error?e.message:"Could not update rule.")}
  finally{setToggling("")}
 }
 return <main className="page ca-page"><AppNav/><div className="section-head"><div><h1>Rule library</h1><p className="muted">Match words in bank descriptions, regardless of capitalisation. Rules apply when new statements are processed. Conflicting rules need review.</p></div><div className="section-actions"><CAWorkspaceSwitcher/><Link className="btn" href="/ca/review">Review</Link><Link className="btn" href="/ca/clients">Clients</Link></div></div>
  {loading?<p role="status" className="muted">Checking practice access…</p>:restricted?<FeatureAccess feature="Custom rules" plan="CA Solo" description="Save your category and merchant corrections for future client statements." planRequired={planRequired}/>:<>
 {error&&<div role="alert" className="status warn">{error} <button type="button" className="btn small" onClick={()=>void load()}>Retry</button></div>}{message&&<div role="status" className="status ok">{message}</div>}
  <details className="ca-create-panel" open={items.length===0}><summary>Create a rule</summary>
  <form className="card" onSubmit={create} aria-busy={saving} style={{display:"grid",gap:20}}>
   <div className="form-fields">
    <label>Rule name<input required maxLength={200} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Monthly office rent"/></label>
    <label>Match text<input required minLength={3} maxLength={500} value={pattern} onChange={e=>setPattern(e.target.value)} placeholder="Text from the bank description"/></label>
    <label>Transaction name <span className="muted">Optional</span><input maxLength={200} value={merchant} onChange={e=>setMerchant(e.target.value)} placeholder="Confirmed name to use"/></label>
    <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Keep the extracted category</option>{cats.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   </div>
   <button className="btn primary" disabled={saving||loading}>{saving?"Saving…":"Create rule"}</button>
  </form></details>
  <section className="card" aria-busy={loading}><h2>Rules</h2>{loading?<p role="status" className="muted">Loading rules…</p>:items.length===0?<div className="empty-state"><h3>No rules yet</h3><p className="muted">Use a rule for a correction you can confirm from the statement.</p></div>:<div className="table-wrap"><table className="mobile-card-table ca-rules-table"><thead><tr><th scope="col">Name</th><th scope="col">Pattern</th><th scope="col">Merchant</th><th scope="col">Category</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead><tbody>{items.map(x=><tr key={x.id}><td data-label="Name">{x.name}</td><td data-label="Pattern">{x.pattern}</td><td data-label="Merchant">{x.merchant_name||"—"}</td><td data-label="Category">{cats.find(c=>c.id===x.category_id)?.name||"—"}</td><td data-label="Status">{x.enabled?"Enabled":"Disabled"}</td><td data-label="Action"><button type="button" className="btn small" disabled={toggling===x.id} onClick={()=>void toggle(x)}>{toggling===x.id?"Saving…":x.enabled?"Disable":"Enable"}</button></td></tr>)}</tbody></table></div>}</section>
 </>}
 </main>;
}

