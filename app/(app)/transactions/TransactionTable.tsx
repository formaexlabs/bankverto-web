'use client';
import {inferredColumnNames} from '@/lib/statement-evidence';
import {financialFaultLabel,reviewFieldLabel} from '@/lib/extraction-evidence';
import {balanceDeltas} from '@/lib/balance-deltas';
import FilterPanel from '@/app/components/FilterPanel';

import TableFrame from "@/app/components/TableFrame";
import {useCallback,useEffect,useId,useMemo,useRef,useState,useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {ChevronDown,ChevronUp,Check,Pencil,X} from 'lucide-react';
import {AnimatePresence,motion} from 'framer-motion';
import {SPRING_MICRO} from '@/lib/motion';
import {bulkApplyCategoryAction,bulkMarkReviewedAction,type BulkTransactionFilters} from './actions';
import {createTimeoutSignal} from '@/lib/abort-signal';
import reviewStyles from './StatementReview.module.css';
import {
  directionLabel,
  extractionConfidenceLabel,
  identityRole,
  merchantQualityLabel,
  railLabel,
  typeLabel,
} from '@/lib/transaction-identity';
import {formatDate} from '@/lib/display-date';
import {transactionMeaning,upiReviewHints} from '@/lib/transaction-meaning';
import {extractNarrationReferenceDetails} from '@/lib/universal-narration-parser';
import ConfirmAction from '../../components/ConfirmAction';
import TransactionAccounting from '../../components/TransactionAccounting';
import SourceReview, {type SourceSelection} from '../../components/SourceReview';
import {formatCurrencyDecimal,formatTransactionDecimal} from '@/lib/decimal-format';
import CrossAccountTransferBanner from '@/app/components/CrossAccountTransferBanner';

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
  source_serial:string|null;
  source_bbox:Record<string,unknown>|null;
  extraction_evidence:Record<string,unknown>|null;
  financial_confidence:number|null;
  narration_confidence:number|null;
  review_fields:string[]|null;
  merchant_name:string|null;
  merchant_name_source:string|null;
  merchant_name_confidence:number|null;
  merchant_name_incomplete:boolean;
  merchant_raw:string|null;
  description:string|null;
  manual_description?:string|null;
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
  transaction_label:string|null;semantic_model?:string|null;semantic_counterparty?:string|null;
  transaction_type:string|null;
  payment_rail:string|null;
  identity_type:string|null;
};

type Category={id:string;name:string;kind:string};

type FlowFilter='all'|'credit'|'debit';
const ROWS_PER_PAGE=100;

function splitDateDisplay(value:string,fallbackFormatted:string){
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return {dayMonth:fallbackFormatted,year:''};
  const dm=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'}).format(date);
  const yr=new Intl.DateTimeFormat('en-IN',{year:'numeric',timeZone:'Asia/Kolkata'}).format(date);
  return {dayMonth:dm,year:yr};
}

