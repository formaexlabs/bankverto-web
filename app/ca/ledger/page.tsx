"use client";
import AppNav from '../../components/AppNav';
import {useEffect,useState} from "react";
import Link from "next/link";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";
type Mapping={id:string;category_id:string;ledger_account:string;tax_code:string|null};
type Category={id:string;name:string};
export default function CALedger(){
 const [items,setItems]=useState<Mapping[]>([]),[cats,setCats]=useState<Category[]>([]),[category,setCategory]=useState(""),[account,setAccount]=useState(""),[tax,setTax]=useState(""),[error,setError]=useState(""),[saving,setSaving]=useState(false);
 async function load(){const [r,c]=await Promise.all([fetch("/api/ca/ledger"+window.location.search,{cache:"no-store"}),fetch("/api/ca/categories"+window.location.search,{cache:"no-store"})]);const d=await r.json().catch(()=>({}));if(r.ok)setItems(d.mappings||[]);else setError(d.error||"Could not load mappings.");if(c.ok){const x=await c.json().catch(()=>({}));setCats(x.categories||[])}setSaving(false)}
 useEffect(()=>{load()},[]);
 async function create(e:React.FormEvent){e.preventDefault();setSaving(true);setError("");const r=await fetch("/api/ca/ledger"+window.location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({categoryId:category,ledgerAccount:account,taxCode:tax||null})});const d=await r.json().catch(()=>({}));if(!r.ok){setError(d.error||"Could not save mapping.");setSaving(false);return}setCategory("");setAccount("");setTax("");load()}
 return <main className="page"><AppNav /><div className="section-head"><div><div className="eyebrow">CA Workspace</div><h1>Ledger mapping</h1><p className="muted">Map Bankverto categories to accounting ledger accounts and tax codes.</p></div><div style={{display:"flex",gap:8,alignItems:"center"}}><CAWorkspaceSwitcher/><Link className="btn" href="/ca/reconciliation">Reconciliation</Link><Link className="btn" href="/ca/documents">Documents</Link></div></div>
 {error&&<div className="status warn">{error}</div>}<form className="card" onSubmit={create} style={{display:"grid",gap:10,maxWidth:820,marginBottom:20}}><h2>Add mapping</h2><select aria-label="Category" required value={category} onChange={e=>setCategory(e.target.value)}><option value="">Select category</option>{cats.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><input aria-label="Ledger account" required maxLength={200} value={account} onChange={e=>setAccount(e.target.value)} placeholder="Ledger account"/><input aria-label="Tax code" maxLength={100} value={tax} onChange={e=>setTax(e.target.value)} placeholder="Tax code (optional)"/><button className="btn primary" disabled={saving}>{saving?"Saving…":"Save mapping"}</button></form>
 <section className="card"><h2>Mappings</h2>{items.length===0?<p className="muted">No ledger mappings yet.</p>:<div className="table-wrap"><table><thead><tr><th>Category</th><th>Ledger account</th><th>Tax code</th></tr></thead><tbody>{items.map(x=><tr key={x.id}><td>{cats.find(c=>c.id===x.category_id)?.name||"—"}</td><td>{x.ledger_account}</td><td>{x.tax_code||"—"}</td></tr>)}</tbody></table></div>}</section></main>
}
