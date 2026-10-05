"use client";
import FeatureAccess from "../../components/FeatureAccess";
import AppNav from '../../components/AppNav';
import {FormEvent,useCallback,useEffect,useState} from "react";
import Link from "../CAWorkspaceLink";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type Mapping={id:string;category_id:string;ledger_account:string;tax_code:string|null};
type Category={id:string;name:string};

export default function CALedger(){
 const [restricted,setRestricted]=useState(false);
 const [planRequired,setPlanRequired]=useState(false);
 const [items,setItems]=useState<Mapping[]>([]),[cats,setCats]=useState<Category[]>([]);
 const [category,setCategory]=useState(""),[account,setAccount]=useState(""),[tax,setTax]=useState("");
 const [error,setError]=useState(""),[message,setMessage]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false);

 const load=useCallback(async()=>{
  setLoading(true);setError("");setRestricted(false);
  try{
   const suffix=window.location.search;
   const [mappingResponse,categoryResponse]=await Promise.all([fetch("/api/ca/ledger"+suffix,{cache:"no-store"}),fetch("/api/ca/categories"+suffix,{cache:"no-store"})]);
   const [mappingData,categoryData]=await Promise.all([mappingResponse.json().catch(()=>({})),categoryResponse.json().catch(()=>({}))]);
   if(mappingResponse.status===403){setRestricted(true);setPlanRequired(mappingData.code==="plan_required")}if(!mappingResponse.ok)throw Error(mappingData.error||"Could not load mappings.");
   if(!categoryResponse.ok)throw Error(categoryData.error||"Could not load categories.");
   setItems(mappingData.mappings||[]);setCats(categoryData.categories||[]);
  }catch(e){setError(e instanceof Error?e.message:"Could not connect. Please retry.")}
  finally{setLoading(false)}
 },[]);
 useEffect(()=>{void load()},[load]);

 async function create(e:FormEvent){e.preventDefault();if(saving)return;setSaving(true);setError("");setMessage("");
  try{const r=await fetch("/api/ca/ledger"+window.location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({categoryId:category,ledgerAccount:account,taxCode:tax||null})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Could not save mapping.");setCategory("");setAccount("");setTax("");setMessage("Ledger mapping saved.");await load()}
  catch(e){setError(e instanceof Error?e.message:"Could not save mapping.")}
  finally{setSaving(false)}
 }
 return <main className="page ca-page"><AppNav/><div className="section-head"><div><h1>Ledger mapping</h1><p className="muted">Map Bankverto categories to accounting ledger accounts and tax codes.</p></div><div className="section-actions"><CAWorkspaceSwitcher/><Link className="btn" href="/ca/reconciliation">Reconciliation</Link><Link className="btn" href="/ca/documents">Documents</Link></div></div>
  {loading?<p role="status" className="muted">Checking practice access…</p>:restricted?<FeatureAccess feature="Ledger mapping" plan="CA Solo" description="Assign accounting ledgers and tax codes to transaction categories before export." planRequired={planRequired}/>:<>
 {error&&<div role="alert" className="status warn">{error} <button type="button" className="btn small" onClick={()=>void load()}>Retry</button></div>}{message&&<div role="status" className="status ok">{message}</div>}
  <details className="ca-create-panel" open={items.length===0}><summary>Add a ledger mapping</summary>
  <form className="card" onSubmit={create} aria-busy={saving} style={{display:"grid",gap:20}}>
   <div className="form-fields">
    <label>Category<select required value={category} onChange={e=>setCategory(e.target.value)}><option value="">Choose a category</option>{cats.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label>Ledger account<input required maxLength={200} value={account} onChange={e=>setAccount(e.target.value)} placeholder="Exact account name in your books"/></label>
    <label>Tax code <span className="muted">Optional</span><input maxLength={100} value={tax} onChange={e=>setTax(e.target.value)} placeholder="Code used in your accounting system"/></label>
   </div>
   <button className="btn primary" disabled={saving||loading}>{saving?"Saving…":"Save mapping"}</button>
  </form></details>
  <section className="card" aria-busy={loading}><h2>Mappings</h2>{loading?<p role="status" className="muted">Loading ledger mappings…</p>:items.length===0?<div className="empty-state"><h3>No ledger mappings yet</h3><p className="muted">Choose a ledger account for each category you want to export.</p></div>:<div className="table-wrap"><table className="mobile-card-table ca-ledger-table"><thead><tr><th scope="col">Category</th><th scope="col">Ledger account</th><th scope="col">Tax code</th></tr></thead><tbody>{items.map(x=><tr key={x.id}><td data-label="Category">{cats.find(c=>c.id===x.category_id)?.name||"—"}</td><td data-label="Ledger account">{x.ledger_account}</td><td data-label="Tax code">{x.tax_code||"—"}</td></tr>)}</tbody></table></div>}</section>
 </>}
 </main>;
}

