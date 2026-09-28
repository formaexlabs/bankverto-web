'use client';

import {useEffect,useMemo,useState} from 'react';
import {directionLabel,extractionConfidenceLabel,identityRole,merchantQualityLabel,railLabel,typeLabel} from '@/lib/transaction-identity';

import {formatDecimal} from '@/lib/decimal-format';

type Row={id:string;transaction_date:string;value_date:string|null;transaction_time:string|null;bank_reference:string|null;running_balance:number|string|null;statement_sequence:number|null;source_page:number|null;source_row:number|null;merchant_name:string|null;merchant_name_source:string|null;merchant_name_confidence:number|null;merchant_name_incomplete:boolean;merchant_raw:string|null;description:string|null;amount:number|string;currency:string;direction:string;confidence:number|null;review_required:boolean;category_id:string|null;category_source:string|null;category_confidence:number|null;category_review_required:boolean;category_rationale:string|null;transaction_label:string|null;transaction_type:string|null;payment_rail:string|null;identity_type:string|null};
type Category={id:string;name:string;kind:string};

export default function TransactionTable({initialRows,caWorkspaceId}:{initialRows:Row[];caWorkspaceId?:string}){
 const [rows,setRows]=useState(initialRows);
 const [draftNames,setDraftNames]=useState<Record<string,string>>({});
 useEffect(()=>{setRows(initialRows)},[initialRows]);
 const [categories,setCategories]=useState<Category[]>([]);
 const [query,setQuery]=useState('');
 const [review,setReview]=useState(false);
 const [saving,setSaving]=useState<string|null>(null);
 const [error,setError]=useState('');
 useEffect(()=>{fetch(caWorkspaceId?'/api/ca/categories?workspaceId='+encodeURIComponent(caWorkspaceId):'/api/categories').then(async r=>{const x=await r.json();if(!r.ok)throw Error(x.error||'Could not load categories.');setCategories(x.categories||[])}).catch(e=>setError(e.message||'Could not load categories.'))},[caWorkspaceId]);
 const visible=useMemo(()=>rows.filter(r=>{
   const q=query.toLowerCase();
   return (!q||[r.merchant_name,r.merchant_raw,r.description].some(v=>String(v||'').toLowerCase().includes(q)))&&(!review||r.review_required);
 }),[rows,query,review]);
 async function update(id:string,patch:Record<string,unknown>){
   if(saving)return;
   setSaving(id);setError('');
   try{
    const r=await fetch('/api/transactions/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(patch)});
    const x=await r.json();
    if(!r.ok)throw new Error(x.error||'Could not save transaction. Please try again.');
    setRows(rs=>rs.map(row=>row.id===id?{...row,...x.transaction}:row));
    if('merchant_name' in patch)setDraftNames(names=>{const next={...names};delete next[id];return next});
   }catch(e){setError(e instanceof Error?e.message:'Could not save transaction')}finally{setSaving(null)}
 }
 return <div>{error&&<p role='alert' className='status warn'>{error}</p>}
  <div className='filters'><input aria-label='Search transactions' value={query} onChange={e=>setQuery(e.target.value)} placeholder='Search this page…'/><label className='check'><input type='checkbox' checked={review} onChange={e=>setReview(e.target.checked)}/> Needs review</label><span className='muted'>{visible.length} transactions</span></div>
  <table className='table identity-ledger'><thead><tr><th>Date</th><th>Counterparty / evidence</th><th>What happened</th><th>Category</th><th>Amount</th><th>Audit</th><th></th></tr></thead><tbody>
   {visible.map(r=><tr key={r.id}>
    <td data-label='Date'><div className='statement-date'><strong>{r.transaction_date}</strong>{r.transaction_time&&<span>{r.transaction_time}</span>}{r.value_date&&r.value_date!==r.transaction_date&&<span>Value {r.value_date}</span>}</div></td>
    <td data-label='Counterparty'><div className='merchant-cell'><span className='evidence-label'>{identityRole(r.identity_type)}</span><input aria-label='Cleaned counterparty or statement evidence' className='cell-input merchant-clean-name' disabled={saving!==null} value={draftNames[r.id]??r.merchant_name??r.merchant_raw??''} onChange={e=>setDraftNames(names=>({...names,[r.id]:e.target.value}))} onBlur={e=>{const name=e.target.value.trim();if(!name){setError('Counterparty name cannot be empty.');return}if(name!==(r.merchant_name??r.merchant_raw??''))update(r.id,{merchant_name:name})}}/><span className={'name-quality '+(r.merchant_name_incomplete?'needs-review':'')}>{merchantQualityLabel(r.merchant_name_source,r.merchant_name_incomplete)}</span>{r.merchant_raw&&<details className='bank-narration'><summary>View source evidence</summary><span>{r.merchant_raw}</span><div className='transaction-audit-meta'>{r.bank_reference&&<p><b>Bank reference</b>{r.bank_reference}</p>}{r.running_balance!=null&&<p><b>Running balance</b>{r.currency} {formatDecimal(r.running_balance)}</p>}<p><b>Statement position</b>{r.statement_sequence?'Row '+r.statement_sequence:'Source row '+(r.source_row??'—')}{r.source_page?' · Page '+r.source_page:''}</p></div></details>}</div></td>
    <td data-label='Transaction'><div className='transaction-meaning'><strong>{r.transaction_label||directionLabel(r.direction)}</strong><span><i>{railLabel(r.payment_rail)}</i><i>{typeLabel(r.transaction_type)}</i></span></div></td>
    <td data-label='Category'><div className='category-cell'><select aria-label='Transaction category' className='cell-input' disabled={saving!==null} value={r.category_id||''} onChange={e=>update(r.id,{category_id:e.target.value||null})}><option value=''>Uncategorized</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><span className={r.category_review_required?'needs-review':''} title={r.category_rationale||''}>{r.category_source==='manual'?'Confirmed manually':r.category_review_required?'Category needs review':'Evidence categorized'}{r.category_confidence!=null?' · '+Math.round(Number(r.category_confidence)*100)+'%':''}</span></div></td>
    <td data-label='Amount'><div className={'ledger-amount '+r.direction}><strong>{r.direction==='debit'?'−':'+'}{r.currency} {formatDecimal(r.amount)}</strong><span>{directionLabel(r.direction)}</span></div></td><td data-label='Audit'><div className='audit-state'><strong>Row: {extractionConfidenceLabel(r.confidence)}</strong><span>Name: {r.merchant_name_incomplete?'bank text incomplete':'evidence preserved'}</span><span>Category: {r.category_review_required?'review needed':'evidence backed'}</span></div></td>
    <td><button className='btn small' disabled={saving!==null} onClick={()=>update(r.id,{review_required:!r.review_required})}>{r.review_required?'Mark reviewed':'Review'}</button></td>
   </tr>)}
  </tbody></table>{!visible.length&&<p className='muted'>No transactions match the current filters.</p>}
 </div>
}
