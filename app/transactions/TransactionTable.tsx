'use client';

import {useEffect,useMemo,useRef,useState} from 'react';
import {
  directionLabel,
  extractionConfidenceLabel,
  identityRole,
  merchantQualityLabel,
  railLabel,
  typeLabel,
} from '@/lib/transaction-identity';
import {formatCurrencyDecimal,formatTransactionDecimal} from '@/lib/decimal-format';

type Row={
  id:string;
  transaction_date:string;
  value_date:string|null;
  transaction_time:string|null;
  bank_reference:string|null;
  running_balance:number|string|null;
  statement_sequence:number|null;
  source_page:number|null;
  source_row:number|null;
  merchant_name:string|null;
  merchant_name_source:string|null;
  merchant_name_confidence:number|null;
  merchant_name_incomplete:boolean;
  merchant_raw:string|null;
  description:string|null;
  amount:number|string;
  currency:string;
  direction:string;
  confidence:number|null;
  review_required:boolean;
  category_id:string|null;
  category_source:string|null;
  category_confidence:number|null;
  category_review_required:boolean;
  category_rationale:string|null;
  transaction_label:string|null;
  transaction_type:string|null;
  payment_rail:string|null;
  identity_type:string|null;
};

type Category={id:string;name:string;kind:string};

type FlowFilter='all'|'credit'|'debit';

