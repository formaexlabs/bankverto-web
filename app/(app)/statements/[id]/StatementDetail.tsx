
import ExportControls from '@/app/components/ExportControls';
import ActionIcon from '@/app/components/ActionIcon';
import {statementHref} from '@/lib/workspace-routes';
import {formatDateTime} from "@/lib/display-date";
import Link from 'next/link';
import {Info,ShieldCheck} from 'lucide-react';
import {notFound,redirect} from 'next/navigation';
import {Suspense} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/supabase/server';
import TransactionTable from '../../transactions/TransactionTable';
import StatementProcessing from './StatementProcessing';
import {DeferredBalanceCard,DeferredMarkdownLink,DeferredAccountAssignment} from './StatementDeferred';
import type {SemanticStatus} from './SemanticEnrichmentStatus';
import {unifiedSemanticEnabled} from '@/lib/processing/semantic-job';
import StatementEvidenceReview from '@/app/components/StatementEvidenceReview';
import {pendingStatementRows,missingCheckLabels,statementBalanceEvidence,balanceSuggestions} from '@/lib/statement-evidence';
import DeleteStatementButton from '../../../components/DeleteStatementButton';
import CrossAccountTransferBanner from '@/app/components/CrossAccountTransferBanner';
import {getPersonalCrossAccountCandidates,getCaDocumentContraCandidateSummary} from '@/lib/cross-account-transfers';

/** Streamed separately: the pairing scan reads up to 1,000 ledger rows and must not hold back the statement. */
async function CrossAccountNotice({supabase,workspaceId,documentId,ca,clientId}:{supabase:SupabaseClient;workspaceId:string;documentId:string;ca:boolean;clientId:string|null}){
 const summary=ca
  ?await getCaDocumentContraCandidateSummary(supabase,workspaceId,documentId).catch(()=>({clientId,count:0}))
  :await getPersonalCrossAccountCandidates(supabase,workspaceId,{documentId}).then(pairs=>({clientId:null,count:pairs.length})).catch(()=>({clientId:null,count:0}));
 return summary.count>0?<div style={{marginBottom:14}}><CrossAccountTransferBanner count={summary.count} mode={ca?'ca':'personal'} caClientId={summary.clientId} workspaceId={ca?workspaceId:null}/></div>:null;
}

