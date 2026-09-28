import Link from 'next/link';
import {notFound} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import AppNav from '../../components/AppNav';
import TransactionTable from '../../transactions/TransactionTable';
import StatementProcessing from './StatementProcessing';

export default async function StatementDetail({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string}>}){
 const {id}=await params;const page=Math.max(1,Math.min(10000,parseInt((await searchParams).page||'1',10)||1));const size=100;
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)notFound();
 // Document RLS authorizes the exact personal owner or linked CA client.
 const {data:doc,error:docError}=await s.from('documents').select('id,workspace_id,uploaded_by,original_filename,byte_size,status,page_count,created_at,error_code,error_message').eq('id',id).maybeSingle();
 if(docError||!doc)notFound();
 const {data:workspace}=await s.from('workspaces').select('workspace_type').eq('id',doc.workspace_id).single();if(!workspace)notFound();
 const ca=workspace.workspace_type==='ca';
 const {data:memberships}=ca?await s.rpc('get_user_ca_workspaces'):{data:[]};
 const role=(memberships||[]).find((w:{workspace_id:string;role:string})=>w.workspace_id===doc.workspace_id)?.role;
 const canProcess=doc.uploaded_by===user.id||['owner','admin'].includes(role);
 const [{data:job},{data:transactions,error,count}]=await Promise.all([
  s.from('processing_jobs').select('id,status,stage,progress,attempts,error_code,error_message').eq('document_id',id).order('created_at',{ascending:false}).limit(1).maybeSingle(),
  s.from('transactions').select('id,transaction_date,value_date,transaction_time,bank_reference,running_balance,statement_sequence,source_page,source_row,merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,merchant_raw,description,amount,currency,direction,confidence,review_required,category_id,category_source,category_confidence,category_review_required,category_rationale,transaction_label,transaction_type,payment_rail,identity_type',{count:'exact'}).eq('document_id',id).order('transaction_date',{ascending:false}).order('statement_sequence',{ascending:false}).order('id',{ascending:false}).range((page-1)*size,page*size-1)
 ]);
 return <main className="shell dashboard"><AppNav caWorkspaceId={ca?doc.workspace_id:undefined}/><div className="topline"><div><div className="eyebrow">{ca?'CA':'Personal'} statement</div><h1 className="filename-heading">{doc.original_filename}</h1><p className="muted">Uploaded {new Date(doc.created_at).toLocaleString()} · {doc.page_count??'—'} pages · {Math.max(1,Math.round(doc.byte_size/1024))} KB</p></div><Link className="btn" href={ca?'/ca/documents?workspaceId='+doc.workspace_id:'/dashboard'}>Back to statements</Link></div>
 <StatementProcessing job={job} documentStatus={doc.status} canProcess={canProcess}/>
 {error?<p role="alert" className="status warn">Transactions could not load. Refresh to try again.</p>:<><section className="card" style={{marginTop:24}}><div className="section-head"><h2>Transactions</h2><span className="muted">{count??0} total</span></div><div className="table-wrap"><TransactionTable key={page} initialRows={transactions||[]} caWorkspaceId={ca?doc.workspace_id:undefined}/></div></section><nav className="pagination" aria-label="Statement transaction pages"><span>Page {page} of {Math.max(1,Math.ceil((count||0)/size))}</span><div>{page>1&&<Link className="btn" href={'/statements/'+id+'?page='+(page-1)}>Previous</Link>}{page*size<(count||0)&&<Link className="btn" href={'/statements/'+id+'?page='+(page+1)}>Next</Link>}</div></nav></>}
 </main>
}
