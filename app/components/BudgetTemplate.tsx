'use client';
import {useState} from 'react';
import Link from 'next/link';
import type {TemplateLimit} from '@/lib/budget-template';

type Preview={limits:TemplateLimit[];availableSlots:number;from:string;to:string};

export default function BudgetTemplate({onApplied}:{onApplied?:()=>Promise<void>}){
 const [preview,setPreview]=useState<Preview|null>(null);
 const [selected,setSelected]=useState<boolean[]>([]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [saved,setSaved]=useState(0);

 async function generate(){
  setBusy(true);setError('');setPreview(null);setSaved(0);
  try{
   const response=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({intent:'budget_template'})});
   const data=await response.json();
   if(!response.ok)throw Error(data.error||'Could not create a budget preview.');
   setPreview(data);setSelected(data.limits.map((_:TemplateLimit,index:number)=>index<data.availableSlots));
  }catch(e){setError(e instanceof Error?e.message:'Could not create a budget preview.');}
  finally{setBusy(false);}
 }

 async function apply(){
  if(!preview||busy)return;
  const budgets=preview.limits.filter((_,index)=>selected[index]);
  if(!budgets.length||budgets.length>preview.availableSlots)return;
  setBusy(true);setError('');
  try{
   const response=await fetch('/api/budgets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({budgets})});
   const data=await response.json();
   if(!response.ok)throw Error(data.error||'Could not apply the template.');
   setSaved(budgets.length);setPreview(null);
   await onApplied?.();
  }catch(e){setError(e instanceof Error?e.message:'Could not apply the template.');}
  finally{setBusy(false);}
 }

 return <section className="card section-space" aria-labelledby="budget-template-heading" aria-busy={busy}>
  <div className="section-head"><div>
   <h2 id="budget-template-heading">Budget from your statements</h2>
   <p className="muted">Start with average spending in your largest categories across the last two completed months. Review the limits before applying them.</p>
  </div><button type="button" className="btn" disabled={busy} onClick={()=>void generate()}>Generate template</button></div>
  {error&&<p role="alert" className="status warn">{error}</p>}
  {saved>0&&<p role="status">{saved} {saved===1?'budget added':'budgets added'}. {!onApplied&&<Link href="/budgets">Open Budgets</Link>}</p>}
  {preview&&preview.limits.length>preview.availableSlots&&<p className="muted">Your plan has {preview.availableSlots} open budget slots.</p>}
  {preview&&(preview.limits.length===0?<p role="status">No new category limits found. Check existing budgets, import and categorise statements for both {preview.from.slice(0,7)} and {preview.to.slice(0,7)}, or create a budget manually.</p>:
   <form className="form-stack" onSubmit={event=>{event.preventDefault();void apply();}}>
    <p className="muted">Based on records from {preview.from} through {preview.to}. Check that both months are complete.</p>
    {preview.limits.map((limit,index)=><div className="grid grid2" key={limit.currency+limit.categoryId}>
     <label className="rollover-choice"><input type="checkbox" checked={selected[index]} disabled={busy} onChange={event=>{const checked=event.target.checked;setSelected(items=>items.map((value,i)=>i===index?checked:value));}}/>{limit.name} ({limit.currency})</label>
     <label>Monthly limit<input required={selected[index]} disabled={busy||!selected[index]} inputMode="decimal" pattern="[0-9]{1,15}([.][0-9]{1,2})?" value={limit.monthlyLimit} onChange={event=>{
      const monthlyLimit=event.target.value;
      setPreview(current=>current&&({...current,limits:current.limits.map((item,i)=>i===index?{...item,monthlyLimit}:item)}));
     }}/></label>
    </div>)}
    <button className="btn primary" disabled={busy||!selected.some(Boolean)||selected.filter(Boolean).length>preview.availableSlots}>Apply selected budgets</button>
   </form>)}
 </section>;
}