export default function TransactionTable({initialRows,caWorkspaceId,hideFilters=false,readOnly=false}:{initialRows:Row[];caWorkspaceId?:string;hideFilters?:boolean;readOnly?:boolean}){
  const [rows,setRows]=useState<Row[]>(initialRows);
  const [draftNames,setDraftNames]=useState<Record<string,string>>({});
  const [categories,setCategories]=useState<Category[]>([]);
  const [categoriesLoaded,setCategoriesLoaded]=useState(false);
  const [categoryError,setCategoryError]=useState('');
  const [categoryRetry,setCategoryRetry]=useState(0);
  const [query,setQuery]=useState('');
  const [review,setReview]=useState(false);
  const [flow,setFlow]=useState<FlowFilter>('all');
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [minAmount,setMinAmount]=useState('');
  const [maxAmount,setMaxAmount]=useState('');
  const [saving,setSaving]=useState<string|null>(null);
  const [lastSaved,setLastSaved]=useState<string|null>(null);
  const [error,setError]=useState('');
  const searchRef=useRef<HTMLInputElement|null>(null);

  useEffect(()=>{setRows(initialRows)},[initialRows]);

  useEffect(()=>{
    const controller=new AbortController();
    setCategoriesLoaded(false);setCategoryError('');
    const url=caWorkspaceId
      ?'/api/ca/categories?workspaceId='+encodeURIComponent(caWorkspaceId)
      :'/api/categories';

    fetch(url,{signal:controller.signal,cache:'no-store'})
      .then(async response=>{
        const body:unknown=await response.json().catch(()=>({}));
        const data=(body&&typeof body==='object'?body:{}) as {categories?:Category[];error?:string};
        if(!response.ok)throw new Error(data.error||'Could not load categories.');
        setCategories(Array.isArray(data.categories)?data.categories:[]);
        setCategoriesLoaded(true);
      })
      .catch(reason=>{if(!controller.signal.aborted)setCategoryError(reason instanceof Error?reason.message:'Could not load categories.')});
    return()=>controller.abort();
  },[caWorkspaceId,categoryRetry]);

  useEffect(()=>{
    if(hideFilters)return;
    const onKeyDown=(event:KeyboardEvent)=>{
      if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown',onKeyDown);
    return()=>window.removeEventListener('keydown',onKeyDown);
  },[hideFilters]);

  const visible=useMemo(()=>{
    if(hideFilters)return rows;
    const normalizedQuery=query.trim().toLowerCase();
    const min=minAmount.trim()===''?null:Number(minAmount);
    const max=maxAmount.trim()===''?null:Number(maxAmount);

    return rows.filter(row=>{
      const haystack=[row.merchant_name,row.merchant_raw,row.description]
        .map(value=>String(value||'').toLowerCase())
        .join(' ');
      const amount=Math.abs(Number(row.amount));

      return (!normalizedQuery||haystack.includes(normalizedQuery))
        &&(!review||(row.review_required||row.category_review_required||row.merchant_name_incomplete))
        &&(flow==='all'||row.direction===flow)
        &&(!from||row.transaction_date>=from)
        &&(!to||row.transaction_date<=to)
        &&(min===null||Number.isNaN(min)||amount>=min)
        &&(max===null||Number.isNaN(max)||amount<=max);
    });
  },[rows,query,review,flow,from,to,minAmount,maxAmount,hideFilters]);

  async function update(id:string,patch:Record<string,unknown>){
    if(saving)return false;
    setSaving(id);
    setError('');
    try{
      const response=await fetch('/api/transactions/'+id,{
        method:'PATCH',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(patch),
      });
      const body:unknown=await response.json().catch(()=>({}));
      const data=(body&&typeof body==='object'?body:{}) as {transaction?:Partial<Row>;error?:string};
      if(!response.ok)throw new Error(data.error||'Could not save transaction. Please try again.');
      setRows(currentRows=>currentRows.map(row=>row.id===id?{...row,...(data.transaction||{})}:row));
      setLastSaved(id);
      if('merchant_name' in patch){
        setDraftNames(current=>{
          const next={...current};
          delete next[id];
          return next;
        });
      }
      return true;
    }catch(reason){
      setError(reason instanceof Error?reason.message:'Could not save transaction.');
      return false;
    }finally{
      setSaving(null);
    }
  }

  const needsReview=(row:Row)=>row.review_required||row.category_review_required||row.merchant_name_incomplete;

  async function saveAndMarkReviewed(row:Row){
    const name=(draftNames[row.id]??row.merchant_name??row.merchant_raw??'').trim();
    if(!name){setError('Confirm a counterparty name before marking this transaction reviewed.');return}
    if(row.category_review_required&&!row.category_id){setError('Choose a category before marking this transaction reviewed.');return}
    const patch:Record<string,unknown>={merchant_name:name,review_required:false};
    if(row.category_id)patch.category_id=row.category_id;
    await update(row.id,patch);
  }

  function clearFilters(){
    setQuery('');
    setReview(false);
    setFlow('all');
    setFrom('');
    setTo('');
    setMinAmount('');
    setMaxAmount('');
  }

  const filtered=query||review||flow!=='all'||from||to||minAmount||maxAmount;
  const noFinalizedRows=rows.length===0;

  return <div className='transaction-table-shell'>
    {categoryError&&<p role='alert' className='status warn'>{categoryError} <button type='button' className='btn small' onClick={()=>setCategoryRetry(value=>value+1)}>Retry categories</button></p>}
    {error&&<p role='alert' className='status warn'>{error}</p>}
    {readOnly&&<p className='ledger-readonly-note'>Firm-managed CA record · transaction corrections are view-only for client members.</p>}

    {!hideFilters&&!noFinalizedRows&&<div className='ledger-filters'>
      <label className='ledger-search'>
        <span>Search</span>
        <span className='search-control'>
          <input ref={searchRef} aria-label='Search transactions' value={query} onChange={event=>setQuery(event.target.value)} placeholder='Merchant, narration, evidence'/>
          <kbd>Ctrl/⌘ K</kbd>
        </span>
      </label>

      <label>
        <span>From</span>
        <input type='date' value={from} onChange={event=>setFrom(event.target.value)}/>
      </label>

      <label>
        <span>To</span>
        <input type='date' value={to} onChange={event=>setTo(event.target.value)}/>
      </label>

      <div className='ledger-segments' role='group' aria-label='Transaction direction'>
        <span>Flow</span>
        <div>
          {(['all','credit','debit'] as const).map(value=><button type='button' key={value} aria-pressed={flow===value} className={flow===value?'active':''} onClick={()=>setFlow(value)}>
            {value==='all'?'All':value==='credit'?'Inflow':'Outflow'}
          </button>)}
        </div>
      </div>

      <label className='amount-filter'>
        <span>Amount</span>
        <span>
          <input aria-label='Minimum amount' inputMode='decimal' value={minAmount} onChange={event=>setMinAmount(event.target.value)} placeholder='Min'/>
          <i>—</i>
          <input aria-label='Maximum amount' inputMode='decimal' value={maxAmount} onChange={event=>setMaxAmount(event.target.value)} placeholder='Max'/>
        </span>
      </label>

      <label className='review-filter'>
        <span>Review</span>
        <span><input type='checkbox' checked={review} onChange={event=>setReview(event.target.checked)}/>Needs review</span>
      </label>
    </div>}

    {!hideFilters&&!noFinalizedRows&&<div className='ledger-result-line'>
      <span>{visible.length} visible on this statement page</span>
      {filtered&&<button type='button' onClick={clearFilters}>Clear filters</button>}
    </div>}

    {!noFinalizedRows&&<div className='table-wrap ledger-table-wrap'>
      <table className='table identity-ledger mobile-card-table'>
        <thead><tr><th>Date</th><th>Counterparty / evidence</th><th>What happened</th><th>Category</th><th>Amount</th><th>Audit</th><th></th></tr></thead>
        <tbody>
          {visible.map(row=><tr key={row.id}>
            <td data-label='Date'>
              <div className='statement-date'>
                <strong>{row.transaction_date}</strong>
                {row.transaction_time&&<span>{row.transaction_time}</span>}
                {row.value_date&&row.value_date!==row.transaction_date&&<span>Value {row.value_date}</span>}
              </div>
            </td>
            <td data-label='Counterparty'>
              <div className='merchant-cell'>
                <span className='evidence-label'>{identityRole(row.identity_type)}</span>
                <input
                  aria-label='Cleaned counterparty or statement evidence'
                  className='cell-input merchant-clean-name'
                  disabled={readOnly||saving!==null}
                  value={draftNames[row.id]??row.merchant_name??row.merchant_raw??''}
                  onChange={event=>setDraftNames(current=>({...current,[row.id]:event.target.value}))}
                  onBlur={event=>{
                    if(readOnly)return;
                    const name=event.target.value.trim();
                    if(!name){setError('Counterparty name cannot be empty.');return}
                    if(name!==(row.merchant_name??row.merchant_raw??''))void update(row.id,{merchant_name:name});
                  }}
                />
                <span className={'name-quality '+(row.merchant_name_incomplete?'needs-review':'')}>{merchantQualityLabel(row.merchant_name_source,row.merchant_name_incomplete)}</span>
                {row.merchant_raw&&<details className='bank-narration'>
                  <summary>View source evidence</summary>
                  <span>{row.merchant_raw}</span>
                  <div className='transaction-audit-meta'>
                    {row.bank_reference&&<p><b>Bank reference</b>{row.bank_reference}</p>}
                    {row.running_balance!=null&&<p><b>Running balance</b>{formatCurrencyDecimal(row.running_balance,row.currency)}</p>}
                    <p><b>Statement position</b>{row.statement_sequence?'Row '+row.statement_sequence:'Source row '+(row.source_row??'—')}{row.source_page?' · Page '+row.source_page:''}</p>
                  </div>
                </details>}
              </div>
            </td>
            <td data-label='Transaction'>
              <div className='transaction-meaning'>
                <strong>{row.transaction_label||directionLabel(row.direction)}</strong>
                <span><i>{railLabel(row.payment_rail)}</i><i>{typeLabel(row.transaction_type)}</i></span>
              </div>
            </td>
            <td data-label='Category'>
              <div className='category-cell'>
                <select aria-label='Transaction category' className='cell-input' disabled={readOnly||saving!==null||!categoriesLoaded} value={row.category_id||''} onChange={event=>void update(row.id,{category_id:event.target.value||null})}>
                  <option value=''>Uncategorized</option>
                  {row.category_id&&!categories.some(category=>category.id===row.category_id)&&<option value={row.category_id}>{categoryError?'Category unavailable':!categoriesLoaded?'Loading category…':'Saved category'}</option>}
                  {categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
                <span className={row.category_review_required?'needs-review':''} title={row.category_rationale||''}>
                  {row.category_source==='manual'?'Confirmed manually':row.category_review_required?'Category needs review':'Evidence categorized'}
                  {row.category_confidence!=null?' · '+Math.round(Number(row.category_confidence)*100)+'%':''}
                </span>
              </div>
            </td>
            <td data-label='Amount'>
              <div className={'ledger-amount '+row.direction}>
                <strong>{row.direction==='debit'?'−':'+'}{row.currency} {formatTransactionDecimal(row.amount,row.currency)}</strong>
                <span>{directionLabel(row.direction)}</span>
              </div>
            </td>
            <td data-label='Audit'>
              <div className='audit-state'>
                <strong>Row: {extractionConfidenceLabel(row.confidence)}</strong>
                <span>Name: {row.merchant_name_incomplete?'bank text incomplete':'evidence preserved'}</span>
                <span>Category: {row.category_review_required?'review needed':'evidence backed'}</span>
              </div>
            </td>
            <td data-label='Action'>{readOnly?<span className='muted'>View only</span>:<div className='review-action'>{needsReview(row)?<button className='btn small primary' disabled={saving!==null} onMouseDown={event=>event.preventDefault()} onClick={()=>void saveAndMarkReviewed(row)}>Save &amp; mark reviewed</button>:<button className='btn small' disabled={saving!==null} onClick={()=>void update(row.id,{review_required:true})}>Flag for review</button>}{lastSaved===row.id&&<span className='transaction-save-state' role='status'>Saved</span>}</div>}</td>
          </tr>)}
        </tbody>
      </table>
    </div>}

    {!visible.length&&<div className='empty-state ledger-empty'><h3>{hideFilters?'No matching transactions':noFinalizedRows?'No finalized transactions yet':'No matching transactions'}</h3><p className='muted'>{hideFilters?'Adjust the full-ledger filters above to broaden the result set.':noFinalizedRows?'The statement has not completed finalization. Check the processing status above; saved extraction and enrichment checkpoints will be reused on retry.':'Adjust the statement filters or clear them to return to the current page.'}</p></div>}
  </div>;
}
