"use client";
import TableFrame from "@/app/components/TableFrame";
import {financialFaultLabel,reviewFieldLabel} from '@/lib/extraction-evidence';
import {balanceDeltas} from '@/lib/balance-deltas';
import PageHeader from '@/app/components/PageHeader';
import {formatCurrencyDecimal,formatTransactionDecimal} from '@/lib/decimal-format';
import SourceReview,{type SourceSelection} from '../../components/SourceReview';
import {useCallback,useEffect,useState} from "react";
import Link from "../CAWorkspaceLink";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";
import {directionLabel,identityRole,merchantQualityLabel,railLabel,typeLabel} from "@/lib/transaction-identity";

type Item={id:string;transaction_date:string;value_date:string|null;transaction_time:string|null;bank_reference:string|null;running_balance:string|null;statement_sequence:number|null;source_page:number|null;source_row:number|null;source_serial:string|null;source_bbox:Record<string,unknown>|null;extraction_evidence:Record<string,unknown>|null;financial_confidence:number|null;narration_confidence:number|null;review_fields:string[]|null;merchant_name:string|null;merchant_name_source:string|null;merchant_name_confidence:number|null;merchant_name_incomplete:boolean;merchant_raw:string|null;description:string|null;transaction_label:string|null;transaction_type:string|null;payment_rail:string|null;identity_type:string|null;direction:string;amount:string;currency:string;ai_confidence:number|null;duplicate_candidate:boolean;document_id:string;documents?:{original_filename:string}|null};

function confidence(value:number|null){if(value==null||!Number.isFinite(Number(value)))return '—';return Math.round(Math.max(0,Math.min(1,Number(value)))*100)+'%'}
function fieldLabel(value:string){return value.replace(/_/g,' ').replace(/\b\w/g,letter=>letter.toUpperCase())}

