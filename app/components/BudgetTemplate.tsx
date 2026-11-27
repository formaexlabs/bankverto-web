'use client';
import {useState} from 'react';
import Link from 'next/link';
import {Check, FileText, LayoutTemplate} from 'lucide-react';
import styles from './BudgetTemplate.module.css';
import type {TemplateLimit} from '@/lib/budget-template';

type Preview={limits:TemplateLimit[];availableSlots:number;from:string;to:string};

export default function BudgetTemplate({onApplied}:{onApplied?:()=>Promise<void>}){
 const [preview,setPreview]=useState<Preview|null>(null);
 const [selected,setSelected]=useState<boolean[]>([]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [saved,setSaved]=useState(0);
 const selectedCount=selected.filter(Boolean).length;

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

 return <section className={styles.document} aria-labelledby="budget-template-heading" aria-busy={busy}>
  <header className={styles.header}>
   <div><div className={styles.mark}><LayoutTemplate size={24} aria-hidden="true"/></div>
    <h2 id="budget-template-heading">Budget from your statements</h2>
    <p>Start with your average category spending from the last two completed months.</p>
   </div>
   <button type="button" className="btn" disabled={busy} onClick={()=>void generate()}>
    {preview?'Regenerate template':busy?'Preparing template…':'Generate template'}
   </button>
  </header>
  {error&&<p role="alert" className="status warn">{error}</p>}
  {saved>0&&<p role="status" className={styles.callout}><Check size={18} aria-hidden="true"/><span>
   {saved} {saved===1?'budget added':'budgets added'}. {!onApplied&&<Link href="/plan?tab=budgets">Open Budgets</Link>}
  </span></p>}
  {preview&&(preview.limits.length===0?
   <p role="status" className={styles.callout}>No new limits found. Check your existing budgets and that both months have categorised transactions, or create a budget manually.</p>:
   <form onSubmit={event=>{event.preventDefault();void apply();}}>
    <div className={styles.callout}><FileText size={18} aria-hidden="true"/><span>
     <strong>{preview.from} to {preview.to}</strong>
     <span className={styles.hint}>Use this as a starting point. Check that both months have complete statements.</span>
    </span></div>
    <fieldset className={styles.limits} disabled={busy}>
     <legend>Suggested monthly limits</legend>
     {preview.limits.map((limit,index)=><div className={styles.row} data-selected={selected[index]} key={limit.currency+limit.categoryId}>
      <label className={styles.category}><input type="checkbox" checked={selected[index]} onChange={event=>{
       const checked=event.target.checked;
       setSelected(items=>items.map((value,i)=>i===index?checked:value));
      }}/><span>{limit.name}</span></label>
      <label className={styles.amount}>
       <span>{limit.currency}</span>
       <input aria-label={`Monthly limit for ${limit.name} in ${limit.currency}`} required={selected[index]} disabled={!selected[index]} inputMode="decimal" pattern="[0-9]{1,15}([.][0-9]{1,2})?" value={limit.monthlyLimit} onChange={event=>{
        const monthlyLimit=event.target.value;
        setPreview(current=>current&&({...current,limits:current.limits.map((item,i)=>i===index?{...item,monthlyLimit}:item)}));
       }}/>
      </label>
     </div>)}
    </fieldset>
    <footer className={styles.actions}>
     <span aria-live="polite">{selectedCount} selected{preview.limits.length>preview.availableSlots?` · ${preview.availableSlots} open budget slots`:''}</span>
     <button className="btn primary" disabled={busy||selectedCount===0||selectedCount>preview.availableSlots}>
      {busy?'Applying…':'Apply selected budgets'}
     </button>
    </footer>
   </form>)}
 </section>;
}
