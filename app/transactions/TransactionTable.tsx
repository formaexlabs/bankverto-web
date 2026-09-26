'use client';

import {useEffect,useMemo,useState} from 'react';

type Row={id:string;transaction_date:string;merchant_name:string|null;merchant_raw:string|null;description:string|null;amount:number|string;currency:string;direction:string;confidence:number|null;review_required:boolean;category_id:string|null};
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
  <div className='filters'><input aria-label='Search transactions' value={query} onChange={e=>setQuery(e.target.value)} placeholder='Search merchant or description…'/><label className='check'><input type='checkbox' checked={review} onChange={e=>setReview(e.target.checked)}/> Needs review</label><span className='muted'>{visible.length} transactions</span></div>
  <table className='table'><thead><tr><th>Date</th><th>Merchant</th><th>Category</th><th>Description</th><th>Direction</th><th>Amount</th><th>Confidence</th><th></th></tr></thead><tbody>
   {visible.map(r=><tr key={r.id}>
    <td>{r.transaction_date}</td>
    <td><div className='merchant-cell'><input aria-label='Cleaned merchant name' className='cell-input merchant-clean-name' value={r.merchant_name||r.merchant_raw||''} onChange={e=>setRows(rs=>rs.map(x=>x.id===r.id?{...x,merchant_name:e.target.value}:x))} onBlur={e=>update(r.id,{merchant_name:e.target.value})}/>{r.merchant_raw&&<span className='merchant-original' title={r.merchant_raw}>Original: {r.merchant_raw}</span>}</div></td>
    <td><select aria-label='Transaction category' className='cell-input' value={r.category_id||''} onChange={e=>update(r.id,{category_id:e.target.value||null})}><option value=''>Uncategorized</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></td>
    <td><input aria-label='Transaction description' className='cell-input' value={r.description||''} onChange={e=>setRows(rs=>rs.map(x=>x.id===r.id?{...x,description:e.target.value}:x))} onBlur={e=>update(r.id,{description:e.target.value})}/></td>
    <td>{r.direction}</td><td className='amount'>{r.currency} {Number(r.amount).toLocaleString('en-IN')}</td><td>{r.confidence==null?'—':Math.round(r.confidence*100)+'%'}</td>
    <td><button className='btn small' disabled={saving===r.id} onClick={()=>update(r.id,{review_required:!r.review_required})}>{r.review_required?'Mark reviewed':'Review'}</button></td>
   </tr>)}
  </tbody></table>{!visible.length&&<p className='muted'>No transactions match the current filters.</p>}
 </div>
}