export default function CAReview(){
 const [items,setItems]=useState<Item[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [workspaceId,setWorkspaceId]=useState<string|undefined>(undefined);
 const [sourceReview,setSourceReview]=useState<{documentId:string;selection:SourceSelection}|null>(null);
 const loadData=useCallback(()=>{
return fetch("/api/ca/review"+window.location.search,{cache:"no-store"}).then(async (response)=>{
const data=await response.json().catch(()=>({}));
if(!response.ok)throw Error(data.error||"Could not load review queue.");
setItems(data.transactions||[]);
setWorkspaceId(data.workspace?.workspace_id);
}).catch(e=>{setError(e instanceof Error?e.message:"Could not connect. Please retry.")}).finally(()=>{setLoading(false)});},[]);
 const load=(...args:Parameters<typeof loadData>)=>{setLoading(true);setError("");return loadData(...args)};
 useEffect(()=>{void loadData()},[loadData]);

 function inspect(x:Item){
  setSourceReview({documentId:x.document_id,selection:{
   transactionId:x.id,page:x.source_page,row:x.source_row,narration:x.merchant_raw||"",name:x.merchant_name||x.description||"Transaction",
   sourceSerial:x.source_serial,hasCrop:!!x.source_bbox,financialConfidence:x.financial_confidence,narrationConfidence:x.narration_confidence,reviewFields:x.review_fields,extractionEvidence:x.extraction_evidence,
  }});
 }

 const deltas=balanceDeltas(items);
 return <main className="page ca-page">
  <PageHeader iconKey="review"><div><h1>Transactions to review</h1><p className="muted">Check flagged names, amounts and possible duplicates against your original statement.</p></div><div className="section-actions"><CAWorkspaceSwitcher/><Link className="btn" href="/ca/documents">Documents</Link><Link className="btn" href="/ca/reconciliation">Reconciliation</Link></div></PageHeader>
  {error&&<div role="alert" className="status warn">{error} <button type="button" className="btn small" onClick={()=>void load()}>Retry</button></div>}
  <div className={sourceReview?"source-review-layout":""}>
  <section className="card" aria-busy={loading}>
   {loading?<p role="status" className="muted">Loading review queue…</p>:items.length===0?<div className="empty-state"><h2>Review queue is clear</h2><p className="muted">No transactions you can access need review.</p><Link className="btn" href="/ca/documents">Open client documents</Link></div>:<TableFrame label="Review queue" className="table-wrap"><table className="identity-ledger mobile-card-table ca-review-table"><thead><tr><th scope="col">Date</th><th scope="col">Counterparty / evidence</th><th scope="col">What happened</th><th scope="col" className="numeric">Amount</th><th scope="col">Document</th><th scope="col">Review reason</th><th scope="col">Action</th></tr></thead><tbody>{items.map(x=><tr key={x.id}>
    <td data-label="Date"><div className="statement-date"><strong>{x.transaction_date}</strong>{x.transaction_time&&<span>{x.transaction_time}</span>}{x.value_date&&x.value_date!==x.transaction_date&&<span>Value {x.value_date}</span>}</div></td>
    <td data-label="Counterparty"><div className="merchant-cell"><span className="evidence-label">{identityRole(x.identity_type)}</span><strong>{x.merchant_name||x.description||"—"}</strong><span className={"name-quality "+(x.merchant_name_incomplete?"needs-review":"")}>{merchantQualityLabel(x.merchant_name_source,x.merchant_name_incomplete)}</span>{x.merchant_raw&&<details className="bank-narration"><summary>View source evidence</summary><span>{x.merchant_raw}</span><div className="transaction-audit-meta">{x.bank_reference&&<p><b>Bank reference</b>{x.bank_reference}</p>}{x.running_balance!=null&&<p><b>Running balance</b>{formatCurrencyDecimal(x.running_balance,x.currency||"XXX")}</p>}<p><b>Statement position</b>{x.statement_sequence?"Row "+x.statement_sequence:"Source row "+(x.source_row??"—")}{x.source_page?" · Page "+x.source_page:""}</p></div></details>}</div></td>
    <td data-label="Transaction"><div className="transaction-meaning"><strong>{x.transaction_label||directionLabel(x.direction)}</strong><span><i>{railLabel(x.payment_rail)}</i><i>{typeLabel(x.transaction_type)}</i></span></div></td>
    <td data-label="Amount"><div className={"ledger-amount "+x.direction}><strong>{x.direction==="debit"?"−":"+"}{x.currency||"XXX"} {formatTransactionDecimal(x.amount,x.currency)}</strong><span>{directionLabel(x.direction)}</span></div></td>
    <td data-label="Document">{x.documents?.original_filename||"—"}</td>
    <td data-label="Review reason"><div className="review-evidence-flags">{x.duplicate_candidate&&<span>Duplicate candidate</span>}{x.review_fields?.length?x.review_fields.map(field=><span key={field}>{reviewFieldLabel(field)}</span>):<span>General review</span>}{financialFaultLabel(x.extraction_evidence)&&<span className="status warn">{financialFaultLabel(x.extraction_evidence)} · source review required</span>}{deltas.has(x.id)&&deltas.get(x.id)!=='0'&&<span className='status warn'>Balance delta: {x.currency} {deltas.get(x.id)} · compare printed rows</span>}<small>Financial {confidence(x.financial_confidence)} · Narration {confidence(x.narration_confidence)}</small></div></td>
    <td data-label="Action"><div className="review-action-stack"><button type="button" className="btn small primary" onClick={()=>inspect(x)}>Inspect evidence</button><Link className="btn small" href={"/ca/documents/"+x.document_id}>Open statement</Link></div></td>
   </tr>)}</tbody></table></TableFrame>}
  </section>
  {sourceReview&&<SourceReview documentId={sourceReview.documentId} workspaceId={workspaceId} selection={sourceReview.selection} onClose={()=>setSourceReview(null)}/>} 
  </div>
 </main>;
}

