'use client';
import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import {formatDate} from "@/lib/display-date";
import {Suspense,useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import StatementCompleteness from '../../../components/StatementCompleteness';
import ExportControls from '../../../components/ExportControls';
import DeleteStatementButton from '../../../components/DeleteStatementButton';
import CAWorkspaceSwitcher from '../CAWorkspaceSwitcher';
import styles from './CADocuments.module.css';

type Client={id:string;name:string;status:string;deletion_started_at?:string|null};
type Workspace={workspace_id:string;role:string};
type Doc={id:string;original_filename:string;status:string;page_count:number|null;created_at:string;client_documents?:Array<{client_id:string;ca_clients:Client|null}>};
export default function CADocumentsPage(){return <Suspense fallback={<main className={`page ca-page ${styles.page}`}><p role="status" className="muted">Loading client statements…</p></main>}><CADocuments/></Suspense>;}
function CADocuments(){
 const searchParams=useSearchParams();const queryString=searchParams.toString();const filter=searchParams.get('clientId')||'';
 const [docs,setDocs]=useState<Doc[]>([]),[clients,setClients]=useState<Client[]>([]),[workspace,setWorkspace]=useState<Workspace|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[assigning,setAssigning]=useState('');
 const [refreshKey,setRefreshKey]=useState(0),[message,setMessage]=useState('');
 const manager=workspace?.role==='admin'||workspace?.role==='owner';
 const request=useRef<AbortController|null>(null);
 const [renderedScope,setRenderedScope]=useState(queryString);
 if(renderedScope!==queryString){setRenderedScope(queryString);setLoading(true);setError('');setDocs([]);setClients([]);setWorkspace(null);}
 const loadData=useCallback((externalSignal?:AbortSignal)=>{
 request.current?.abort();const controller=new AbortController();request.current=controller;const signal=externalSignal?AbortSignal.any([externalSignal,controller.signal]):controller.signal;
const params=new URLSearchParams(queryString);
if(filter)params.set('clientId',filter);else params.delete('clientId');
return fetch('/api/ca/documents?'+params,{cache:'no-store',signal}).then(async (response)=>{
const data=await response.json();
if(signal.aborted)return;
if(!response.ok)throw Error(data.error||'Could not load documents.');
if(!Array.isArray(data.documents)||!Array.isArray(data.clients)||!data.workspace?.workspace_id)throw Error('Client statements response was incomplete. Retry.');
setDocs(data.documents);
setWorkspace(data.workspace);
setClients(data.clients||[]);
}).catch(e=>{if(!signal?.aborted)setError(e instanceof Error?e.message:'Could not connect. Try again.')}).finally(()=>{if(!signal?.aborted)setLoading(false)});},[filter,queryString]);
 const load=(...args:Parameters<typeof loadData>)=>{setLoading(true);setError('');setDocs([]);setClients([]);setWorkspace(null);return loadData(...args)};
 useEffect(()=>{const controller=new AbortController();void loadData(controller.signal);return()=>controller.abort()},[loadData]);
 async function assign(documentId:string,clientId:string){
  if(!clientId||!workspace)return;setError('');setAssigning(documentId);
  try{const response=await fetch('/api/ca/documents?workspaceId='+encodeURIComponent(workspace.workspace_id),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({documentId,clientId})});const data=await response.json();if(!response.ok)throw Error(data.error||'Could not share document.');await load()}
  catch(e){setError(e instanceof Error?e.message:'Could not connect. Try again.')}finally{setAssigning('')}
 }
 function selectClient(value:string){
  const url=new URL(window.location.href);if(value)url.searchParams.set('clientId',value);else url.searchParams.delete('clientId');
  window.history.replaceState(window.history.state,'',url);setMessage('');
 }
 const selectedClient=clients.find(c=>c.id===filter);
 const href=(path:string,clientScope=false)=>{const params=new URLSearchParams();if(workspace)params.set('workspaceId',workspace.workspace_id);if(clientScope&&filter)params.set('clientId',filter);return path+(params.size?'?'+params:'')};
 return <main className={`page ca-page ${styles.page}`}><PageHeader iconKey="statements" className={styles.header}><div><h1>Client statements</h1><p className="muted">{selectedClient?"Statements for "+selectedClient.name:"Open a statement, check the transactions and export your records."}</p></div><div className="section-actions"><CAWorkspaceSwitcher/>{manager&&<Link className="btn" href={href('/ca/clients')}>Clients</Link>}{workspace&&!selectedClient?.deletion_started_at&&<Link className="btn primary" href={href('/ca/upload',true)}>Upload statement</Link>}</div></PageHeader>
 {selectedClient?.deletion_started_at&&<p className="status warn">Client deletion is pending. <Link href={href('/ca/clients')}>Return to Clients to resume deletion.</Link></p>}
 <section className={`card document-tools ${styles.toolbar}`}>{manager&&<label>Client<select value={filter||''} onChange={e=>selectClient(e.target.value)}><option value="">All clients</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}{c.status==='archived'?' (archived)':''}</option>)}</select></label>}{workspace&&<ExportControls workspaceId={workspace.workspace_id} clientId={filter||undefined} managerTools={manager}/>}</section>
 {workspace&&<StatementCompleteness key={workspace.workspace_id+filter+refreshKey} workspaceId={workspace.workspace_id} clientId={filter||undefined}/>}
 {message&&<p role="status" className="status ok">{message}</p>}
 {error&&docs.length>0&&<div role="alert" className="status warn">{error}<button className="btn" type="button" onClick={()=>load()}>Reload client statements</button></div>}
 <section className={`card ${styles.records}`} aria-busy={loading}>{loading?<p role="status" className="muted">Loading statements…</p>:error&&docs.length===0?<div className={`empty-state ${styles.errorState}`} role="alert"><h2>Statements unavailable</h2><p className="muted">The selected practice’s statement list could not be verified. Retry loading before relying on this view.</p><p>{error}</p><button className="btn" type="button" onClick={()=>load()}>Reload client statements</button></div>:docs.length===0?<div className="empty-state"><h2>No statements here yet</h2><p className="muted">Upload a bank statement to begin reviewing client records.</p><Link className="btn" href={href('/ca/upload',true)}>Upload statement</Link></div>:<TableFrame label="Client documents" className="table-wrap"><table className={`${styles.documentsTable} document-table mobile-card-table ca-documents-table`}><thead><tr><th scope="col">Statement</th><th scope="col">Status</th><th scope="col" className="numeric">Pages</th><th scope="col">Shared with</th><th scope="col">Uploaded</th>{manager&&<th scope="col">Actions</th>}</tr></thead><tbody>{docs.map(d=><tr key={d.id}><td data-label="Statement"><Link href={'/ca/documents/'+d.id+'?'+new URLSearchParams({workspaceId:workspace?.workspace_id||''})}>{d.original_filename}</Link></td><td data-label="Status"><span className="status">{d.status.replaceAll('_',' ')}</span></td><td data-label="Pages" className="numeric">{d.page_count??'—'}</td><td data-label="Shared with"><div className="client-assignees">{d.client_documents?.map(link=><span key={link.client_id}>{link.ca_clients?.name||'Assigned client'}</span>)}</div>{manager&&<select aria-label={'Share '+d.original_filename+' with a client'} value="" disabled={assigning===d.id} onChange={e=>assign(d.id,e.target.value)}><option value="">{assigning===d.id?'Sharing…':'Add client access'}</option>{clients.filter(c=>c.status==='active'&&!c.deletion_started_at&&!d.client_documents?.some(link=>link.client_id===c.id)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}</td><td data-label="Uploaded">{formatDate(d.created_at)}</td>{manager&&<td data-label="Actions"><DeleteStatementButton documentId={d.id} filename={d.original_filename} workspaceId={workspace?.workspace_id} onDeleted={()=>{setDocs(items=>items.filter(item=>item.id!==d.id));setMessage(d.original_filename+" deleted.");setRefreshKey(key=>key+1)}}/></td>}</tr>)}</tbody></table></TableFrame>}</section>
 </main>
}