export default function TransactionTable({initialRows,caWorkspaceId,hideFilters=false,readOnly=false,documentId,sourceSha256,crossAccountCandidateCount=0,caClientId=null,statementCurrency=null,totalCount,bulkFilters}:{initialRows:Row[];caWorkspaceId?:string;hideFilters?:boolean;readOnly?:boolean;documentId?:string;sourceSha256?:string|null;crossAccountCandidateCount?:number;caClientId?:string|null;statementCurrency?:string|null;totalCount?:number;bulkFilters?:BulkTransactionFilters}){
  const resolveCurrency=(rowCurrency?:string|null)=>(rowCurrency&&rowCurrency!=='XXX')?rowCurrency:(statementCurrency&&statementCurrency!=='XXX'?statementCurrency:'XXX');
  const router=useRouter();
  const [isPending,startTransition]=useTransition();
  const ledgerId=useId();
  const [selected,setSelected]=useState<string[]>([]);
  const [selectAllMatching,setSelectAllMatching]=useState(false);
  const [bulkBusy,setBulkBusy]=useState(false);
  const [bulkMessage,setBulkMessage]=useState('');
  const [bulkCategory,setBulkCategory]=useState('');
  const selectAllRef=useRef<HTMLInputElement|null>(null);
  const [undo,setUndo]=useState<{id:string;patch:Record<string,unknown>}|null>(null);
  const [rows,setRows]=useState<Row[]>(initialRows);
  const deltas=useMemo(()=>balanceDeltas(rows,documentId),[rows,documentId]);
  const [draftNames,setDraftNames]=useState<Record<string,string>>({});
  const [descriptionEditor,setDescriptionEditor]=useState<{id:string;value:string}|null>(null);
  const [descriptionError,setDescriptionError]=useState('');
  const [categories,setCategories]=useState<Category[]>([]);
  const [categoriesLoaded,setCategoriesLoaded]=useState(false);
  const [categoryError,setCategoryError]=useState('');
  const [categoryRetry,setCategoryRetry]=useState(0);
  const [query,setQuery]=useState('');
  const [review,setReview]=useState(false);
  const [needsAttentionOnly,setNeedsAttentionOnly]=useState(false);
  const [flow,setFlow]=useState<FlowFilter>('all');
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [minAmount,setMinAmount]=useState('');
  const [maxAmount,setMaxAmount]=useState('');
  const [saving,setSaving]=useState<string|null>(null);
  const [lastSaved,setLastSaved]=useState<string|null>(null);
  const [error,setError]=useState('');
  const [expandedMobileIds,setExpandedMobileIds]=useState<string[]>([]);
  const [activeSourceReview,setActiveSourceReview]=useState<SourceSelection|null>(null);
  const lastSelectedIdRef=useRef<string|null>(null);
  const shiftKeyPressedRef=useRef(false);

  const [renderedRows,setRenderedRows]=useState(initialRows);
  const [page,setPage]=useState(1);
  if(renderedRows!==initialRows){setRenderedRows(initialRows);setRows(initialRows);setSelected([]);setSelectAllMatching(false);setDraftNames({});setDescriptionEditor(null);setDescriptionError('');setUndo(null);setExpandedMobileIds([]);setPage(1);}
  const filterKey=JSON.stringify([query,review,needsAttentionOnly,flow,from,to,minAmount,maxAmount]);
  const [renderedFilterKey,setRenderedFilterKey]=useState(filterKey);
  if(renderedFilterKey!==filterKey){setRenderedFilterKey(filterKey);setPage(1);}
  const categoryKey=JSON.stringify([caWorkspaceId,categoryRetry]);
  const [renderedCategories,setRenderedCategories]=useState(categoryKey);
  if(renderedCategories!==categoryKey){setRenderedCategories(categoryKey);setCategories([]);setCategoriesLoaded(false);setCategoryError('');}

  useEffect(()=>{
    const controller=new AbortController();
    const url=caWorkspaceId
      ?'/api/ca/categories?workspaceId='+encodeURIComponent(caWorkspaceId)
      :'/api/categories';

    fetch(url,{signal:controller.signal,cache:'no-store'})
      .then(async response=>{
        const body:unknown=await response.json().catch(()=>({}));
        if(controller.signal.aborted)return;
        const data=(body&&typeof body==='object'?body:{}) as {categories?:Category[];error?:string};
        if(!response.ok)throw new Error(data.error||'Could not load categories.');
        setCategories(Array.isArray(data.categories)?data.categories:[]);
        setCategoriesLoaded(true);
      })
      .catch(reason=>{if(!controller.signal.aborted)setCategoryError(reason instanceof Error?reason.message:'Could not load categories.')});
    return()=>controller.abort();
  },[caWorkspaceId,categoryRetry]);


  const lens=caWorkspaceId?'ca':'personal';
  const meanings=useMemo(()=>new Map(rows.map(row=>[row.id,transactionMeaning(row,lens)])),[rows,lens]);

  const openSourceCrop=(row:Row)=>{
    const meaning=meanings.get(row.id);
    setActiveSourceReview({
      transactionId:row.id,
      page:row.source_page,
      row:row.source_row,
      narration:row.merchant_raw||row.description||'',
      name:row.manual_description||row.transaction_label||meaning?.title||row.merchant_name||row.merchant_raw||'Transaction',
      sourceSerial:row.source_serial,
      hasCrop:Boolean(row.source_bbox||row.source_page),
      financialConfidence:row.financial_confidence,
      narrationConfidence:row.narration_confidence,
      reviewFields:row.review_fields,
      extractionEvidence:row.extraction_evidence,
    });
  };

  useEffect(()=>{
    const handler=(event:Event)=>{
      const txId=(event as CustomEvent<{transactionId?:string}>)?.detail?.transactionId;
      if(!txId)return;
      const target=rows.find(r=>r.id===txId);
      if(target){
        const meaning=meanings.get(target.id);
        setActiveSourceReview({
          transactionId:target.id,
          page:target.source_page,
          row:target.source_row,
          narration:target.merchant_raw||target.description||'',
          name:target.manual_description||target.transaction_label||meaning?.title||target.merchant_name||target.merchant_raw||'Transaction',
          sourceSerial:target.source_serial,
          hasCrop:Boolean(target.source_bbox||target.source_page),
          financialConfidence:target.financial_confidence,
          narrationConfidence:target.narration_confidence,
          reviewFields:target.review_fields,
          extractionEvidence:target.extraction_evidence,
        });
      }
    };
    window.addEventListener('bankverto:inspect-source-crop',handler);
    return()=>window.removeEventListener('bankverto:inspect-source-crop',handler);
  },[rows,meanings]);

  const isNeedsAttention=useCallback((row:Row)=>{
    const categoryName=categories.find(category=>category.id===row.category_id)?.name||'';
    const isSuspense=/suspense/i.test(categoryName)||/suspense\s*a\/?c/i.test(row.transaction_label||'');
    return !row.category_id||isSuspense||row.review_required||row.category_review_required||row.merchant_name_incomplete;
  },[categories]);
  const attentionCount=useMemo(()=>rows.filter(isNeedsAttention).length,[rows,isNeedsAttention]);

  const visible=useMemo(()=>{
    if(hideFilters)return rows;
    const normalizedQuery=query.trim().toLowerCase();
    const min=minAmount.trim()===''?null:Number(minAmount);
    const max=maxAmount.trim()===''?null:Number(maxAmount);

    return rows.filter(row=>{
      const meaning=meanings.get(row.id);
      const haystack=[meaning?.title,meaning?.reference,meaning?.maskedIdentifier,row.merchant_name,row.merchant_raw,row.description]
        .map(value=>String(value||'').toLowerCase())
        .join(' ');
      const amount=Math.abs(Number(row.amount));

      return (!normalizedQuery||haystack.includes(normalizedQuery))
        &&(!review||(row.review_required||row.category_review_required||row.merchant_name_incomplete))
        &&(!needsAttentionOnly||isNeedsAttention(row))
        &&(flow==='all'||row.direction===flow)
        &&(!from||row.transaction_date>=from)
        &&(!to||row.transaction_date<=to)
        &&(min===null||Number.isNaN(min)||amount>=min)
        &&(max===null||Number.isNaN(max)||amount<=max);
    });
  },[rows,meanings,isNeedsAttention,query,review,needsAttentionOnly,flow,from,to,minAmount,maxAmount,hideFilters]);

  const visibleSelected=visible.filter(row=>selected.includes(row.id)).map(row=>row.id);
  const totalPages=Math.max(1,Math.ceil(visible.length/ROWS_PER_PAGE));
  const currentPage=Math.min(page,totalPages);
  const paginatedRows=useMemo(()=>visible.slice((currentPage-1)*ROWS_PER_PAGE,currentPage*ROWS_PER_PAGE),[visible,currentPage]);
  const effectiveTotalCount=typeof totalCount==='number'&&totalCount>0?totalCount:visible.length;
  const pageIds=useMemo(()=>paginatedRows.map(row=>row.id),[paginatedRows]);
  const selectedOnPageCount=useMemo(()=>pageIds.filter(id=>selected.includes(id)).length,[pageIds,selected]);
  const allPageSelected=pageIds.length>0&&selectedOnPageCount===pageIds.length;
  const somePageSelected=selectedOnPageCount>0&&!allPageSelected;
  const canExpandToAllMatching=Boolean(allPageSelected&&hideFilters&&effectiveTotalCount>pageIds.length);
  const effectiveSelectedCount=selectAllMatching?effectiveTotalCount:selected.length;
  const relatedUpi=useMemo(()=>upiReviewHints(documentId?visible:[]),[documentId,visible]);

  useEffect(()=>{
    if(selectAllRef.current)selectAllRef.current.indeterminate=somePageSelected;
  },[somePageSelected]);

  const hasUnsavedEdit=(row:Row)=>{
    const draft=draftNames[row.id];
    if(draft===undefined)return false;
    return draft.trim()!==(row.merchant_name??row.merchant_raw??'').trim();
  };

  async function update(id:string,patch:Record<string,unknown>,options?:{refreshServer?:boolean}){
    if(saving||isPending)return false;
    const previous=rows.find(row=>row.id===id);
    if(!previous)return false;
    setSaving(id);
    setError('');
    // Optimistic update for instantaneous UI feedback while merchant_memory / ca_rules sync in background
    const optimisticPatch:Partial<Row>={...patch};
    if('category_id' in patch&&patch.category_id){
      optimisticPatch.category_review_required=false;
      optimisticPatch.category_source='user';
    }
    if('merchant_name' in patch&&typeof patch.merchant_name==='string'){
      optimisticPatch.merchant_name=patch.merchant_name;
      optimisticPatch.merchant_name_source='manual';
      optimisticPatch.merchant_name_incomplete=false;
    }
    setRows(currentRows=>currentRows.map(row=>row.id===id?{...row,...optimisticPatch}:row));
    const timeout=createTimeoutSignal(15000);
    try{
      const response=await fetch('/api/transactions/'+id,{
        method:'PATCH',
        signal:timeout.signal,
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(patch),
      });
      const body:unknown=await response.json().catch(()=>({}));
      const data=(body&&typeof body==='object'?body:{}) as {transaction?:Partial<Row>;error?:string};
      if(!response.ok)throw new Error(data.error||'Could not save transaction. Please try again.');
      setUndo({id,patch:Object.fromEntries(Object.keys(patch).map(key=>[key,key==='manual_description'?(previous.manual_description??null):previous[key as keyof Row]]))});
      setRows(currentRows=>currentRows.map(row=>row.id===id?{...row,...(data.transaction||{})}:row));
      setLastSaved(id);
      if('merchant_name' in patch){
        setDraftNames(current=>{
          const next={...current};
          delete next[id];
          return next;
        });
      }
      if(options?.refreshServer){
        startTransition(()=>{router.refresh();});
      }
      return true;
    }catch(reason){
      // Roll back optimistic state on failure
      setRows(currentRows=>currentRows.map(row=>row.id===id?previous:row));
      setError(reason instanceof Error?reason.message:'Could not save transaction.');
      return false;
    }finally{
      timeout.cleanup();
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

  async function reviewSelected(){
    setBulkBusy(true);setBulkMessage('');setError('');
    try{
      const result=await bulkMarkReviewedAction(
        selectAllMatching
          ?{scope:'all_matching',filters:bulkFilters||{},caWorkspaceId:caWorkspaceId||null}
          :{scope:'selected',ids:visibleSelected,caWorkspaceId:caWorkspaceId||null}
      );
      if(!result.ok&&result.updatedCount===0){
        setError(result.message);
        return;
      }
      if(result.ok){
        if(!selectAllMatching){
          const updatedSet=new Set(visibleSelected);
          setRows(currentRows=>currentRows.map(row=>updatedSet.has(row.id)?{...row,review_required:false,category_review_required:false,merchant_name_incomplete:false}:row));
        }else{
          setRows(currentRows=>currentRows.map(row=>({...row,review_required:false,category_review_required:false,merchant_name_incomplete:false})));
        }
        setBulkMessage(result.message);
      }else{
        setError(result.message);
      }
      setSelected([]);
      setSelectAllMatching(false);
      startTransition(()=>{router.refresh();});
    }catch(reason){
      setError(reason instanceof Error?reason.message:'Could not mark selected transactions reviewed.');
    }finally{setBulkBusy(false);}
  }

  async function applyBulkCategory(){
    if(!bulkCategory||(!selectAllMatching&&visibleSelected.length===0))return;
    setBulkBusy(true);setBulkMessage('');setError('');
    try{
      const result=await bulkApplyCategoryAction(
        selectAllMatching
          ?{scope:'all_matching',categoryId:bulkCategory,filters:bulkFilters||{},caWorkspaceId:caWorkspaceId||null}
          :{scope:'selected',ids:visibleSelected,categoryId:bulkCategory,caWorkspaceId:caWorkspaceId||null}
      );
      if(!result.ok&&result.updatedCount===0){
        setError(result.message);
        return;
      }
      if(result.ok){
        if(!selectAllMatching){
          const updatedSet=new Set(visibleSelected);
          setRows(currentRows=>currentRows.map(row=>updatedSet.has(row.id)?{...row,category_id:bulkCategory,category_source:'manual',category_review_required:false}:row));
        }else{
          setRows(currentRows=>currentRows.map(row=>({...row,category_id:bulkCategory,category_source:'manual',category_review_required:false})));
        }
        setBulkMessage(result.message);
      }else{
        setError(result.message);
      }
      setBulkCategory('');
      startTransition(()=>{router.refresh();});
    }catch(reason){
      setError(reason instanceof Error?reason.message:'Could not apply category.');
    }finally{setBulkBusy(false);}
  }

  function handleToggleSelectAllPage(checked:boolean){
    setSelectAllMatching(false);
    if(checked){
      setSelected(current=>{
        const next=new Set(current);
        for(const id of pageIds)next.add(id);
        return Array.from(next);
      });
    }else{
      const removeSet=new Set(pageIds);
      setSelected(current=>current.filter(id=>!removeSet.has(id)));
    }
  }

  async function applyRelatedCategory(categoryId:string,ids:string[]){
    setBulkBusy(true);setBulkMessage('');
    let saved=0;
    try{
      for(const id of ids)if(await update(id,{category_id:categoryId}))saved++;
      setBulkMessage(`${saved} of ${ids.length} matching transactions categorized. Financial values and financial-review flags were not changed.`);
      return saved===ids.length;
    }finally{setBulkBusy(false);}
  }

  function clearFilters(){
    setQuery('');
    setReview(false);
    setNeedsAttentionOnly(false);
    setFlow('all');
    setFrom('');
    setTo('');
    setMinAmount('');
    setMaxAmount('');
  }

  function handleRowSelectionChange(rowId:string,checked:boolean){
    setSelectAllMatching(false);
    const useRange=shiftKeyPressedRef.current&&lastSelectedIdRef.current&&lastSelectedIdRef.current!==rowId;
    shiftKeyPressedRef.current=false;
    if(useRange){
      const anchorIndex=visible.findIndex(item=>item.id===lastSelectedIdRef.current);
      const targetIndex=visible.findIndex(item=>item.id===rowId);
      if(anchorIndex!==-1&&targetIndex!==-1){
        const start=Math.min(anchorIndex,targetIndex);
        const end=Math.max(anchorIndex,targetIndex);
        const rangeIds=visible.slice(start,end+1).map(item=>item.id);
        setSelected(current=>{
          if(checked){
            const next=new Set(current);
            for(const id of rangeIds)next.add(id);
            return Array.from(next);
          }
          const removeSet=new Set(rangeIds);
          return current.filter(id=>!removeSet.has(id));
        });
        lastSelectedIdRef.current=rowId;
        return;
      }
    }
    setSelected(current=>checked?(current.includes(rowId)?current:[...current,rowId]):current.filter(id=>id!==rowId));
    lastSelectedIdRef.current=rowId;
  }

  function merchantTransactionIds(row:Row){
    const key=(row.merchant_name||row.semantic_counterparty||row.merchant_raw||'').trim().toLocaleLowerCase();
    if(!key)return [];
    return rows.filter(candidate=>candidate.direction===row.direction&&candidate.currency===row.currency&&
      (candidate.merchant_name||candidate.semantic_counterparty||candidate.merchant_raw||'').trim().toLocaleLowerCase()===key
    ).map(candidate=>candidate.id).filter(id=>id!==row.id);
  }

  function toggleMobileExpanded(id:string){
    setExpandedMobileIds(current=>current.includes(id)?current.filter(item=>item!==id):[...current,id]);
  }

  const filtered=query||review||needsAttentionOnly||flow!=='all'||from||to||minAmount||maxAmount;
  const noFinalizedRows=rows.length===0;

  return <div className='transaction-table-shell'>
    {categoryError&&<p role='alert' className='status warn'>{categoryError} <button type='button' className='btn small' onClick={()=>setCategoryRetry(value=>value+1)}>Retry categories</button></p>}
    {bulkMessage&&<p role='status'>{bulkMessage}</p>}
    {error&&<p role='alert' className='status warn'>{error}</p>}
    {undo&&!readOnly&&<p role='status'>Last correction saved. <button type='button' className='btn small' disabled={saving!==null||bulkBusy||isPending} onClick={async()=>{const previous=undo;if(await update(previous.id,previous.patch))setUndo(null)}}>Undo correction</button></p>}
    {crossAccountCandidateCount>0&&<div style={{marginBottom:12}}><CrossAccountTransferBanner count={crossAccountCandidateCount} mode={caWorkspaceId?'ca':'personal'} caClientId={caClientId} workspaceId={caWorkspaceId}/></div>}
    {readOnly&&<p className='ledger-readonly-note'>This record is read-only. Review locks and workspace permissions control corrections.</p>}

    {!hideFilters&&!noFinalizedRows&&<div className='tx-attention-row'>
      <button
        type='button'
        aria-pressed={needsAttentionOnly}
        className={needsAttentionOnly?'capsule-btn capsule-primary tx-attention-btn':'capsule-btn capsule-outline tx-attention-btn'}
        onClick={()=>setNeedsAttentionOnly(current=>!current)}
      >
        Needs Attention ({attentionCount})
      </button>
    </div>}

    {!hideFilters&&!noFinalizedRows&&<FilterPanel active={Boolean(filtered)}><div className='ledger-filters'>
      <label className='ledger-search'>
        <span>Search</span>
        <span className='search-control'>
          <input aria-label='Search transactions' value={query} onChange={event=>setQuery(event.target.value)} placeholder='Description or bank narration'/>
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

      <div className='amount-filter'>
        <span>Amount</span>
        <span className='amount-range'>
          <label>Minimum<input aria-label='Minimum amount' inputMode='decimal' value={minAmount} onChange={event=>setMinAmount(event.target.value)}/></label>
          <label>Maximum<input aria-label='Maximum amount' inputMode='decimal' value={maxAmount} onChange={event=>setMaxAmount(event.target.value)}/></label>
        </span>
      </div>

      <label className='review-filter'>
        <span>Review</span>
        <span><input type='checkbox' checked={review} onChange={event=>setReview(event.target.checked)}/>Needs review</span>
      </label>
    </div></FilterPanel>}

    {!hideFilters&&!noFinalizedRows&&<div className='ledger-result-line'>
      <span>{visible.length} visible on this statement page{selected.length>visibleSelected.length?' · '+(selected.length-visibleSelected.length)+' selected outside current filters (not included in actions)':''}</span>
      {!readOnly&&<div className='review-batch-actions'><button type='button' className='btn small' disabled={bulkBusy||saving!==null||isPending} onClick={()=>setSelected(visible.slice(0,50).map(r=>r.id))}>Select up to 50 visible rows</button>{visibleSelected.length>0&&<><label className={reviewStyles.bulkCategory}>Category to apply<select value={bulkCategory} disabled={bulkBusy||saving!==null||isPending} onChange={e=>setBulkCategory(e.target.value)}><option value="">Choose category</option>{categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label><ConfirmAction label={`Categorize ${visibleSelected.length} selected`} title="Apply this category to selected transactions?" description="Confirm that the category fits every selected visible transaction. This changes only category assignments, not amounts or financial review flags." confirmLabel="Apply category" busy={bulkBusy||isPending} disabled={saving!==null||isPending||!categories.some(category=>category.id===bulkCategory)} onConfirm={()=>applyRelatedCategory(bulkCategory,visibleSelected)}/><ConfirmAction label={`Mark ${visibleSelected.length} reviewed`} title='Confirm the selected transactions?' description='Check the displayed names and categories against their sources before confirming. Transactions with a missing required category will remain selected.' confirmLabel='Mark selected reviewed' busy={bulkBusy||isPending} disabled={saving!==null||isPending} onConfirm={reviewSelected}/></>}{selected.length>0&&<button type='button' className='btn small quiet' disabled={bulkBusy||isPending} onClick={()=>setSelected([])}>Clear selection</button>}</div>}
      {filtered&&<button type='button' onClick={clearFilters}>Clear filters</button>}
    </div>}

    {!readOnly&&canExpandToAllMatching&&<div className='tx-select-scope-banner' role='status'>
      {selectAllMatching
        ?<><span>All <strong>{effectiveTotalCount}</strong> matching transactions are selected.</span><button type='button' className='tx-select-scope-link' disabled={bulkBusy||isPending} onClick={()=>setSelectAllMatching(false)}>Select only this page</button></>
        :<><span><strong>{selectedOnPageCount}</strong> selected on this page</span><span aria-hidden='true'>·</span><button type='button' className='tx-select-scope-link' disabled={bulkBusy||isPending} onClick={()=>setSelectAllMatching(true)}>Select all {effectiveTotalCount} matching transactions</button></>}
    </div>}

    <div>
    {documentId&&activeSourceReview&&<div style={{marginBottom:16}}><SourceReview documentId={documentId} workspaceId={caWorkspaceId} selection={activeSourceReview} onClose={()=>setActiveSourceReview(null)} sourceSha256={sourceSha256}/></div>}
    {!noFinalizedRows&&<TableFrame label="Transactions" className='table-wrap ledger-table-wrap'>
      <table className='table identity-ledger transaction-ledger mobile-card-table'>
        <thead><tr>{!readOnly&&<th id={ledgerId+'-select'} scope='col' className='tx-col-select'><label className='record-selection' title='Select all visible rows'><input ref={selectAllRef} type='checkbox' aria-label='Select all visible transactions' checked={allPageSelected} disabled={bulkBusy||saving!==null||isPending||pageIds.length===0} onChange={e=>handleToggleSelectAllPage(e.target.checked)}/></label></th>}<th id={ledgerId+'-date'} scope="col" className='tx-col-date'>Date</th><th id={ledgerId+'-description'} scope="col">Transaction description</th><th id={ledgerId+'-narration'} scope="col">Original bank narration</th><th id={ledgerId+'-category'} scope="col">Category</th><th id={ledgerId+'-posting-type'} scope="col">Transaction type</th><th id={ledgerId+'-amount'} scope="col" className="numeric">Amount</th><th id={ledgerId+'-action'} scope="col" className='tx-col-action'>Action</th></tr></thead>
        <tbody>
          {paginatedRows.map(row=>{
            const meaning=meanings.get(row.id)!;
            const refDetails=extractNarrationReferenceDetails(row.merchant_raw||row.description,row.bank_reference);
            const upiHint=relatedUpi.get(row.id);
            const hasBalanceDivergence=deltas.has(row.id)&&deltas.get(row.id)!=='0';
            const dateParts=splitDateDisplay(row.transaction_date,formatDate(row.transaction_date));
            const dirty=hasUnsavedEdit(row);
            const isRowSelected=selected.includes(row.id)||selectAllMatching;
            return <tr key={row.id} id={`tx-row-${row.id}`} className={[hasBalanceDivergence?'tx-row-divergence':'',isRowSelected?'is-selected':''].filter(Boolean).join(' ')||undefined}>
            {!readOnly&&<td headers={ledgerId+'-select'} data-label='Select' className='tx-col-select'><label className='record-selection'><input type='checkbox' aria-label={'Select transaction '+row.transaction_date+' '+(row.merchant_name||row.merchant_raw||row.id)} checked={isRowSelected} disabled={bulkBusy||saving!==null||isPending} onClick={e=>{shiftKeyPressedRef.current=e.shiftKey;}} onChange={e=>handleRowSelectionChange(row.id,e.target.checked)}/></label></td>}
            <td headers={ledgerId+'-date'} data-label='Date' className='tx-col-date'>
              <div className='statement-date'>
                <time dateTime={row.transaction_date} className='tx-date-stack'>
                  <span className='tx-date-day'>{dateParts.dayMonth}</span>
                  {dateParts.year&&<span className='tx-date-year'>{dateParts.year}</span>}
                </time>
                {row.transaction_time&&<span className='tx-date-meta'>{row.transaction_time}</span>}
                {row.value_date&&row.value_date!==row.transaction_date&&<span className='tx-date-meta'>Value {formatDate(row.value_date)}</span>}
              </div>
            </td>
            <td headers={ledgerId+'-description'} data-label='Transaction description' className='ledger-description-cell'>
              <div className='merchant-cell'>
                <div className='transaction-meaning'>
                  <div className='tx-title-row'>
                    <strong className='tx-row-title'>{row.manual_description||row.transaction_label||meaning.title}</strong>
                    {!readOnly&&descriptionEditor?.id!==row.id&&<button type='button' className='tx-inline-edit-btn' aria-label='Edit description' title='Edit description' disabled={saving!==null||bulkBusy||isPending} onClick={()=>{setDescriptionEditor({id:row.id,value:row.manual_description||row.transaction_label||meaning.title});setDescriptionError('')}}><Pencil size={13} aria-hidden='true'/></button>}
                  </div>
                  {refDetails.badge&&<span className='caldera-ref-badge tx-ref-badge'>{refDetails.badge}</span>}
                </div>
                {!readOnly&&descriptionEditor?.id===row.id&&<div className='transaction-description-editor' onKeyDown={event=>{if(event.key==='Escape'&&saving===null){setDescriptionEditor(null);setDescriptionError('')}}}>
                  <label htmlFor={ledgerId+'-edit-'+row.id}>Transaction description</label>
                  <textarea id={ledgerId+'-edit-'+row.id} rows={2} maxLength={2000} value={descriptionEditor.value} disabled={saving!==null||bulkBusy||isPending} onChange={event=>{setDescriptionEditor({id:row.id,value:event.target.value});setDescriptionError('')}}/>
                  {descriptionError&&<p role='alert' className='error'>{descriptionError}</p>}
                  <div className='row-actions'>
                    <button type='button' className='btn small primary' disabled={saving!==null||bulkBusy||isPending} onClick={async()=>{const description=descriptionEditor.value.trim();if(!description){setDescriptionError('Enter a transaction description.');return}if(await update(row.id,{manual_description:description})){setDescriptionEditor(null);setDescriptionError('')}else setDescriptionError('Description could not be saved. Try again.')}}>{saving===row.id?'Saving…':'Save description'}</button>
                    <button type='button' className='btn small' disabled={saving!==null||bulkBusy||isPending} onClick={()=>{setDescriptionEditor(null);setDescriptionError('')}}>Cancel</button>
                    {row.manual_description&&<button type='button' className='btn small quiet' disabled={saving!==null||bulkBusy||isPending} onClick={async()=>{if(await update(row.id,{manual_description:null})){setDescriptionEditor(null);setDescriptionError('')}else setDescriptionError('Description could not be reset. Try again.')}}>Reset to automatic</button>}
                  </div>
                </div>}
                {row.merchant_name_incomplete&&<span className='name-quality needs-review'>Check payee name</span>}
                <details className='bank-narration transaction-review-details'>
                  <summary>{caWorkspaceId?'Review evidence':'Payee and review details'}</summary>
                  <label className='transaction-payee-editor'>
                    <span className='evidence-label'>{identityRole(row.identity_type)}</span>
                    <textarea
                      rows={2}
                      aria-label='Cleaned counterparty or statement evidence'
                      className='cell-input merchant-clean-name'
                      disabled={readOnly||saving!==null||bulkBusy||isPending}
                      value={draftNames[row.id]??row.merchant_name??row.merchant_raw??''}
                      onChange={event=>setDraftNames(current=>({...current,[row.id]:event.target.value}))}
                      onBlur={event=>{
                        if(readOnly)return;
                        const name=event.target.value.trim();
                        if(!name){setError('Counterparty name cannot be empty.');return}
                        if(name!==(row.merchant_name??row.merchant_raw??''))void update(row.id,{merchant_name:name});
                      }}
                    />
                  </label>

                  <div className='audit-state'><strong>{extractionConfidenceLabel(row.confidence)}</strong><span>{merchantQualityLabel(row.merchant_name_source,row.merchant_name_incomplete)}</span><span>{!row.category_id?'No category assigned':row.category_review_required?'Category needs review':'Category saved'}</span>{row.review_fields?.length?<span>{row.review_fields.length} extraction field{row.review_fields.length===1?'':'s'} to verify</span>:null}</div>
                  <div className='transaction-audit-meta'>
                    {deltas.has(row.id)&&deltas.get(row.id)!=='0'&&<p className='status warn' role='note'>Balance delta: {resolveCurrency(row.currency)} {deltas.get(row.id)}. Compare consecutive printed rows; no correction was applied.</p>}
                    {inferredColumnNames(row.extraction_evidence).length>0&&<p><b>Inferred columns</b>{inferredColumnNames(row.extraction_evidence).join(', ')}</p>}
                    {row.review_fields?.map(field=><p key={field}>{reviewFieldLabel(field)}</p>)}
                    {financialFaultLabel(row.extraction_evidence)&&<p className='status warn'>{financialFaultLabel(row.extraction_evidence)}. No financial value was changed.</p>}
                    {meaning.reference&&<p><b>Bank reference</b>{meaning.reference}</p>}
                    {meaning.maskedIdentifier&&<p><b>Masked identifier</b>{meaning.maskedIdentifier}</p>}
                    {row.running_balance!=null&&<p><b>Running balance</b>{formatCurrencyDecimal(row.running_balance,resolveCurrency(row.currency))}</p>}
                    <p><b>Statement position</b>{row.statement_sequence?'Row '+row.statement_sequence:'Source row '+(row.source_row??'—')}{row.source_page?(row.extraction_evidence?.source_unit==='grid_chunk'?' · Spreadsheet chunk ':' · Page ')+row.source_page:''}</p>
                  </div>
                </details>
              </div>
            </td>
            <td headers={ledgerId+'-narration'} data-label='Original bank narration' className='ledger-narration-cell'>
              <p className='original-bank-narration desktop-bank-narration'>{row.merchant_raw||'—'}</p>
              {row.merchant_raw?<details className='ledger-narration-disclosure'><summary title='Original bank narration. Tap or focus to expand'><span className='narration-toggle-label'>Original bank narration</span>{' '}<span className='original-bank-narration'>{row.merchant_raw}</span></summary></details>:<p className='original-bank-narration phone-missing-narration'>—</p>}
            </td>
            <td headers={ledgerId+'-category'} data-label='Category'>
              <div className='category-cell'>
                <select aria-label='Transaction category' className='cell-input category-select' disabled={readOnly||saving!==null||bulkBusy||isPending||!categoriesLoaded} value={row.category_id||''} onChange={event=>void update(row.id,{category_id:event.target.value||null})}>
                  <option value=''>Uncategorized</option>
                  {row.category_id&&!categories.some(category=>category.id===row.category_id)&&<option value={row.category_id}>{categoryError?'Category unavailable':!categoriesLoaded?'Loading category…':'Saved category'}</option>}
                  {categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
                {!row.category_id&&meaning.inferredCategory&&(()=>{
                  const match=categories.find(c=>c.name.toLowerCase()===meaning.inferredCategory!.toLowerCase());
                  return !readOnly&&match
                    ?<button type='button' className='btn small quiet' disabled={saving!==null||bulkBusy||isPending} onClick={()=>void update(row.id,{category_id:match.id})}>Suggested: {meaning.inferredCategory} · Apply</button>
                    :<span className='muted' style={{fontSize:12}}>Suggested: {meaning.inferredCategory}</span>;
                })()}
                {upiHint?.recurring&&row.category_review_required&&<small className='muted' role='note'>Possible recurring monthly UPI payment. Confirm the purpose.</small>}
                {!readOnly&&row.category_id&&row.category_review_required&&<button type='button' className='btn small category-confirm' aria-label='Confirm assigned category' title='Confirm this assigned category' disabled={saving!==null||bulkBusy||isPending} onClick={()=>void update(row.id,{category_id:row.category_id,review_required:false})}>✓ Confirm</button>}
                {!readOnly&&row.category_id&&!row.category_review_required&&['user','manual'].includes(row.category_source||'')&&upiHint&&upiHint.otherIds.length>0&&<ConfirmAction label={`Apply category to ${upiHint.otherIds.length} matching visible rows`} title='Apply this category to matching UPI payments?' description='These visible transactions have the same complete payee address, direction, currency and memo purpose (when present). A payee can have several purposes; confirm the category fits every matching row. No future rule will be created.' confirmLabel='Apply category' disabled={saving!==null||isPending} busy={bulkBusy||isPending} onConfirm={()=>applyRelatedCategory(row.category_id!,upiHint.otherIds)}/>}
                {!readOnly&&row.category_id&&!row.category_review_required&&merchantTransactionIds(row).length>0&&<ConfirmAction label={`Apply to all ${merchantTransactionIds(row).length} from ${row.merchant_name||row.semantic_counterparty||'this merchant'}`} title='Apply this category to all matching merchant transactions?' description='This updates matching transactions in the loaded statement with the same merchant, direction and currency. Confirm that the purpose is the same for every match. No future rule will be created.' confirmLabel='Apply to all matching transactions' disabled={saving!==null||isPending} busy={bulkBusy||isPending} onConfirm={()=>applyRelatedCategory(row.category_id!,merchantTransactionIds(row))}/>}
                {row.category_id&&row.category_review_required&&<span className='needs-review'>Suggested · Confirm category</span>}
                {row.category_review_required&&row.category_rationale&&<details className='category-rationale-popover'><summary aria-label='Why this category needs review' title='Why this category needs review'>?</summary><span role='note'>{row.category_rationale}</span></details>}
              </div>
            </td>
            <td headers={ledgerId+'-posting-type'} data-label='Transaction type' className='transaction-type-cell'>
              <div className='transaction-posting-type'>
                <strong>{row.direction==='debit'?'Debit posted':row.direction==='credit'?'Credit posted':'Direction needs review'}</strong>
                {(row.transaction_type||row.payment_rail)&&<span>{[row.transaction_type?typeLabel(row.transaction_type):null,row.payment_rail?railLabel(row.payment_rail):null].filter(Boolean).join(' · ')}</span>}
              </div>
            </td>
            <td headers={ledgerId+'-amount'} data-label='Amount' role='cell' className='numeric'>
              <div className={'ledger-amount '+row.direction}>
                <strong className='ledger-amount-figure'>{row.direction==='debit'?'−':'+'}{resolveCurrency(row.currency)!=='XXX'?resolveCurrency(row.currency)+' ':''}{formatTransactionDecimal(row.amount,resolveCurrency(row.currency))}</strong>
                <span className='ledger-amount-badge'>{row.direction==='credit'?'Credit · Money in':'Debit · Money out'}{resolveCurrency(row.currency)==='XXX'?' · Currency unconfirmed':''}</span>
                {!readOnly&&<TransactionAccounting id={row.id} amount={String(row.amount)} currency={resolveCurrency(row.currency)} workspaceId={caWorkspaceId}/>}
              </div>
            </td>
            <td headers={ledgerId+'-action'} data-label='Action' className='tx-col-action'>{readOnly?<div className='review-action'>{hasBalanceDivergence&&documentId&&<button type='button' className='btn small' style={{borderRadius:8}} onClick={()=>openSourceCrop(row)}>Inspect Source Crop</button>}<span className='muted'>View only</span></div>:<div className='review-action'>{hasBalanceDivergence&&documentId&&<button type='button' className='btn small' style={{borderRadius:8}} onClick={()=>openSourceCrop(row)}>Inspect Source Crop</button>}{needsReview(row)||dirty?<button type='button' className={`tx-review-check-btn${dirty?' is-dirty':''}`} aria-label={dirty?'Save changes and mark reviewed':'Mark reviewed'} title={dirty?'Save changes and mark reviewed':'Mark reviewed'} disabled={saving!==null||bulkBusy||isPending} onMouseDown={event=>event.preventDefault()} onClick={()=>void saveAndMarkReviewed(row)}><Check size={16} strokeWidth={2.2} aria-hidden='true'/></button>:<button type='button' className='tx-review-flag-btn' aria-label='Flag for review' title='Reviewed. Click to flag for review' disabled={saving!==null||bulkBusy||isPending} onClick={()=>void update(row.id,{review_required:true})}><Check size={15} strokeWidth={2.2} aria-hidden='true'/></button>}{lastSaved===row.id&&!saving&&!isPending&&<span className='transaction-save-state' role='status'>Saved</span>}</div>}</td>
          </tr>})}
        </tbody>
      </table>
    </TableFrame>}

    {!noFinalizedRows&&visible.length>0&&<div className='transaction-mobile-list' aria-label='Transactions'>
      {paginatedRows.map(row=>{
        const meaning=meanings.get(row.id)!;
        const refDetails=extractNarrationReferenceDetails(row.merchant_raw||row.description,row.bank_reference);
        const upiHint=relatedUpi.get(row.id);
        const isExpanded=expandedMobileIds.includes(row.id);
        const isSelected=selected.includes(row.id);
        const categoryName=categories.find(category=>category.id===row.category_id)?.name||(row.category_id?'Saved category':'Uncategorized');
        const descriptionText=row.manual_description||row.transaction_label||meaning.title;
        const rowCurrency=resolveCurrency(row.currency);
        const amountText=`${row.direction==='debit'?'−':'+'}${rowCurrency!=='XXX'?rowCurrency+' ':''}${formatTransactionDecimal(row.amount,rowCurrency)}`;
        const merchantMatchIds=merchantTransactionIds(row);
        const hasBalanceDivergence=deltas.has(row.id)&&deltas.get(row.id)!=='0';
        const dirty=hasUnsavedEdit(row);
        return <article key={row.id} className={`tx-mobile-card ${isSelected?'is-selected':''} ${isExpanded?'is-expanded':''}`} style={hasBalanceDivergence?{border:'1px solid rgba(252,80,0,0.35)',background:'rgba(252,80,0,0.04)'}:undefined}>
          {hasBalanceDivergence&&documentId&&<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,marginBottom:8}}><span className='status warn' style={{margin:0,padding:'4px 8px',fontSize:12}}>Running balance diverges</span><button type='button' className='btn small' style={{borderRadius:8,minHeight:44}} onClick={()=>openSourceCrop(row)}>Inspect Source Crop</button></div>}
          <div className='tx-mobile-row'>
            {!readOnly&&<label className='tx-mobile-check'>
              <input
                type='checkbox'
                aria-label={'Select transaction '+row.transaction_date+' '+(row.merchant_name||row.merchant_raw||row.id)}
                checked={isSelected}
                disabled={bulkBusy||saving!==null||isPending}
                onClick={e=>{shiftKeyPressedRef.current=e.shiftKey;}}
                onChange={e=>handleRowSelectionChange(row.id,e.target.checked)}
              />
            </label>}
            <div className='tx-mobile-center'>
              <div className='tx-mobile-title'>{descriptionText}</div>
              {refDetails.badge&&<div style={{marginTop:2}}><span className='caldera-ref-badge' style={{display:'inline-block',padding:'2px 6px',borderRadius:6,fontSize:11,fontVariantNumeric:'tabular-nums',background:'rgba(40,35,31,0.06)',color:'var(--color-ink-muted, #61594f)'}}>{refDetails.badge}</span></div>}
              <div className='tx-mobile-meta'>
                <time dateTime={row.transaction_date}>{formatDate(row.transaction_date)}</time>
                <span className={`tx-mobile-category-pill ${row.category_review_required?'is-review':''}`}>{categoryName}</span>
                {needsReview(row)&&<span className='tx-mobile-review-dot' title='Needs review' aria-label='Needs review'>Review</span>}
                <button
                  type='button'
                  className='tx-mobile-edit-toggle'
                  aria-expanded={isExpanded}
                  aria-controls={`${ledgerId}-mobile-details-${row.id}`}
                  onClick={()=>toggleMobileExpanded(row.id)}
                >
                  <span>{isExpanded?'Done':'Edit'}</span>
                  {isExpanded?<ChevronUp size={13} aria-hidden='true'/>:<ChevronDown size={13} aria-hidden='true'/>}
                </button>
              </div>
            </div>
            <div className='tx-mobile-right'>
              <div className={`tx-mobile-amount ${row.direction}`}>{amountText}</div>
              <span className={`tx-mobile-dir-pill ${row.direction}`}>{row.direction==='credit'?'Credit':row.direction==='debit'?'Debit':'Review'}</span>
            </div>
          </div>

          {isExpanded&&<div id={`${ledgerId}-mobile-details-${row.id}`} className='tx-mobile-details'>
            {!readOnly&&<div className='tx-mobile-detail-block'>
              {descriptionEditor?.id===row.id?<div className='transaction-description-editor' onKeyDown={event=>{if(event.key==='Escape'&&saving===null){setDescriptionEditor(null);setDescriptionError('')}}}>
                <label htmlFor={ledgerId+'-mobile-edit-'+row.id}>Transaction description</label>
                <textarea id={ledgerId+'-mobile-edit-'+row.id} rows={2} maxLength={2000} value={descriptionEditor.value} disabled={saving!==null||bulkBusy||isPending} onChange={event=>{setDescriptionEditor({id:row.id,value:event.target.value});setDescriptionError('')}}/>
                {descriptionError&&<p role='alert' className='error'>{descriptionError}</p>}
                <div className='row-actions'>
                  <button type='button' className='btn small primary' disabled={saving!==null||bulkBusy||isPending} onClick={async()=>{const description=descriptionEditor.value.trim();if(!description){setDescriptionError('Enter a transaction description.');return}if(await update(row.id,{manual_description:description})){setDescriptionEditor(null);setDescriptionError('')}else setDescriptionError('Description could not be saved. Try again.')}}>{saving===row.id?'Saving…':'Save description'}</button>
                  <button type='button' className='btn small' disabled={saving!==null||bulkBusy||isPending} onClick={()=>{setDescriptionEditor(null);setDescriptionError('')}}>Cancel</button>
                  {row.manual_description&&<button type='button' className='btn small quiet' disabled={saving!==null||bulkBusy||isPending} onClick={async()=>{if(await update(row.id,{manual_description:null})){setDescriptionEditor(null);setDescriptionError('')}else setDescriptionError('Description could not be reset. Try again.')}}>Reset to automatic</button>}
                </div>
              </div>:<button type='button' className='btn small quiet' disabled={saving!==null||bulkBusy||isPending} onClick={()=>{setDescriptionEditor({id:row.id,value:meaning.title});setDescriptionError('')}}>Edit description</button>}
              {row.merchant_name_incomplete&&<span className='name-quality needs-review'>Check payee name</span>}
            </div>}

            <div className='tx-mobile-detail-block'>
              <span className='tx-mobile-detail-label'>Original bank narration</span>
              <p className='tx-mobile-raw-narration'>{row.merchant_raw||'—'}</p>
            </div>

            <div className='tx-mobile-detail-block'>
              <span className='tx-mobile-detail-label'>Category</span>
              <div className='category-cell'>
                <select aria-label='Transaction category' className='cell-input category-select' disabled={readOnly||saving!==null||bulkBusy||isPending||!categoriesLoaded} value={row.category_id||''} onChange={event=>void update(row.id,{category_id:event.target.value||null})}>
                  <option value=''>Uncategorized</option>
                  {row.category_id&&!categories.some(category=>category.id===row.category_id)&&<option value={row.category_id}>{categoryError?'Category unavailable':!categoriesLoaded?'Loading category…':'Saved category'}</option>}
                  {categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
                {!row.category_id&&meaning.inferredCategory&&(()=>{
                  const match=categories.find(c=>c.name.toLowerCase()===meaning.inferredCategory!.toLowerCase());
                  return !readOnly&&match
                    ?<button type='button' className='btn small quiet' disabled={saving!==null||bulkBusy||isPending} onClick={()=>void update(row.id,{category_id:match.id})}>Suggested: {meaning.inferredCategory} · Apply</button>
                    :<span className='muted' style={{fontSize:12}}>Suggested: {meaning.inferredCategory}</span>;
                })()}
                {upiHint?.recurring&&row.category_review_required&&<small className='muted' role='note'>Possible recurring monthly UPI payment. Confirm the purpose.</small>}
                {!readOnly&&row.category_id&&row.category_review_required&&<button type='button' className='btn small category-confirm' aria-label='Confirm assigned category' title='Confirm this assigned category' disabled={saving!==null||bulkBusy||isPending} onClick={()=>void update(row.id,{category_id:row.category_id,review_required:false})}>✓ Confirm</button>}
                {!readOnly&&row.category_id&&!row.category_review_required&&['user','manual'].includes(row.category_source||'')&&upiHint&&upiHint.otherIds.length>0&&<ConfirmAction label={`Apply category to ${upiHint.otherIds.length} matching visible rows`} title='Apply this category to matching UPI payments?' description='These visible transactions have the same complete payee address, direction, currency and memo purpose (when present). A payee can have several purposes; confirm the category fits every matching row. No future rule will be created.' confirmLabel='Apply category' disabled={saving!==null||isPending} busy={bulkBusy||isPending} onConfirm={()=>applyRelatedCategory(row.category_id!,upiHint.otherIds)}/>}
                {!readOnly&&row.category_id&&!row.category_review_required&&merchantMatchIds.length>0&&<ConfirmAction label={`Apply to all ${merchantMatchIds.length} from ${row.merchant_name||row.semantic_counterparty||'this merchant'}`} title='Apply this category to all matching merchant transactions?' description='This updates matching transactions in the loaded statement with the same merchant, direction and currency. Confirm that the purpose is the same for every match. No future rule will be created.' confirmLabel='Apply to all matching transactions' disabled={saving!==null||isPending} busy={bulkBusy||isPending} onConfirm={()=>applyRelatedCategory(row.category_id!,merchantMatchIds)}/>}
                {row.category_id&&row.category_review_required&&<span className='needs-review'>Suggested · Confirm category</span>}
                {row.category_review_required&&row.category_rationale&&<details className='category-rationale-popover'><summary aria-label='Why this category needs review' title='Why this category needs review'>?</summary><span role='note'>{row.category_rationale}</span></details>}
              </div>
            </div>

            <div className='tx-mobile-detail-block'>
              <span className='tx-mobile-detail-label'>Transaction type</span>
              <div className='transaction-posting-type'>
                <strong>{row.direction==='debit'?'Debit posted':row.direction==='credit'?'Credit posted':'Direction needs review'}</strong>
                {(row.transaction_type||row.payment_rail)&&<span>{[row.transaction_type?typeLabel(row.transaction_type):null,row.payment_rail?railLabel(row.payment_rail):null].filter(Boolean).join(' · ')}</span>}
              </div>
            </div>

            <details className='bank-narration transaction-review-details'>
              <summary>{caWorkspaceId?'Review evidence':'Payee and review details'}</summary>
              <label className='transaction-payee-editor'>
                <span className='evidence-label'>{identityRole(row.identity_type)}</span>
                <textarea
                  rows={2}
                  aria-label='Cleaned counterparty or statement evidence'
                  className='cell-input merchant-clean-name'
                  disabled={readOnly||saving!==null||bulkBusy||isPending}
                  value={draftNames[row.id]??row.merchant_name??row.merchant_raw??''}
                  onChange={event=>setDraftNames(current=>({...current,[row.id]:event.target.value}))}
                  onBlur={event=>{
                    if(readOnly)return;
                    const name=event.target.value.trim();
                    if(!name){setError('Counterparty name cannot be empty.');return}
                    if(name!==(row.merchant_name??row.merchant_raw??''))void update(row.id,{merchant_name:name});
                  }}
                />
              </label>
              <div className='audit-state'><strong>{extractionConfidenceLabel(row.confidence)}</strong><span>{merchantQualityLabel(row.merchant_name_source,row.merchant_name_incomplete)}</span><span>{!row.category_id?'No category assigned':row.category_review_required?'Category needs review':'Category saved'}</span>{row.review_fields?.length?<span>{row.review_fields.length} extraction field{row.review_fields.length===1?'':'s'} to verify</span>:null}</div>
              <div className='transaction-audit-meta'>
                {deltas.has(row.id)&&deltas.get(row.id)!=='0'&&<p className='status warn' role='note'>Balance delta: {rowCurrency} {deltas.get(row.id)}. Compare consecutive printed rows; no correction was applied.</p>}
                {inferredColumnNames(row.extraction_evidence).length>0&&<p><b>Inferred columns</b>{inferredColumnNames(row.extraction_evidence).join(', ')}</p>}
                {row.review_fields?.map(field=><p key={field}>{reviewFieldLabel(field)}</p>)}
                {financialFaultLabel(row.extraction_evidence)&&<p className='status warn'>{financialFaultLabel(row.extraction_evidence)}. No financial value was changed.</p>}
                {meaning.reference&&<p><b>Bank reference</b>{meaning.reference}</p>}
                {meaning.maskedIdentifier&&<p><b>Masked identifier</b>{meaning.maskedIdentifier}</p>}
                {row.running_balance!=null&&<p><b>Running balance</b>{formatCurrencyDecimal(row.running_balance,rowCurrency)}</p>}
                <p><b>Statement position</b>{row.statement_sequence?'Row '+row.statement_sequence:'Source row '+(row.source_row??'—')}{row.source_page?(row.extraction_evidence?.source_unit==='grid_chunk'?' · Spreadsheet chunk ':' · Page ')+row.source_page:''}</p>
              </div>
            </details>

            {!readOnly&&<TransactionAccounting id={row.id} amount={String(row.amount)} currency={rowCurrency} workspaceId={caWorkspaceId}/>}

            {!readOnly&&<div className='tx-mobile-detail-actions'>
              {needsReview(row)||dirty?<button type='button' className={`tx-review-check-btn${dirty?' is-dirty':''}`} aria-label={dirty?'Save changes and mark reviewed':'Mark reviewed'} title={dirty?'Save changes and mark reviewed':'Mark reviewed'} disabled={saving!==null||bulkBusy||isPending} onMouseDown={event=>event.preventDefault()} onClick={()=>void saveAndMarkReviewed(row)}><Check size={16} strokeWidth={2.2} aria-hidden='true'/></button>:<button type='button' className='tx-review-flag-btn' aria-label='Flag for review' title='Reviewed. Click to flag for review' disabled={saving!==null||bulkBusy||isPending} onClick={()=>void update(row.id,{review_required:true})}><Check size={15} strokeWidth={2.2} aria-hidden='true'/></button>}
              {lastSaved===row.id&&!saving&&!isPending&&<span className='transaction-save-state' role='status'>Saved</span>}
            </div>}
          </div>}
        </article>;
      })}
    </div>}

    {!noFinalizedRows&&visible.length>ROWS_PER_PAGE&&<nav aria-label='Transactions pagination' style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:12,marginTop:14,padding:'8px 0'}}>
      <span className='muted' style={{fontSize:13}}>Page {currentPage} of {totalPages} · Showing {(currentPage-1)*ROWS_PER_PAGE+1}–{Math.min(currentPage*ROWS_PER_PAGE,visible.length)} of {visible.length}</span>
      <div style={{display:'flex',alignItems:'center',gap:8}}>
        <button type='button' className='btn small' style={{minHeight:44}} disabled={currentPage<=1} onClick={()=>setPage(p=>Math.max(1,p-1))}>Previous</button>
        <button type='button' className='btn small' style={{minHeight:44}} disabled={currentPage>=totalPages} onClick={()=>setPage(p=>Math.min(totalPages,p+1))}>Next</button>
      </div>
    </nav>}

    </div>
    {!visible.length&&<div className='empty-state ledger-empty'><h3>{hideFilters?'No matching transactions':noFinalizedRows?'No finalized transactions yet':'No matching transactions'}</h3><p className='muted'>{hideFilters?'Adjust the full-ledger filters above to broaden the result set.':noFinalizedRows?'No transactions have been finalized for this statement. Check its processing status above for the next step.':'Adjust the statement filters or clear them to return to the current page.'}</p></div>}

    <AnimatePresence>
      {!readOnly&&effectiveSelectedCount>0&&(
        <motion.div
          key='tx-floating-bulk-bar'
          className='tx-bulk-bar'
          role='region'
          aria-label='Bulk transaction actions'
          initial={{opacity:0,y:24,scale:0.98}}
          animate={{opacity:1,y:0,scale:1}}
          exit={{opacity:0,y:18,scale:0.98}}
          transition={SPRING_MICRO}
        >
          <span className='tx-bulk-bar-count'>
            {selectAllMatching
              ?`All ${effectiveTotalCount} matching selected`
              :`${selected.length} selected`}
          </span>
          <div className='tx-bulk-bar-actions'>
            <label className='tx-bulk-bar-cat'>
              <span className='sr-only'>Quick category</span>
              <select
                aria-label='Apply category to selected transactions'
                value={bulkCategory}
                disabled={bulkBusy||saving!==null||isPending||!categoriesLoaded}
                onChange={e=>setBulkCategory(e.target.value)}
              >
                <option value=''>Category…</option>
                {categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            {bulkCategory&&<button
              type='button'
              className='btn small tx-bulk-bar-btn'
              disabled={bulkBusy||saving!==null||isPending}
              onClick={()=>void applyBulkCategory()}
            >
              {bulkBusy?'Applying…':'Apply'}
            </button>}
            <button
              type='button'
              className='btn small primary tx-bulk-bar-confirm'
              disabled={bulkBusy||saving!==null||isPending}
              onClick={()=>void reviewSelected()}
            >
              <Check size={15} strokeWidth={2.2} aria-hidden='true'/>
              <span>{bulkBusy?'Confirming…':'Confirm selected'}</span>
            </button>
            <button
              type='button'
              className='tx-bulk-bar-clear'
              aria-label='Clear selection'
              disabled={bulkBusy||isPending}
              onClick={()=>{setSelected([]);setSelectAllMatching(false);setBulkCategory('');}}
            >
              <X size={15} aria-hidden='true'/>
              <span>Clear</span>
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  </div>;
}
