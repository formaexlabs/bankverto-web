
import ExportControls from '@/app/components/ExportControls';
import ActionIcon from '@/app/components/ActionIcon';
import PageHeader from '@/app/components/PageHeader';
import {statementHref} from '@/lib/workspace-routes';
import {formatDateTime} from "@/lib/display-date";
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {createServiceAdmin} from '@/lib/supabase/service-admin';
import TransactionTable from '../../transactions/TransactionTable';
import StatementProcessing from './StatementProcessing';
import SemanticEnrichmentStatus,{type SemanticStatus} from './SemanticEnrichmentStatus';
import {unifiedSemanticEnabled} from '@/lib/processing/semantic-job';
import StatementBalanceCard from './StatementBalanceCard';
import StatementEvidenceReview from '@/app/components/StatementEvidenceReview';
import {pendingStatementRows,missingCheckLabels,statementBalanceEvidence,calculatedStatementBalances} from '@/lib/statement-evidence';
import StatementReviewActions from '../../../components/StatementReviewActions';
import AccountAssignment from './AccountAssignment';
import DeleteStatementButton from '../../../components/DeleteStatementButton';

export default async function StatementDetail({params,searchParams,expectedFamily}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string;reviewPage?:string;workspaceId?:string}>;expectedFamily:'personal'|'ca'}){
 const {id}=await params;const query=await searchParams;const page=Math.max(1,Math.min(10000,parseInt((await searchParams).page||'1',10)||1));const size=250;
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
 const [{data:job},{data:transactions,error,count},{data:accounts},{data:markdown}]=await Promise.all([
  s.from('processing_jobs').select('id,status,stage,progress,attempts,continuations,continuation_units,started_at,updated_at,error_code,error_message,enrichment_completed_rows,enrichment_total_rows').eq('document_id',id).order('created_at',{ascending:false}).limit(1).maybeSingle(),
  s.from('transactions').select('id,transaction_date,value_date,transaction_time,bank_reference,running_balance::text,statement_sequence,source_page,source_row,source_serial,source_bbox,extraction_evidence,financial_confidence,narration_confidence,review_fields,merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,merchant_raw,description,manual_description,amount::text,currency,direction,confidence,review_required,category_id,category_source,category_confidence,category_review_required,category_rationale,transaction_label,semantic_model,semantic_counterparty,transaction_type,payment_rail,identity_type',{count:'exact'}).eq('document_id',id).order('transaction_date',{ascending:false}).order('statement_sequence',{ascending:false}).order('id',{ascending:false}).range((page-1)*size,page*size-1),
  ca?Promise.resolve({data:[] as any[]}):s.from('financial_accounts').select('id,name,institution,currency,active').eq('workspace_id',doc.workspace_id).order('active',{ascending:false}).order('created_at'),
  s.from('document_markdown').select('expires_at').eq('document_id',id).maybeSingle(),
 ]);
 // Finalization can commit between the initial document read and the job read.
 // Read the committed document again before a terminal job stops route polling.
 if(job?.status==='completed'&&doc.status!=='completed'){
  const {data:completedDocument}=await s.from('documents').select('status,page_count,statement_metadata').eq('id',id).maybeSingle();
  if(completedDocument)doc={...doc,...completedDocument};
 }
 // Upload completion and worker claim are separate events.
 const sourceStored=job?.stage==='awaiting_upload'&&doc.storage_path&&!doc.source_deleted_at
  ? (await s.storage.from('bank-statements').exists(doc.storage_path).catch(()=>null))?.data===true
  : false;
 let completedPages=0;
 let totalPages=Number(doc.page_count??0);
 if(job&&['queued','processing'].includes(job.status)&&job.stage!=='awaiting_upload'){
  completedPages=Number(job.progress??0)<60
   ? Math.max(0,Number(job.continuation_units??0))
   : totalPages;
  try{
   // processing_chunks intentionally has no authenticated-user SELECT grant.
   // This scoped server-only read runs only after the document's RLS check above.
   const progressAdmin=createServiceAdmin(AbortSignal.timeout(5000));
   const {data:chunks,error:chunkError}=await progressAdmin.from('processing_chunks')
    .select('status,page_start,page_end').eq('job_id',job.id).eq('document_id',id)
    .eq('workspace_id',doc.workspace_id).order('chunk_index');
   if(!chunkError&&Array.isArray(chunks)){
    completedPages=chunks.filter(chunk=>chunk.status==='completed').length;
    totalPages=chunks.length||totalPages;
   }
  }catch{/* Page counts are optional UI telemetry; job status remains authoritative. */}
 }
 const displayJob=job?{
  ...job,
  ...(sourceStored?{stage:'queued'}:{}),
  completed_pages:completedPages,
  total_pages:totalPages,
 }:job;
 const evidence=statementBalanceEvidence(doc.statement_metadata||{});
 const pendingRows=pendingStatementRows(evidence),missingChecks=missingCheckLabels(evidence);
 let calculated:ReturnType<typeof calculatedStatementBalances>=null;
 let balanceAdvisory='';
 if(evidence.verification!=='model_extracted'&&doc.status==='completed'&&!error&&!pendingRows.length&&count&&(evidence.opening_balance==null||evidence.closing_balance==null||evidence.opening_balance_check==='unverifiable'||evidence.closing_balance_check==='unverifiable')){
  const result=await s.rpc('get_statement_balance_advisory',{p_document_id:id});
  if(!result.error&&result.data&&['full_running_balance','partial_running_balance','single_running_balance','statement_endpoint'].includes(result.data.basis))calculated=result.data;
  // Compatibility with an older schema or legacy reconciled metadata only.
  if(!calculated&&count<=10000&&(result.error?.code==='PGRST202'||result.error?.code==='42883'||evidence.balance_reconciliation)){
   const balanceRows=[];
   for(let start=0;start<count;start+=500){
    const {data:batch,error:balanceError}=await s.from('transactions').select('statement_sequence,transaction_date,running_balance::text,amount::text,direction,currency').eq('document_id',id).eq('workspace_id',doc.workspace_id).order('statement_sequence',{ascending:true}).order('id',{ascending:true}).range(start,Math.min(start+499,count-1));
    if(balanceError||!batch||batch.length!==Math.min(500,count-start)){balanceRows.length=0;break;}
    balanceRows.push(...batch);
   }
   calculated=calculatedStatementBalances(balanceRows,count,evidence);
   if(!calculated&&balanceRows.length===count&&(balanceRows.some(row=>row.running_balance!=null)||evidence.opening_balance!=null||evidence.closing_balance!=null))balanceAdvisory='The available balances and transactions cannot establish consistent endpoints. Compare the original statement; no balance has been guessed.';
  }
  if(!calculated&&result.error&&!balanceAdvisory)balanceAdvisory='Balance evidence could not be checked. Refresh to retry.';
  if(!calculated&&!result.error&&!pendingRows.length)balanceAdvisory='No consistent balance evidence is available for the statement endpoints. Compare your original statement; no balance has been guessed.';
 }
 const reviewPage=Math.max(1,Math.min(Math.max(1,Math.ceil(pendingRows.length/50)),parseInt(query.reviewPage||'1',10)||1));
 const reviewHref=(n:number)=>detailHref+(ca?'&':'?')+'reviewPage='+n;

 const {data:reviewState,error:reviewStateError}=await s.rpc('get_document_review_state',{p_document:id});
 const signedAt=typeof reviewState?.signed_at==='string'?reviewState.signed_at:null;
 const periodLocked=reviewState?.period_locked===true;
 const locked=!!signedAt||periodLocked||!!reviewStateError;
 let semanticStatus:SemanticStatus|null=null;
 if(doc.status==='completed'&&doc.uploaded_by===user.id&&unifiedSemanticEnabled()){
  const {data,error}=await s.rpc('get_statement_semantic_status',{p_document_id:doc.id});
  if(!error&&data&&['pending','leased','running','done','interrupted'].includes(data.state)&&typeof data.version==='string'&&typeof data.consented==='boolean'&&Number.isInteger(data.uncertain)&&Number.isInteger(data.skipped))semanticStatus=data;
 }
 const lastPage=Math.max(1,Math.ceil((count||0)/size));
 if(!error&&page>lastPage)redirect(pageHref(lastPage));
 return <main className="shell dashboard"><PageHeader iconKey="statement" className="statement-topline"><div className="statement-heading"><h1 className="filename-heading">{doc.original_filename}</h1><p className="muted">Uploaded {formatDateTime(doc.created_at)} · {doc.page_count??'—'} {doc.statement_metadata?.source_unit==='grid_chunk'?(doc.page_count===1?'spreadsheet chunk':'spreadsheet chunks'):(doc.page_count===1?'page':'pages')} · {Math.max(1,Math.round(doc.byte_size/1024))} KB</p></div><div className="statement-actions" aria-label="Statement actions"><Link className="btn small quiet" href={ca?'/ca/documents?workspaceId='+doc.workspace_id:'/statements'}><span aria-hidden="true"><ActionIcon name="back"/></span> Statements</Link>{(doc.status!=='completed'||pendingRows.length>0)&&!doc.source_deleted_at&&<a className="btn small primary" href={'/api/documents/'+id}>Download source <span aria-hidden="true"><ActionIcon name="down"/></span></a>}{markdown&&<a className="btn small quiet" href={'/api/documents/'+id+'/markdown'}>Download Markdown</a>}{doc.status==='completed'&&<ExportControls documentId={doc.id} workspaceId={ca?doc.workspace_id:undefined} managerTools={false}/>}{ca&&canEditTransactions&&<DeleteStatementButton documentId={doc.id} filename={doc.original_filename} workspaceId={doc.workspace_id} redirectTo={'/ca/documents?'+new URLSearchParams({workspaceId:doc.workspace_id,...(doc.client_documents?.[0]?.client_id?{clientId:doc.client_documents[0].client_id}:{})})}/>}</div></PageHeader>
 {doc.status==='completed'&&pendingRows.length===0&&<p className='field-hint'>Original files are removed after successful processing. Keep your own copy for review; extracted transactions and their source references remain available.</p>}
 {doc.status==='completed'&&pendingRows.length>0&&<><StatementEvidenceReview documentId={doc.id} rows={pendingRows.slice((reviewPage-1)*50,reviewPage*50)} total={pendingRows.length} verified={count||0} canComplete={canProcess&&!locked} checks={missingChecks} modelExtracted={evidence.verification==='model_extracted'} isGrid={doc.statement_metadata?.source_unit==='grid_chunk'} expiresAt={evidence.review_source_expires_at}/>{pendingRows.length>50&&<nav className="pagination" aria-label="Source review pages"><span>Review page {reviewPage} of {Math.ceil(pendingRows.length/50)}</span>{reviewPage>1&&<Link className="btn" href={reviewHref(reviewPage-1)}>Previous</Link>}{reviewPage*50<pendingRows.length&&<Link className="btn" href={reviewHref(reviewPage+1)}>Next</Link>}</nav>}</>}
 {doc.status==='completed'&&pendingRows.length===0&&missingChecks.length>0&&<section className="card"><h2>Unavailable source checks</h2><ul>{missingChecks.map(check=><li key={check}>{check}</li>)}</ul></section>}
 {doc.status==='completed'&&evidence.verification==='model_extracted'&&<p className="status warn">AI extracted these transactions. Conversion is complete, but the figures are not independently verified. Compare them with your original statement before relying on them.</p>}
 {doc.status==='completed'&&<StatementBalanceCard evidence={evidence} calculated={calculated} advisory={balanceAdvisory}/>}
 {doc.status==='completed'&&pendingRows.length===0&&canEditTransactions&&!reviewStateError&&<StatementReviewActions documentId={doc.id} workspaceId={ca?doc.workspace_id:undefined} signedAt={signedAt} periodLocked={periodLocked} accountLabel={doc.review_account_label||''} start={doc.review_period_start||evidence.period_start||''} end={doc.review_period_end||evidence.period_end||''}/>}
 {reviewStateError&&<p role='alert' className='status warn'>Could not check review locks. Refresh before making corrections.</p>}
 {!ca&&!locked&&<AccountAssignment documentId={doc.id} value={doc.financial_account_id||null} accounts={(accounts||[]) as any[]}/>}
 {semanticStatus&&<SemanticEnrichmentStatus documentId={doc.id} status={semanticStatus} locked={locked}/>}
 <StatementProcessing documentId={doc.id} job={displayJob} documentStatus={doc.status} canProcess={canProcess&&!locked} resumeUploadHref={resumeUploadHref} uploadHref={uploadHref} supportHref={ca?'/ca/support?'+new URLSearchParams({workspaceId:doc.workspace_id}):'/support'}/>
 {error?<p role="alert" className="status warn">Transactions could not load. Refresh to try again.</p>:<><section className="card" style={{marginTop:24}}><div className="section-head"><h2>Transactions</h2><span className="muted">{count??0} total · showing {(count||0)?`${(page-1)*size+1}–${Math.min(page*size,count||0)}`:'0'}</span></div><TransactionTable key={page} documentId={doc.id} initialRows={transactions||[]} caWorkspaceId={ca?doc.workspace_id:undefined} readOnly={!canEditTransactions||locked} sourceSha256={doc.source_sha256}/></section><nav className="pagination" aria-label="Statement transaction pages"><span>Page {page} of {Math.max(1,Math.ceil((count||0)/size))}</span><div>{page>1&&<Link className="btn" href={pageHref(page-1)}>Previous</Link>}{page*size<(count||0)&&<Link className="btn" href={pageHref(page+1)}>Next</Link>}</div></nav></>}
 </main>
}
