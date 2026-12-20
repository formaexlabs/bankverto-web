"use client";
import TableFrame from "@/app/components/TableFrame";
import {financialFaultLabel,reviewFieldLabel} from '@/lib/extraction-evidence';
import {balanceDeltas} from '@/lib/balance-deltas';
import PageHeader from '@/app/components/PageHeader';
import styles from '@/app/components/WorkspaceDesk.module.css';
import reviewStyles from '../../transactions/StatementReview.module.css';
import {workspaceCookieValue} from '@/lib/ca-workspace-request';
import {formatCurrencyDecimal,formatTransactionDecimal} from '@/lib/decimal-format';
import SourceReview,{type SourceSelection} from '../../../components/SourceReview';
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "../CAWorkspaceLink";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";
import {transactionDisplayName,transactionMeaning} from '@/lib/transaction-meaning';
import {directionLabel,identityRole,merchantQualityLabel,railLabel,typeLabel} from "@/lib/transaction-identity";

type Item={tallyOverride?:{ledger_account:string;voucher_type_override:string|null}|null;id:string;transaction_date:string;value_date:string|null;transaction_time:string|null;bank_reference:string|null;running_balance:string|null;statement_sequence:number|null;source_page:number|null;source_row:number|null;source_serial:string|null;source_bbox:Record<string,unknown>|null;extraction_evidence:Record<string,unknown>|null;financial_confidence:number|null;narration_confidence:number|null;review_fields:string[]|null;merchant_name:string|null;merchant_name_source:string|null;merchant_name_confidence:number|null;merchant_name_incomplete:boolean;merchant_raw:string|null;description:string|null;manual_description?:string|null;transaction_label:string|null;semantic_model?:string|null;semantic_counterparty?:string|null;category_source:string|null;transaction_type:string|null;payment_rail:string|null;identity_type:string|null;direction:string;amount:string;currency:string;ai_confidence:number|null;duplicate_candidate:boolean;document_id:string;documents?:{original_filename:string}|null};

function confidence(value:number|null){if(value==null||!Number.isFinite(Number(value)))return '—';return Math.round(Math.max(0,Math.min(1,Number(value)))*100)+'%'}

