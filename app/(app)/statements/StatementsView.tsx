import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import {formatDate} from "@/lib/display-date";
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import StatementCompleteness from '../../components/StatementCompleteness';
import ExportControls from '../../components/ExportControls';
import DeleteStatementButton from '../../components/DeleteStatementButton';
import {redirect} from 'next/navigation';
import styles from '@/app/components/RecordWorkbench.module.css';

export default async function Statements({searchParams}:{searchParams:Promise<{page?:string|string[];q?:string|string[]}>}) {
 const raw=await searchParams;
 const params={page:Array.isArray(raw.page)?raw.page[0]:raw.page,q:Array.isArray(raw.q)?raw.q[0]:raw.q};
 const page=Math.max(1,Math.min(10000,parseInt(params.page||'1',10)||1));
 const query=(params.q||'').trim().slice(0,200),size=50;
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:workspace}=await s.from('workspaces').select('id').eq('owner_id',user.id).eq('workspace_type','personal').order('created_at').limit(1).maybeSingle();
 let docs:any[]=[],count=0,error=false;
 if(workspace){
  let request=s.from('documents').select('id,original_filename,status,page_count,created_at',{count:'exact'}).eq('workspace_id',workspace.id).order('created_at',{ascending:false}).order('id',{ascending:false});
  if(query)request=request.ilike('original_filename','%'+query.replace(/[\\%_]/g,'\\$&')+'%');
  const result=await request.range((page-1)*size,page*size-1);docs=result.data||[];count=result.count||0;error=!!result.error;
  // PostgREST returns PGRST103 rather than an empty page when the offset
  // exceeds the result count. Recover the exact filtered count under RLS.
  if(page>1&&result.error?.code==='PGRST103'){
   let totalRequest=s.from('documents').select('id',{count:'exact',head:true}).eq('workspace_id',workspace.id);
   if(query)totalRequest=totalRequest.ilike('original_filename','%'+query.replace(/[\\%_]/g,'\\$&')+'%');
   const total=await totalRequest;
   if(!total.error&&typeof total.count==='number'){count=total.count;error=false;}
  }
 }
 const pageHref=(next:number)=>'/transactions?'+new URLSearchParams({tab:'statements',page:String(next),...(query?{q:query}:{})});
 if(!error&&page>Math.max(1,Math.ceil(count/size)))redirect(pageHref(Math.max(1,Math.ceil(count/size))));
 return <main className={"shell dashboard statements-page "+styles.workbench}><PageHeader iconKey="statements" className={styles.header}><div><h1>Statements</h1><p className="muted">Find uploaded statements and check any that need attention.</p></div><Link className="btn primary" href="/upload">Upload statement</Link></PageHeader>
 <StatementCompleteness/>
 <section className={styles.recordPanel} aria-label="Statement records"><div className={styles.toolbar}><div className="documents-toolbar"><form action="/transactions" className="filters"><input type="hidden" name="tab" value="statements"/><label>Find a statement<input name="q" defaultValue={query} maxLength={200} placeholder="Search filenames"/></label><button className="btn">Search</button>{query&&<Link href="/transactions?tab=statements">Clear</Link>}</form></div><ExportControls/></div>
 {error?<p className="status warn" role="alert">Statements could not load. Refresh to try again.</p>:<div className={styles.statementList}><div className="section-head"><h2>{query?'Search results':'All statements'}</h2><span className="muted">{count} {count===1?'document':'documents'}</span></div>{docs.length?<TableFrame label="Bank statements" className="table-wrap"><table className="table statement-table mobile-card-table"><thead><tr><th scope="col">Statement</th><th scope="col">Status</th><th scope="col" className="numeric">Pages</th><th scope="col">Uploaded</th><th scope="col">Actions</th></tr></thead><tbody>{docs.map(doc=><tr key={doc.id}><td data-label="Statement"><Link href={'/statements/'+doc.id}>{doc.original_filename}</Link></td><td data-label="Status"><span className={'status '+(doc.status==='completed'?'ok':['failed','awaiting_input'].includes(doc.status)?'warn':'')}>{doc.status.replaceAll('_',' ')}</span></td><td data-label="Pages">{doc.page_count??'—'}</td><td data-label="Uploaded">{formatDate(doc.created_at)}</td><td data-label="Actions"><DeleteStatementButton documentId={doc.id} filename={doc.original_filename}/></td></tr>)}</tbody></table></TableFrame>:<p className="muted">{query?'No statements match that filename.':'No statements yet. Upload a PDF, CSV or image to get started.'}</p>}<nav className="pagination" aria-label="Statement pages"><span>Page {page} of {Math.max(1,Math.ceil(count/size))}</span><div>{page>1&&<Link className="btn" href={pageHref(page-1)}>Previous</Link>}{page*size<count&&<Link className="btn" href={pageHref(page+1)}>Next</Link>}</div></nav></div>}</section>
 </main>;
}
