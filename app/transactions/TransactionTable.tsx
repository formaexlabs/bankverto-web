'use client';

import {useEffect,useMemo,useState} from 'react';
import {directionLabel,identityRole,railLabel,typeLabel} from '@/lib/transaction-identity';

type Row={id:string;transaction_date:string;merchant_name:string|null;merchant_raw:string|null;description:string|null;amount:number|string;currency:string;direction:string;confidence:number|null;review_required:boolean;category_id:string|null;transaction_label:string|null;transaction_type:string|null;payment_rail:string|null;identity_type:string|null};
type Category={id:string;name:string;kind:string};

export default function TransactionTable({initialRows}:{initialRows:Row[]}){
 const [rows,setRows]=useState(initialRows);
 const [categories,setCategories]=useState<Category[]>([]);
 const [query,setQuery]=useState('');
 const [review,setReview]=useState(false);
 const [saving,setSaving]=useState<string|null>(null);
 const [error,setError]=useState('');
 useEffect(()=>{fetch('/api/categories').then(r=>r.json()).then(x=>setCategories(x.categories||[])).catch(()=>{})},[]);
 const visible=useMemo(()=>rows.filter(r=>{
   const q=query.toLowerCase();
   return (!q||[r.merchant_name,r.merchant_raw,r.description].some(v=>String(v||'').toLowerCase().includes(q)))&&(!review||r.review_required);
 }),[rows,query,review]);
 async function update(id:string,patch:Record<string,unknown>){
   setSaving(id);setError('');
   try{
    const r=await fetch('/api/transactions/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(patch)});
    if(!r.ok)throw new Error();
    const x=await r.json();
    setRows(rs=>rs.map(row=>row.id===id?{...row,...x.transaction}:row));
   }catch(e){setError(e instanceof Error?e.message:'Could not save transaction')}finally{setSaving(null)}
 }
 return <div>
  <div className='filters'><input aria-label='Search transactions' value={query} onChange={e=>setQuery(e.target.value)} placeholder='Search name or bank narration…'/><label className='check'><input type='checkbox' checked={review} onChange={e=>setReview(e.target.checked)}/> Needs review</label><span className='muted'>{visible.length} transactions</span></div>
  <table className='table identity-ledger'><thead><tr><th>Date</th><th>Counterparty / evidence</th><th>What happened</th><th>Category</th><th>Amount</th><th>Audit</th><th></th></tr></thead><tbody>
   {visible.map(r=><tr key={r.id}>
    <td>{r.transaction_date}</td>
    <td><div className='merchant-cell'><span className='evidence-label'>{identityRole(r.identity_type)}</span><input aria-label='Cleaned counterparty or statement evidence' className='cell-input merchant-clean-name' value={r.merchant_name||r.merchant_raw||''} onChange={e=>setRows(rs=>rs.map(x=>x.id===r.id?{...x,merchant_name:e.target.value}:x))} onBlur={e=>update(r.id,{merchant_name:e.target.value})}/>{r.merchant_raw&&<details className='bank-narration'><summary>View bank narration</summary><span>{r.merchant_raw}</span></details>}</div></td>
    <td><div className='transaction-meaning'><strong>{r.transaction_label||directionLabel(r.direction)}</strong><span><i>{railLabel(r.payment_rail)}</i><i>{typeLabel(r.transaction_type)}</i></span></div></td>
    <td><select aria-label='Transaction category' className='cell-input' value={r.category_id||''} onChange={e=>update(r.id,{category_id:e.target.value||null})}><option value=''>Uncategorized</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></td>
    <td><div className={'ledger-amount '+r.direction}><strong>{r.direction==='debit'?'−':'+'}{r.currency} {Number(r.amount).toLocaleString('en-IN')}</strong><span>{directionLabel(r.direction)}</span></div></td><td><div className='audit-state'><strong>{r.confidence==null?'Not scored':Math.round(r.confidence*100)+'% extraction'}</strong><span>{r.review_required?'Review required':'Ready for review trail'}</span></div></td>
    <td><button className='btn small' disabled={saving===r.id} onClick={()=>update(r.id,{review_required:!r.review_required})}>{r.review_required?'Mark reviewed':'Review'}</button></td>
   </tr>)}
  </tbody></table>{!visible.length&&<p className='muted'>No transactions match the current filters.</p>}
 </div>
}
