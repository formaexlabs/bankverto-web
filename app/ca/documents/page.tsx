'use client';
import {formatDate} from "@/lib/display-date";
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import AppNav from '../../components/AppNav';
import StatementCompleteness from '../../components/StatementCompleteness';
import ExportControls from '../../components/ExportControls';
import DeleteStatementButton from '../../components/DeleteStatementButton';
import CAWorkspaceSwitcher from '../CAWorkspaceSwitcher';

type Client={id:string;name:string;status:string};
type Workspace={workspace_id:string;role:string};
type Doc={id:string;original_filename:string;status:string;page_count:number|null;created_at:string;client_documents?:Array<{client_id:string;ca_clients:Client|null}>};
export default function CADocumentsPage(){
 const [docs,setDocs]=useState<Doc[]>([]),[clients,setClients]=useState<Client[]>([]),[workspace,setWorkspace]=useState<Workspace|null>(null),[filter,setFilter]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true),[assigning,setAssigning]=useState('');
 const manager=workspace?.role==='admin'||workspace?.role==='owner';
 const load=useCallback(async(signal?:AbortSignal)=>{
  setLoading(true);setError('');
  const params=new URLSearchParams(window.location.search);if(filter)params.set('clientId',filter);
  try{
   const response=await fetch('/api/ca/documents?'+params,{cache:'no-store',signal});const data=await response.json();
   if(!response.ok)throw Error(data.error||'Could not load documents.');
   setDocs(data.documents||[]);setWorkspace(data.workspace);
   if(['admin','owner'].includes(data.workspace?.role)){
    const cr=await fetch('/api/ca/clients?workspaceId='+encodeURIComponent(data.workspace.workspace_id),{cache:'no-store',signal});const cd=await cr.json();
    if(!cr.ok)throw Error(cd.error||'Could not load client assignments.');setClients(cd.clients||[]);
   }
  }catch(e){if(!signal?.aborted)setError(e instanceof Error?e.message:'Could not connect. Try again.')}finally{if(!signal?.aborted)setLoading(false)}
 },[filter]);
 useEffect(()=>{const controller=new AbortController();void load(controller.signal);return()=>controller.abort()},[load]);
 async function assign(documentId:string,clientId:string){
  if(!clientId||!workspace)return;setError('');setAssigning(documentId);
  try{const response=await fetch('/api/ca/documents?workspaceId='+encodeURIComponent(workspace.workspace_id),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({documentId,clientId})});const data=await response.json();if(!response.ok)throw Error(data.error||'Could not share document.');await load()}
  catch(e){setError(e instanceof Error?e.message:'Could not connect. Try again.')}finally{setAssigning('')}
 }
 const href=(path:string)=>workspace?path+'?workspaceId='+encodeURIComponent(workspace.workspace_id):path;
 return <main className="page ca-page"><AppNav/><div className="section-head"><div><h1>Client documents</h1><p className="muted">Open a statement to review its transactions and source evidence.</p></div><div className="section-actions"><CAWorkspaceSwitcher/>{manager&&<Link className="btn" href={href('/ca/clients')}>Clients</Link>}<Link className="btn primary" href={href('/ca/upload')}>Upload statement</Link></div></div>
 <section className="card document-tools">{manager&&<label>Client<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All clients</option>{clients.filter(c=>c.status==='active').map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}{workspace&&<ExportControls workspaceId={workspace.workspace_id} clientId={filter||undefined}/>}</section>
 {workspace&&<StatementCompleteness key={workspace.workspace_id+filter} workspaceId={workspace.workspace_id} clientId={filter||undefined}/>}
 {error&&<div role="alert" className="status warn">{error}<button className="btn" onClick={()=>load()}>Try again</button></div>}
 <section className="card" aria-busy={loading}>{loading?<p role="status" className="muted">Loading statements…</p>:!error&&docs.length===0?<div className="empty-state"><h2>No statements here yet</h2><p className="muted">Upload a bank statement to begin reviewing client records.</p><Link className="btn" href={href('/ca/upload')}>Upload statement</Link></div>:<div className="table-wrap"><table className="document-table mobile-card-table ca-documents-table"><thead><tr><th scope="col">Statement</th><th scope="col">Status</th><th scope="col">Pages</th><th scope="col">Shared with</th><th scope="col">Uploaded</th>{manager&&<th scope="col">Actions</th>}</tr></thead><tbody>{docs.map(d=><tr key={d.id}><td data-label="Statement"><Link href={'/ca/documents/'+d.id+'?'+new URLSearchParams({workspaceId:workspace?.workspace_id||''})}>{d.original_filename}</Link></td><td data-label="Status"><span className="status">{d.status.replaceAll('_',' ')}</span></td><td data-label="Pages">{d.page_count??'—'}</td><td data-label="Shared with"><div className="client-assignees">{d.client_documents?.map(link=><span key={link.client_id}>{link.ca_clients?.name||'Assigned client'}</span>)}</div>{manager&&<select aria-label={'Share '+d.original_filename+' with a client'} value="" disabled={assigning===d.id} onChange={e=>assign(d.id,e.target.value)}><option value="">{assigning===d.id?'Sharing…':'Add client access'}</option>{clients.filter(c=>c.status==='active'&&!d.client_documents?.some(link=>link.client_id===c.id)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}</td><td data-label="Uploaded">{formatDate(d.created_at)}</td>{manager&&<td data-label="Actions"><DeleteStatementButton documentId={d.id} filename={d.original_filename} onDeleted={()=>load()}/></td>}</tr>)}</tbody></table></div>}</section>
 </main>
}