export default function CAReview(){
 const [items,setItems]=useState<Item[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[total,setTotal]=useState(0),[nextCursor,setNextCursor]=useState<string|null>(null),[loadingMore,setLoadingMore]=useState(false);
 const [workspaceId,setWorkspaceId]=useState<string|undefined>(undefined);
 const [ledgerChoices,setLedgerChoices]=useState<string[]>([]),[clientScope,setClientScope]=useState(''),[ledgerBusy,setLedgerBusy]=useState(''),[ledgerMessage,setLedgerMessage]=useState('');
 const [queueReady,setQueueReady]=useState(false);
 const [filter,setFilter]=useState<"all"|"duplicates"|"financial">("all");
 const request=useRef<AbortController|null>(null);
 const [sourceRowId,setSourceRowId]=useState<string|null>(null);
 const [sourceHidden,setSourceHidden]=useState(false);
 const loadData=useCallback(()=>{
 request.current?.abort();const controller=new AbortController();request.current=controller;
 const selected=new URLSearchParams(window.location.search).get("workspaceId")||workspaceCookieValue(document.cookie);
 return fetch("/api/ca/review"+window.location.search,{cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])}).then(async response=>{
 const data=await response.json().catch(()=>({}));
 if(controller.signal.aborted)return;
 if(!response.ok)throw Error(data?.error||"Could not load review queue.");
 if(typeof data?.workspace?.workspace_id!=="string"||!data.workspace.workspace_id||selected&&selected!==data.workspace.workspace_id||!Array.isArray(data.items)||typeof data.total!=="number"||!(data.nextCursor===null||typeof data.nextCursor==="string")||!data.items.every((row:Item)=>row&&typeof row.id==="string"&&typeof row.document_id==="string")||!Array.isArray(data.transactions)||!data.transactions.every((row:Item)=>row&&typeof row.id==="string"&&typeof row.document_id==="string"))throw Error("The selected practice’s review queue could not be verified.");
 setItems(data.items);setTotal(data.total);setNextCursor(data.nextCursor);setWorkspaceId(data.workspace.workspace_id);setQueueReady(true);
 const client=new URLSearchParams(window.location.search).get('clientId')||'';setClientScope(client);setLedgerChoices([]);
 if(client){const profile=await fetch('/api/ca/tally-profile?'+new URLSearchParams({workspaceId:data.workspace.workspace_id,clientId:client}),{signal:controller.signal,cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);
 if(!controller.signal.aborted&&profile?.profile?.ledgers)setLedgerChoices(profile.profile.ledgers.filter((l:{name:string})=>l.name!==profile.profile.bank_ledger).map((l:{name:string})=>l.name));}
 }).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Could not connect. Please retry.")}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});},[]);
 const load=(...args:Parameters<typeof loadData>)=>{setLoading(true);setError("");setQueueReady(false);setSourceRowId(null);setSourceHidden(false);setItems([]);setTotal(0);setNextCursor(null);setWorkspaceId(undefined);setFilter("all");return loadData(...args)};
 async function loadMore(){
  if(!nextCursor||loadingMore||!workspaceId)return;
  setLoadingMore(true);setError("");
  try{
   const params=new URLSearchParams(window.location.search);params.set("cursor",nextCursor);
   const response=await fetch("/api/ca/review?"+params.toString(),{cache:"no-store",signal:AbortSignal.timeout(15000)});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data?.error||"Could not load more records.");
   if(data?.workspace?.workspace_id!==workspaceId||!Array.isArray(data.items)||typeof data.total!=="number")throw Error("The next page of the review queue could not be verified.");
   setItems(rows=>{const seen=new Set(rows.map(row=>row.id));return [...rows,...(data.items as Item[]).filter(row=>!seen.has(row.id))]});
   setTotal(data.total);setNextCursor(data.nextCursor);
  }catch(e){setError(e instanceof Error?e.message:"Could not load more records.")}finally{setLoadingMore(false)}
 }
 useEffect(()=>{void loadData();return()=>request.current?.abort()},[loadData]);

 async function mapLedger(x:Item,ledger:string){
  if(!workspaceId||!clientScope||ledgerBusy)return;
  setLedgerBusy(x.id);setLedgerMessage('');setError('');
  try{
   const response=await fetch('/api/ca/review?'+new URLSearchParams({workspaceId,clientId:clientScope}),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transactionId:x.id,ledgerAccount:ledger||null,voucherType:null}),signal:AbortSignal.timeout(15000)});
   const b=await response.json();if(!response.ok)throw Error(b.error||'Could not save ledger.');
   setItems(rows=>rows.map(row=>row.id===x.id?{...row,tallyOverride:ledger?{ledger_account:ledger,voucher_type_override:null}:null}:row));setLedgerMessage('Client ledger saved. Confirm the source and approve the transaction in its statement.');
  }catch(e){setError(e instanceof Error?e.message:'Could not save ledger.')}finally{setLedgerBusy('')}
 }
 function inspect(x:Item){setSourceRowId(x.id);setSourceHidden(false);}

 const deltas=balanceDeltas(items);
 const financial=(x:Item)=>Boolean(financialFaultLabel(x.extraction_evidence))||(deltas.has(x.id)&&deltas.get(x.id)!=="0");
 const visible=items.filter(x=>filter==="all"||filter==="duplicates"&&x.duplicate_candidate||filter==="financial"&&financial(x));
 const sourceRow=visible.find(x=>x.id===sourceRowId)||visible[0];
 const sourceReview:{documentId:string;selection:SourceSelection}|null=sourceRow&&!sourceHidden?{documentId:sourceRow.document_id,selection:{
  transactionId:sourceRow.id,page:sourceRow.source_page,row:sourceRow.source_row,narration:sourceRow.merchant_raw||"",name:sourceRow.merchant_name||sourceRow.description||"Transaction",
  sourceSerial:sourceRow.source_serial,hasCrop:!!sourceRow.source_bbox,financialConfidence:sourceRow.financial_confidence,narrationConfidence:sourceRow.narration_confidence,reviewFields:sourceRow.review_fields,extractionEvidence:sourceRow.extraction_evidence,
 }}:null;
 return <main className={"page ca-page "+styles.desk}>
  <PageHeader iconKey="review" className={styles.header}><div><h1>Transactions to review</h1><p className="muted">Check flagged names, amounts and possible duplicates against your original statement.</p></div><div className="section-actions"><CAWorkspaceSwitcher/><Link className="btn" href="/ca/documents">Documents</Link><Link className="btn" href="/ca/books?tab=reconciliation">Reconciliation</Link></div></PageHeader>
  {ledgerMessage&&<p role="status">{ledgerMessage}</p>}
  {error&&<div role="alert" className="status warn">{error} <button type="button" className="btn small" onClick={()=>void load()}>Retry</button></div>}
  {queueReady&&!loading&&<section className={styles.queueToolbar} aria-label="Loaded review queue"><div><strong>Items {items.length?1:0}–{items.length} of {total}</strong><small>{items.length<total?"The rest of the queue loads on request; filters below apply to the loaded items.":"The whole review queue is loaded."}</small>{nextCursor&&<button type="button" className="btn small" disabled={loadingMore} onClick={()=>void loadMore()}>{loadingMore?"Loading…":`Load next ${Math.min(100,total-items.length)}`}</button>}</div><div className="record-filters" role="group" aria-label="Review filters">{(["all","duplicates","financial"] as const).map(key=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>{setFilter(key);setSourceRowId(null)}}>{key==="all"?"All loaded":key==="duplicates"?"Possible duplicates":"Financial evidence"}</button>)}</div><span role="status">{visible.length} shown</span></section>}
  {queueReady&&!loading&&visible.length>0&&<p className={reviewStyles.instructions}>Focus a review row and use ↑ / ↓ to move through the source evidence. Enter opens the evidence; Tab reaches the ledger and statement actions. {sourceHidden&&<button type="button" className="btn small" onClick={()=>setSourceHidden(false)}>Show source pane</button>}</p>}
  <div className={sourceReview?"source-review-layout "+reviewStyles.layout:""}>
  {sourceReview&&<SourceReview documentId={sourceReview.documentId} workspaceId={workspaceId} selection={sourceReview.selection} focusOnOpen={false} onClose={()=>setSourceHidden(true)}/>}

  <section className="card" aria-busy={loading}>
   {loading?<p role="status" className="muted">Loading review queue…</p>:!queueReady?<div className="empty-state" role="status"><h2>Review queue unavailable</h2><p>Retry loading before inspecting records. An unavailable queue is not a cleared queue.</p></div>:items.length===0?<div className="empty-state"><h2>Review queue is clear</h2><p className="muted">No transactions you can access need review.</p><Link className="btn" href="/ca/documents">Open client documents</Link></div>:visible.length===0?<div className="empty-state"><h2>No loaded records match this filter</h2><button type="button" className="btn" onClick={()=>setFilter("all")}>Show all loaded records</button></div>:<TableFrame label="Review queue" className="table-wrap"><table className="identity-ledger mobile-card-table ca-review-table"><thead><tr><th scope="col">Date</th><th scope="col">Counterparty / evidence</th><th scope="col">What happened</th><th scope="col" className="numeric">Amount</th><th scope="col">Document</th><th scope="col">Review reason</th><th scope="col">Action</th></tr></thead><tbody>{visible.map(x=>{const presented=transactionMeaning(x,'ca');return <tr key={x.id} tabIndex={sourceRow?.id===x.id?0:-1} data-current-source={sourceReview?.selection.transactionId===x.id||undefined} onFocus={()=>setSourceRowId(x.id)} onKeyDown={event=>{
   if(event.target!==event.currentTarget)return;
   if(event.key==='Enter'){event.preventDefault();inspect(x);return;}
   const index=visible.findIndex(row=>row.id===x.id);
   const next=event.key==='ArrowDown'?index+1:event.key==='ArrowUp'?index-1:event.key==='Home'?0:event.key==='End'?visible.length-1:-1;
   if(next<0||next>=visible.length)return;
   event.preventDefault();inspect(visible[next]);
   (event.currentTarget.parentElement?.children[next] as HTMLElement|undefined)?.focus();
  }}>
    <td data-label="Date"><div className="statement-date tabular-nums"><strong>{x.transaction_date}</strong>{x.transaction_time&&<span>{x.transaction_time}</span>}{x.value_date&&x.value_date!==x.transaction_date&&<span>Value {x.value_date}</span>}</div></td>
    <td data-label="Counterparty"><div className="merchant-cell"><span className="evidence-label">{identityRole(x.identity_type)}</span><strong>{x.merchant_name?transactionDisplayName(x.merchant_name):presented.counterparty||x.description||"—"}</strong><span className={"name-quality "+(x.merchant_name_incomplete?"needs-review":"")}>{merchantQualityLabel(x.merchant_name_source,x.merchant_name_incomplete)}</span>{x.merchant_raw&&<details className="bank-narration"><summary>View source evidence</summary><span>{x.merchant_raw}</span><div className="transaction-audit-meta">{x.bank_reference&&<p><b>Bank reference</b>{x.bank_reference}</p>}{x.running_balance!=null&&<p><b>Running balance</b><span className="tabular-nums">{formatCurrencyDecimal(x.running_balance,x.currency||"XXX")}</span></p>}<p><b>Statement position</b>{x.statement_sequence?"Row "+x.statement_sequence:"Source row "+(x.source_row??"—")}{x.source_page?(x.extraction_evidence?.source_unit==="grid_chunk"?" · Spreadsheet chunk ":" · Page ")+x.source_page:""}</p></div></details>}</div></td>
    <td data-label="Transaction"><div className="transaction-meaning"><strong>{presented.title}</strong><div className="transaction-meaning-meta">{presented.suggestedCounterparty&&<span className="workspace-pill grey">AI suggested: {presented.suggestedCounterparty}</span>}<span className="workspace-pill grey">{railLabel(x.payment_rail)}</span><span className="workspace-pill grey">{typeLabel(x.transaction_type)}</span>{presented.inferredCategory&&<span className="workspace-pill lemon">Suggested: {presented.inferredCategory}</span>}</div></div></td>
    <td data-label="Amount" className="numeric tabular-nums"><div className={"ledger-amount "+x.direction}><strong className="ledger-amount-figure">{x.direction==="debit"?"−":"+"}{x.currency||"XXX"} {formatTransactionDecimal(x.amount,x.currency)}</strong><span className="ledger-amount-badge">{directionLabel(x.direction)}</span></div></td>
    <td data-label="Document">{x.documents?.original_filename||"—"}</td>
    <td data-label="Review reason"><div className="review-evidence-flags">{x.duplicate_candidate&&<span className="workspace-pill lemon">Duplicate candidate</span>}{x.review_fields?.length?x.review_fields.map(field=><span key={field} className="workspace-pill grey">{reviewFieldLabel(field)}</span>):<span className="workspace-pill grey">General review</span>}{financialFaultLabel(x.extraction_evidence)&&<span className="status warn">{financialFaultLabel(x.extraction_evidence)} · source review required</span>}{deltas.has(x.id)&&deltas.get(x.id)!=='0'&&<span className='status warn tabular-nums'>Balance delta: {x.currency} {deltas.get(x.id)} · compare printed rows</span>}<small className="tabular-nums">Financial {confidence(x.financial_confidence)} · Narration {confidence(x.narration_confidence)}</small></div></td>
    <td data-label="Action"><div className="review-action-stack">{ledgerChoices.length>0&&<label>Client Tally ledger<select aria-label="Client Tally ledger" value={x.tallyOverride?.ledger_account||''} disabled={Boolean(ledgerBusy)} onChange={e=>void mapLedger(x,e.target.value)}><option value="">Use saved mapping</option>{ledgerChoices.map(name=><option value={name} key={name}>{name}</option>)}</select></label>}<button type="button" className="btn small primary" aria-pressed={sourceReview?.selection.transactionId===x.id} onClick={()=>inspect(x)}>Inspect evidence</button><Link className="btn small" href={"/ca/documents/"+x.document_id}>Open statement</Link></div></td>
   </tr>})}</tbody></table></TableFrame>}
  </section>
  </div>
 </main>;
}