export default async function StatementDetail({params,searchParams,expectedFamily}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string;reviewPage?:string;workspaceId?:string}>;expectedFamily:'personal'|'ca'}){
 const {id}=await params;const query=await searchParams;const page=Math.max(1,Math.min(10000,parseInt(query.page||'1',10)||1));const size=100;
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)notFound();
 // Document RLS authorizes the exact personal owner or linked CA client.
 const {data:initialDoc,error:docError}=await s.from('documents').select('id,workspace_id,uploaded_by,original_filename,byte_size,storage_path,status,source_deleted_at,page_count,created_at,error_code,error_message,statement_metadata,source_sha256,upload_request_id,financial_account_id,review_account_label,review_period_start,review_period_end,client_documents(client_id)').eq('id',id).maybeSingle();
 if(docError||!initialDoc)notFound();
 let doc=initialDoc;
 const {data:workspace}=await s.from('workspaces').select('workspace_type').eq('id',doc.workspace_id).single();if(!workspace)notFound();
 const ca=workspace.workspace_type==='ca';
 if(expectedFamily==='ca'&&(!ca||!query.workspaceId||query.workspaceId!==doc.workspace_id))notFound();
 const detailHref=statementHref(id,ca?'ca':'personal',doc.workspace_id);
 const pageHref=(n:number)=>detailHref+(ca?'&':'?')+'page='+n;
 if(ca&&expectedFamily==='personal')redirect(detailHref+(page>1?'&page='+page:''));
 const [{data:memberships},{data:globalAdmin}]=ca?await Promise.all([s.rpc('get_user_ca_workspaces'),s.rpc('is_admin')]):[{data:[]},{data:false}];
 const role=(memberships||[]).find((w:{workspace_id:string;role:string})=>w.workspace_id===doc.workspace_id)?.role;
 const resumeParams=new URLSearchParams({resumeId:id,...(ca?{workspaceId:doc.workspace_id,clientId:doc.client_documents?.[0]?.client_id||''}:{})});
 const resumeUploadHref=doc.uploaded_by===user.id&&doc.source_sha256?(ca?'/ca/upload?':'/upload?')+resumeParams:undefined;
 const newUploadParams=new URLSearchParams(resumeParams);newUploadParams.delete('resumeId');
 const uploadHref=(ca?'/ca/upload':'/upload')+(newUploadParams.size?'?'+newUploadParams:'');
 const canEditTransactions=!ca||globalAdmin===true||['owner','admin'].includes(role);const canProcess=doc.uploaded_by===user.id||canEditTransactions;
 const canCheckSemantic=doc.uploaded_by===user.id&&unifiedSemanticEnabled();
 const [{data:job},{data:transactions,error,count},initialReviewStateResult,allowanceResult,initialSemanticResult]=await Promise.all([
  // Telemetry columns arrive with the Phase 2 migration; fall back to the original columns until it is applied.
  (async()=>{
   const latest=(columns:string)=>s.from('processing_jobs').select(columns).eq('document_id',id).order('created_at',{ascending:false}).limit(1).maybeSingle() as unknown as PromiseLike<{data:any;error:unknown}>;
   const withTelemetry=await latest('id,status,stage,progress,attempts,continuations,started_at,updated_at,error_code,error_message,enrichment_completed_rows,enrichment_total_rows,completed_pages,total_pages,current_page,last_checkpoint_at,last_worker_heartbeat,lease_until,next_attempt_at,blocked_reason');
   return withTelemetry.error?latest('id,status,stage,progress,attempts,continuations,started_at,updated_at,error_code,error_message,enrichment_completed_rows,enrichment_total_rows'):withTelemetry;
  })(),
  s.from('transactions').select('id,transaction_date,value_date,transaction_time,bank_reference,running_balance::text,statement_sequence,source_page,source_row,source_serial,source_bbox,extraction_evidence,financial_confidence,narration_confidence,review_fields,merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,merchant_raw,description,manual_description,amount::text,currency,direction,confidence,review_required,category_id,category_source,category_confidence,category_review_required,category_rationale,transaction_label,semantic_model,semantic_counterparty,transaction_type,payment_rail,identity_type',{count:'exact'}).eq('document_id',id).order('transaction_date',{ascending:false}).order('statement_sequence',{ascending:false}).order('id',{ascending:false}).range((page-1)*size,page*size-1),
  initialDoc.status==='completed'?s.rpc('get_document_review_state',{p_document:id}):Promise.resolve({data:null,error:null}),
  // The allowance only decides the retry action on a stopped statement.
  initialDoc.status!=='completed'?s.rpc('get_statement_upload_allowance',{p_workspace_id:doc.workspace_id}):Promise.resolve({data:null,error:null}),
  initialDoc.status==='completed'&&canCheckSemantic?s.rpc('get_statement_semantic_status',{p_document_id:id}):Promise.resolve({data:null,error:null}),
 ]);
 // Finalization can commit between the initial document read and the job read.
 // Read the committed document again before a terminal job stops route polling.
 if(job?.status==='completed'&&doc.status!=='completed'){
  const {data:completedDocument}=await s.from('documents').select('status,page_count,statement_metadata').eq('id',id).maybeSingle();
  if(completedDocument)doc={...doc,...completedDocument};
 }
 const {data:reviewState,error:reviewStateError}=doc.status==='completed'
  ?(initialDoc.status==='completed'?initialReviewStateResult:await s.rpc('get_document_review_state',{p_document:id}))
  :{data:null,error:null};
 const semanticResult=doc.status==='completed'&&canCheckSemantic
  ?(initialDoc.status==='completed'?initialSemanticResult:await s.rpc('get_statement_semantic_status',{p_document_id:id}))
  :{data:null,error:null};
 const semanticData=semanticResult?.data;
 const semanticStatus:SemanticStatus|null=!semanticResult?.error&&semanticData&&['pending','leased','running','done','interrupted'].includes(semanticData.state)&&typeof semanticData.version==='string'&&typeof semanticData.consented==='boolean'&&Number.isInteger(semanticData.uncertain)&&Number.isInteger(semanticData.skipped)
  ?semanticData as SemanticStatus
  :null;
 // Upload completion and worker claim are separate events.
 const sourceStored=job?.stage==='awaiting_upload'&&doc.storage_path&&!doc.source_deleted_at
  ? (await s.storage.from('bank-statements').exists(doc.storage_path).catch(()=>null))?.data===true
  : false;
 const displayJob=sourceStored&&job?{...job,stage:'queued'}:job;
 const evidence=statementBalanceEvidence(doc.statement_metadata||{});
 const pendingRows=pendingStatementRows(evidence),missingChecks=missingCheckLabels(evidence);
 const reviewPage=Math.max(1,Math.min(Math.max(1,Math.ceil(pendingRows.length/50)),parseInt(query.reviewPage||'1',10)||1));
 const reviewHref=(n:number)=>detailHref+(ca?'&':'?')+'reviewPage='+n;

 // Balances of the rows next to each missing amount, to suggest the value the reviewer should look for.
 const order=doc.statement_metadata?.statement_order;
 const visiblePending=pendingRows.slice((reviewPage-1)*50,reviewPage*50);
 const neighbours=visiblePending.filter(row=>row.review_pending_fields.includes('amount')).map(row=>row.statement_sequence+(order==='desc'?1:-1));
 const {data:neighbourRows}=doc.status==='completed'&&neighbours.length
  ?await s.from('transactions').select('statement_sequence,running_balance::text').eq('document_id',id).in('statement_sequence',neighbours)
  :{data:null};
 const suggestions=balanceSuggestions(visiblePending,new Map((neighbourRows||[]).flatMap((row:{statement_sequence:number;running_balance:string|null})=>row.running_balance?[[row.statement_sequence,row.running_balance] as [number,string]]:[])),order);

 const signedAt=doc.status==='completed'&&typeof reviewState?.signed_at==='string'?reviewState.signed_at:null;
 const periodLocked=doc.status==='completed'&&reviewState?.period_locked===true;
 const locked=doc.status==='completed'&&(!!signedAt||periodLocked||!!reviewStateError);
 const lastPage=Math.max(1,Math.ceil((count||0)/size));
 if(!error&&page>lastPage)redirect(pageHref(lastPage));
 const allowance=(allowanceResult?.data??null) as {pagesRemaining?:number|null;paygBalance?:number}|null;
 const pagesNeeded=Math.max(1,Number(doc.page_count||1));
 const quotaAvailableNow=allowance!==null&&((allowance.pagesRemaining===null||Number(allowance.pagesRemaining??0)>=pagesNeeded)||Number(allowance.paygBalance??0)>=pagesNeeded);
 const statementCurrency=(evidence.currency&&evidence.currency!=='XXX')?String(evidence.currency):(transactions?.find((t:{currency?:string})=>t.currency&&t.currency!=='XXX')?.currency||'XXX');
 const retentionNotice=doc.status==='completed'&&pendingRows.length===0
  ?doc.source_deleted_at
   ?'Original files are removed after successful processing. Keep your own copy for review; extracted transactions and their source references remain available.'
   :doc.storage_path
    ?'Original file is scheduled for automatic removal after processing. Extracted transactions and their source references remain available.'
    :null
  :null;
 const extractionNotice=doc.status==='completed'&&evidence.verification==='model_extracted'
  ?'Conversion is complete. Compare key figures with your original statement before relying on them.'
  :null;
 return <main className="shell dashboard statement-detail-shell" style={{display:"flex",flexDirection:"column",gap:16}}>
  <header className="workspace-card statement-topline" style={{display:"flex",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center",gap:16}}>
   <div className="statement-heading">
    <span className={ca?"caldera-chip-violet":"caldera-chip-lemon"} style={{marginBottom:8}}>{ca?"CA Practice":"Personal Finance"}</span>
    <h1 className="caldera-compact-heading filename-heading">{doc.original_filename}</h1>
    <p className="muted" style={{margin:"6px 0 0",fontSize:14}}>Uploaded {formatDateTime(doc.created_at)} · {doc.page_count??'—'} {doc.statement_metadata?.source_unit==='grid_chunk'?(doc.page_count===1?'spreadsheet chunk':'spreadsheet chunks'):(doc.page_count===1?'page':'pages')} · {Math.max(1,Math.round(doc.byte_size/1024))} KB</p>
   </div>
   <div className="statement-actions" aria-label="Statement actions">
    <Link className="capsule-btn capsule-outline" style={{height:40,padding:"8px 16px",fontSize:13}} href={ca?'/ca/documents?workspaceId='+doc.workspace_id:'/transactions?tab=statements'}><span aria-hidden="true"><ActionIcon name="back"/></span> Statements</Link>
    {(doc.status!=='completed'||pendingRows.length>0)&&!doc.source_deleted_at&&<a className="capsule-btn capsule-primary" style={{height:40,padding:"8px 16px",fontSize:13}} href={'/api/documents/'+id}>Download source <span aria-hidden="true"><ActionIcon name="down"/></span></a>}
    <Suspense fallback={null}><DeferredMarkdownLink supabase={s} documentId={doc.id}/></Suspense>
    {doc.status==='completed'&&<ExportControls documentId={doc.id} workspaceId={ca?doc.workspace_id:undefined} managerTools={false}/>}
    {(ca?canEditTransactions:(doc.uploaded_by===user.id&&!locked))&&<DeleteStatementButton buttonClassName="capsule-btn capsule-outline delete-statement-btn" documentId={doc.id} filename={doc.original_filename} workspaceId={ca?doc.workspace_id:undefined} redirectTo={ca?'/ca/documents?'+new URLSearchParams({workspaceId:doc.workspace_id,...(doc.client_documents?.[0]?.client_id?{clientId:doc.client_documents[0].client_id}:{})}):'/dashboard'}/>}
   </div>
  </header>
 {(retentionNotice||extractionNotice)&&<aside className="statement-footnotes" aria-label="Processing and retention notes">
  {retentionNotice?<ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true" className="statement-footnotes-icon"/>:<Info size={14} strokeWidth={1.75} aria-hidden="true" className="statement-footnotes-icon"/>}
  <div className="statement-footnotes-body">
   {retentionNotice&&<p>{retentionNotice}</p>}
   {extractionNotice&&<p>{extractionNotice}</p>}
  </div>
 </aside>}
 {doc.status==='completed'&&pendingRows.length>0&&<><StatementEvidenceReview documentId={doc.id} rows={visiblePending} suggestions={suggestions} total={pendingRows.length} verified={count||0} canComplete={canProcess&&!locked} checks={missingChecks} modelExtracted={evidence.verification==='model_extracted'} isGrid={doc.statement_metadata?.source_unit==='grid_chunk'} expiresAt={evidence.review_source_expires_at} missingBalanceDelta={typeof doc.statement_metadata?.missing_balance_delta==='string'?doc.statement_metadata.missing_balance_delta:null}/>{pendingRows.length>50&&<nav className="pagination" aria-label="Source review pages"><span>Review page {reviewPage} of {Math.ceil(pendingRows.length/50)}</span>{reviewPage>1&&<Link className="btn" href={reviewHref(reviewPage-1)}>Previous</Link>}{reviewPage*50<pendingRows.length&&<Link className="btn" href={reviewHref(reviewPage+1)}>Next</Link>}</nav>}</>}
 {doc.status==='completed'&&pendingRows.length===0&&missingChecks.length>0&&<section className="card"><h2>Unavailable source checks</h2><ul>{missingChecks.map(check=><li key={check}>{check}</li>)}</ul></section>}
 {doc.status==='completed'&&<Suspense fallback={null}><DeferredBalanceCard supabase={s} documentId={doc.id} workspaceId={doc.workspace_id} metadata={doc.statement_metadata||null} evidence={evidence} pendingCount={pendingRows.length} count={count} transactions={transactions} ledgerError={!!error} statementCurrency={statementCurrency}/></Suspense>}
 {doc.status==='completed'&&reviewStateError&&<p role='alert' className='status warn'>Could not check review locks. Refresh before making corrections.</p>}
 {!ca&&!locked&&<Suspense fallback={null}><DeferredAccountAssignment supabase={s} workspaceId={doc.workspace_id} documentId={doc.id} value={doc.financial_account_id||null} metadata={doc.statement_metadata||null} originalFilename={doc.original_filename||null} statementCurrency={statementCurrency}/></Suspense>}
 <StatementProcessing documentId={doc.id} job={displayJob} documentStatus={doc.status} canProcess={canProcess&&!locked} quotaAvailableNow={quotaAvailableNow} resumeUploadHref={resumeUploadHref} uploadHref={uploadHref} upgradeHref={ca?'/ca/upgrade?workspaceId='+doc.workspace_id:'/upgrade'} pageCount={doc.page_count} expiredFromErrorCode={typeof doc.statement_metadata?.expired_from_error_code==='string'?doc.statement_metadata.expired_from_error_code:null} supportHref={ca?'/ca/settings?'+new URLSearchParams({tab:'support',workspaceId:doc.workspace_id}):'/support'} semanticStatus={semanticStatus} semanticLocked={locked} semanticExpected={canCheckSemantic}/>
 {error?<p role="alert" className="status warn">Transactions could not load. Refresh to try again.</p>:<><section className="card" style={{marginTop:24}}><div className="section-head"><h2>Transactions</h2><span className="muted">{count??0} total · showing {(count||0)?`${(page-1)*size+1}–${Math.min(page*size,count||0)}`:'0'}</span></div>{doc.status==='completed'&&<Suspense fallback={null}><CrossAccountNotice supabase={s} workspaceId={doc.workspace_id} documentId={id} ca={ca} clientId={doc.client_documents?.[0]?.client_id||null}/></Suspense>}<TransactionTable key={page} documentId={doc.id} initialRows={transactions||[]} caWorkspaceId={ca?doc.workspace_id:undefined} readOnly={!canEditTransactions||locked} sourceSha256={doc.source_sha256} statementCurrency={statementCurrency}/></section><nav className="pagination" aria-label="Statement transaction pages"><span>Page {page} of {Math.max(1,Math.ceil((count||0)/size))}</span><div>{page>1&&<Link className="btn" href={pageHref(page-1)}>Previous</Link>}{page*size<(count||0)&&<Link className="btn" href={pageHref(page+1)}>Next</Link>}</div></nav></>}
 </main>
}
