'use client';
import {useEffect,useRef,useState} from 'react';
import {ANONYMOUS_PREVIEW_MAX_BYTES,ANONYMOUS_PREVIEW_MIMES,ANONYMOUS_PREVIEW_NOTICE,type AnonymousPreviewResult,type PreviewMime} from '@/lib/anonymous-preview-contract';
import styles from '../Preview.module.css';

export default function PreviewUpload(){
 const [file,setFile]=useState<File|null>(null),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[attempted,setAttempted]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<AnonymousPreviewResult|null>(null);
 const request=useRef<AbortController|null>(null),input=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  const clear=()=>{request.current?.abort();setFile(null);setResult(null);setConfirmed(false);if(input.current)input.current.value='';};
  const restored=(event:PageTransitionEvent)=>{if(event.persisted)window.location.replace('/try-converter')};
  window.addEventListener('pageshow',restored);
  window.addEventListener('pagehide',clear);
  return()=>{window.removeEventListener('pagehide',clear);window.removeEventListener('pageshow',restored);request.current?.abort()};
 },[]);
 async function convert(){
  if(!file||busy||attempted||request.current||!confirmed)return;
  if(!ANONYMOUS_PREVIEW_MIMES.includes(file.type as PreviewMime)||file.size<1||file.size>ANONYMOUS_PREVIEW_MAX_BYTES){setError('Choose a PDF, JPEG or PNG no larger than 3 MB.');return;}
  const controller=new AbortController();request.current=controller;setBusy(true);setAttempted(true);setError('');setResult(null);
  try{
   const response=await fetch('/try-converter/upload/convert',{method:'POST',credentials:'same-origin',headers:{'Content-Type':file.type,'x-preview-notice':ANONYMOUS_PREVIEW_NOTICE},body:file,cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(195_000)])});
   const payload=await response.json();controller.signal.throwIfAborted();
   if(!response.ok)throw Error(typeof payload.error==='string'?payload.error:'Preview could not be completed.');
   setResult(payload);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Preview could not be completed.')}
  finally{if(request.current===controller){request.current=null;setBusy(false);setFile(null);if(input.current)input.current.value=''}}
 }
 return <>
  <form className={styles.panel} onSubmit={e=>{e.preventDefault();void convert()}}>
   <label htmlFor="preview-file">Statement file</label><input id="preview-file" ref={input} type="file" accept={ANONYMOUS_PREVIEW_MIMES.join(',')} disabled={busy||attempted} required onChange={e=>{setFile(e.target.files?.[0]||null);setConfirmed(false);setError('')}}/>
   <label><input type="checkbox" checked={confirmed} disabled={busy||attempted} onChange={e=>setConfirmed(e.target.checked)} required/>I confirm this selected file is authorized for the AI processing described above.</label>
   <button type="submit" className="btn primary" disabled={!file||!confirmed||busy||attempted}>{busy?'Reading statement…':'Read statement'}</button>
   {busy&&<><p role="status">Reading up to five pages. This can take several minutes.</p><button className="btn" type="button" onClick={()=>{request.current?.abort();setError('Preview cancelled. The reservation cannot be reused.')}}>Cancel</button></>}
   {error&&<p role="alert" className="status warn">{error}</p>}
   {attempted&&!busy&&<p>For a new trial, return to verification. Failed or cancelled attempts also consume the limited allowance.</p>}
  </form>
  {result&&<section aria-label="AI reading result">
   <h2>Review the AI-read transaction rows</h2><p role="status">{result.rows.length} rows from {result.pages} {result.pages===1?'page':'pages'}.{result.truncated?' Limited to the first 250 rows.':''} Verify every field against your original. A dash means the AI did not return that value.</p>
   <div className={styles.output} tabIndex={0} role="region" aria-label="Scrollable preview table"><table><thead><tr><th scope="col">Page</th><th scope="col">Date</th><th scope="col">Original narration</th><th scope="col">Signed amount</th><th scope="col">Balance</th><th scope="col">Currency</th></tr></thead><tbody>{result.rows.map((row,i)=><tr key={i}><td>{row.page}</td><td>{row.date??'—'}</td><td>{row.narration??'—'}</td><td>{row.amount??'—'}</td><td>{row.balance??'—'}</td><td>{row.currency??'—'}</td></tr>)}</tbody></table></div>
   <p>Results are temporary. Closing or clearing this page removes them from your view.</p><button type="button" className="btn" onClick={()=>setResult(null)}>Clear preview results</button>
  </section>}
 </>
}
