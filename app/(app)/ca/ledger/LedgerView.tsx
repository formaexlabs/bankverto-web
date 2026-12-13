"use client";
import ActionIcon from '@/app/components/ActionIcon';
import RowActions from '@/app/components/RowActions';
import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import styles from '@/app/components/WorkspaceDesk.module.css';
import {FormEvent,useCallback,useEffect,useRef,useState} from 'react';
import {createTimeoutSignal} from '@/lib/abort-signal';
import {useSearchParams} from 'next/navigation';
import FeatureAccess from '../../../components/FeatureAccess';
import ConfirmAction from '../../../components/ConfirmAction';
import Link from '../CAWorkspaceLink';
import CAWorkspaceSwitcher from '../CAWorkspaceSwitcher';

type Mapping={id:string;category_id:string;ledger_account:string;tax_code:string|null};
type Category={id:string;name:string};
export default function CALedger(){const query=useSearchParams().toString();return <LedgerLibrary key={query} query={query}/>;}
function LedgerLibrary({query}:{query:string}){
 const suffix=query?'?'+query:'';
 const [restricted,setRestricted]=useState(false),[planRequired,setPlanRequired]=useState(false);
 const [ledgerNames,setLedgerNames]=useState<{name:string;group?:string|null}[]>([]);
 const [items,setItems]=useState<Mapping[]>([]),[cats,setCats]=useState<Category[]>([]);
 const [editing,setEditing]=useState(''),[category,setCategory]=useState(''),[account,setAccount]=useState(''),[tax,setTax]=useState(''),[search,setSearch]=useState('');
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[ready,setReady]=useState(false);
 const accountInput=useRef<HTMLInputElement>(null),request=useRef<AbortController|null>(null),editor=useRef<HTMLDetailsElement>(null);
 const loadData=useCallback(()=>{const controller=new AbortController();
request.current?.abort();
request.current=controller;
const timeout=createTimeoutSignal(30000,controller.signal);
const signal=timeout.signal;
return Promise.all([fetch('/api/ca/ledger'+suffix,{cache:'no-store',signal}),fetch('/api/ca/categories'+suffix,{cache:'no-store',signal})]).then(async ([mappingResponse,categoryResponse])=>{
const [mappingData,categoryData]=await Promise.all([mappingResponse.json().catch(()=>({})),categoryResponse.json().catch(()=>({}))]);
if(controller.signal.aborted)return;
if(mappingResponse.status===403){setRestricted(true);setPlanRequired(mappingData.code==='plan_required');return}
if(!mappingResponse.ok)throw Error(mappingData.error||'Could not load mappings.');
if(!categoryResponse.ok)throw Error(categoryData.error||'Could not load categories.');
if(!Array.isArray(mappingData.mappings)||!Array.isArray(categoryData.categories))throw Error('Mapping library response was incomplete. Retry.');
setRestricted(false);
setReady(true);
setItems(mappingData.mappings||[]);setLedgerNames(Array.isArray(mappingData.ledgers)?mappingData.ledgers:[]);
setCats(categoryData.categories||[]);
}).catch(e=>{if(!controller.signal.aborted){setReady(false);setError(e instanceof Error&&e.name==='TimeoutError'?'The request took too long. Please retry.':e instanceof Error?e.message:'Could not connect. Please retry.')}}).finally(()=>{timeout.cleanup();if(!controller.signal.aborted)setLoading(false)});},[suffix]);
 const load=(...args:Parameters<typeof loadData>)=>{return loadData(...args)};
 useEffect(()=>{void loadData();const refresh=()=>{void loadData()};window.addEventListener('bankverto-tally-profile-saved',refresh);return()=>{request.current?.abort();window.removeEventListener('bankverto-tally-profile-saved',refresh)}},[loadData]);
 function retry(){setReady(false);setLoading(true);setError('');void load()}
 function reset(){setEditing('');setCategory('');setAccount('');setTax('')}
 function edit(mapping:Mapping){if(editor.current)editor.current.open=true;setEditing(mapping.id);setCategory(mapping.category_id);setAccount(mapping.ledger_account);setTax(mapping.tax_code||'');setError('');setMessage('');requestAnimationFrame(()=>{accountInput.current?.focus();accountInput.current?.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})})}
 async function save(event:FormEvent){
  event.preventDefault();if(busy||loading||!ready)return;setBusy('save');setError('');setMessage('');
  try{
   const response=await fetch('/api/ca/ledger'+suffix,{method:editing?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...(editing?{id:editing}:{}),categoryId:category,ledgerAccount:account,taxCode:tax||null}),signal:AbortSignal.timeout(30000)});
   const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Could not save mapping.');
   setItems(current=>editing?current.map(item=>item.id===editing?data.mapping:item):[data.mapping,...current]);
   setMessage(editing?'Mapping updated for future exports.':'Ledger mapping created.');reset();
  }catch(e){setError(e instanceof Error?e.message:'Could not save mapping.')}finally{setBusy('')}
 }
 async function remove(mapping:Mapping){
  if(busy)return false;setBusy(mapping.id);setError('');setMessage('');
  try{
   const params=new URLSearchParams(query);params.set('id',mapping.id);
   const response=await fetch('/api/ca/ledger?'+params,{method:'DELETE',signal:AbortSignal.timeout(30000)});
   const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Could not delete mapping.');
   setItems(current=>current.filter(item=>item.id!==mapping.id));if(editing===mapping.id)reset();setMessage('Mapping deleted. Check the category before your next accounting export.');return true;
  }catch(e){setError(e instanceof Error?e.message:'Could not delete mapping.');return false}finally{setBusy('')}
 }
 const categoryName=(id:string)=>cats.find(item=>item.id===id)?.name||'Unavailable category';
 const visible=items.filter(item=>[categoryName(item.category_id),item.ledger_account,item.tax_code||''].some(value=>value.toLowerCase().includes(search.trim().toLowerCase())));
 const mappedIds=new Set(items.map(item=>item.category_id));
 const unmapped=cats.filter(item=>!mappedIds.has(item.id));
 const available=editing?cats.filter(item=>item.id===category):unmapped;
 function startMapping(id:string){if(busy||!ready)return;setEditing('');setCategory(id);setAccount('');setTax('');setError('');setMessage('');if(editor.current)editor.current.open=true;requestAnimationFrame(()=>{if(editor.current)editor.current.open=true;accountInput.current?.focus();accountInput.current?.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})})}
 return <main className={"page ca-page "+styles.desk}><datalist id="mapping-tally-ledgers">{ledgerNames.map(l=><option key={l.name} value={l.name}>{l.group}</option>)}</datalist><PageHeader iconKey="ledger" className={styles.header}><div><h1>{new URLSearchParams(query).get('clientId')?'Client account mapping':'Account mapping'}</h1><p className="muted">Choose the exact ledger for each transaction category. Client mappings override practice defaults.</p></div><div className="section-actions"><CAWorkspaceSwitcher/><Link className="btn" href="/ca/books?tab=reconciliation">Reconciliation</Link><Link className="btn" href="/ca/documents">Documents</Link></div></PageHeader>
 {loading?<div className="workflow-loading" role="status"><span/><span/><span/><p>Loading your ledger mappings…</p></div>:restricted?<FeatureAccess feature="Ledger mapping" plan="CA Solo" description="Assign accounting ledgers and tax codes to transaction categories before export." planRequired={planRequired}/>:!ready?<section className="card" role="alert"><h2>Ledger mappings unavailable</h2><p className="muted">{error||'The practice mappings and available categories could not be verified.'} No mappings have been changed.</p><button type="button" className="btn" onClick={retry}>Retry loading mappings</button></section>:<>
 {error&&<div role="alert" className="status warn">{error} <button type="button" className="btn small" disabled={Boolean(busy)} onClick={retry}>Reload mappings</button></div>}{message&&<div role="status" className="status ok">{message}</div>}
 <section className="record-summary" aria-label="Category mapping library summary"><div><span>Mapped categories</span><strong className="tabular-nums">{cats.length-unmapped.length}</strong></div><div><span>Unmapped categories</span><strong className="tabular-nums">{unmapped.length}</strong></div><div><span>Saved mappings</span><strong className="tabular-nums">{items.length}</strong></div></section>
 <details className="mapping-coverage"><summary>Review unmapped categories ({unmapped.length})</summary><p className="muted">This is the available category library, not a check of any particular export. Review the export preflight separately.</p>{unmapped.length?<ul>{unmapped.map(item=><li key={item.id}><span>{item.name}</span><button type="button" className="btn small" disabled={Boolean(busy)} onClick={()=>startMapping(item.id)}>Map category</button></li>)}</ul>:<p className="muted">All available categories have mappings.</p>}</details>
 <div className={"rule-library-layout mapping-library "+styles.libraryDesk}>
  <details ref={editor} className="mapping-editor" open={items.length===0||Boolean(editing)}><summary>{editing?'Edit mapping':'Add a mapping'}<ActionIcon name="disclosure"/></summary><section className="card rule-editor"><div className="rule-editor-heading"><p className="muted">One mapping per category. Changes apply to new exports; saved export snapshots keep their original values.</p></div>
   <form className="workflow-form" onSubmit={save} aria-busy={busy==='save'}><fieldset disabled={Boolean(busy)} className="rule-fields">
    <label>Category<select required disabled={Boolean(editing)} value={category} onChange={e=>setCategory(e.target.value)}><option value="">Choose an unmapped category</option>{available.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>{editing&&<span className="field-hint">To map a different category, create a separate mapping.</span>}</label>
    <label>Ledger account<input ref={accountInput} list="mapping-tally-ledgers" required maxLength={200} value={account} onChange={e=>setAccount(e.target.value)} placeholder="Exact account name in your books"/></label>
    <label><span className="label-row">Tax code <span className="muted">Optional</span></span><input maxLength={100} value={tax} onChange={e=>setTax(e.target.value)} placeholder="Code used in your accounting system"/></label>
   </fieldset><div className="rule-editor-actions"><button className="btn primary" disabled={Boolean(busy)||!account.trim()||!category}>{busy==='save'?'Saving…':editing?'Save changes':'Create mapping'}</button>{editing&&<button type="button" className="btn quiet" disabled={Boolean(busy)} onClick={reset}>Cancel edit</button>}</div></form>
  </section></details>
  <section className="card rule-list"><div className="section-head"><div><h2>Saved mappings</h2><p className="muted tabular-nums">{items.length} categories mapped</p></div></div>{items.length>0&&<label>Find a mapping<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Category, ledger account or tax code"/></label>}{items.length>0&&<p className="record-result-count tabular-nums" role="status">{visible.length} of {items.length} mappings shown</p>}
   {items.length===0?<div className="empty-state"><h3>Start with a category you recognise.</h3><p className="muted">Choose its accounting ledger and optional tax code. Unmapped categories remain visible for review during export.</p></div>:visible.length===0?<p role="status" className="muted">No mappings match “{search}”. <button type="button" className="btn small" onClick={()=>setSearch('')}>Clear search</button></p>:<TableFrame label="Ledger mappings" className="table-wrap"><table className="mobile-card-table ca-ledger-table"><thead><tr><th scope="col">Category</th><th scope="col">Ledger account</th><th scope="col">Tax code</th><th scope="col">Actions</th></tr></thead><tbody>{visible.map(item=><tr key={item.id}><td data-label="Category">{categoryName(item.category_id)}</td><td data-label="Ledger account">{item.ledger_account}</td><td data-label="Tax code" className="tabular-nums">{item.tax_code||'—'}</td><td data-label="Actions"><div className="row-actions"><button type="button" className="btn small" disabled={Boolean(busy)} onClick={()=>edit(item)}>Edit</button><RowActions><ConfirmAction label="Delete" title="Delete this ledger mapping?" description="Future exports will use their fallback or show this category as unmapped. Review the accounting export check before downloading. Previously saved export snapshots keep their original values." confirmLabel="Delete mapping" busy={busy===item.id} disabled={Boolean(busy&&busy!==item.id)} error={error} onConfirm={()=>remove(item)}/></RowActions></div></td></tr>)}</tbody></table></TableFrame>}
  </section>
 </div></>}
 </main>;
}
