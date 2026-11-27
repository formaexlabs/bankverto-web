'use client';
import {useEffect,useRef,useState} from 'react';
import Image from 'next/image';
import {verifiedLocalSource} from '@/lib/local-source-review';
import {UPLOAD_SESSION_ENDED} from '@/lib/upload-resume';

export default function LocalStatementSource({sourceSha256,page}:{sourceSha256:string;page:number|null}){
 const [source,setSource]=useState<{url:string;mime:string}|null>(null);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const generation=useRef(0),url=useRef('');
 function release(){generation.current++;if(url.current)URL.revokeObjectURL(url.current);url.current='';}
 useEffect(()=>{
  const clear=()=>{release();setSource(null);setError('');setBusy(false);};
  window.addEventListener(UPLOAD_SESSION_ENDED,clear);
  return()=>{release();window.removeEventListener(UPLOAD_SESSION_ENDED,clear);};
 },[]);
 async function select(file:File){
  release();setSource(null);setError('');setBusy(true);
  const current=generation.current;
  try{
   const verified=await verifiedLocalSource(file,sourceSha256);
   if(current!==generation.current)return;
   url.current=URL.createObjectURL(verified);setSource({url:url.current,mime:verified.type});
  }catch(reason){if(current===generation.current)setError(reason instanceof Error?reason.message:'Local preview unavailable.');}
  finally{if(current===generation.current)setBusy(false);}
 }
 return <section className="full-source-review">
  <h4>Compare your original locally</h4>
  <p className="muted">Choose the exact original PDF or image. It is checked and displayed in this browser only, never uploaded or saved by this tool.</p>
  <label>Original statement <input type="file" accept=".pdf,.png,.jpg,.jpeg" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void select(file);}}/></label>
  {busy&&<p role="status">Checking original source…</p>}
  {error&&<p role="alert" className="status warn">{error}</p>}
  {source&&<>
    {source.mime==='application/pdf'?<iframe title={'Verified original PDF, page '+(page||1)} src={source.url+'#page='+(page||1)} sandbox="" referrerPolicy="no-referrer"/>:<Image src={source.url} alt="Verified original statement" unoptimized width={1800} height={1200} style={{width:'100%',height:'auto'}}/>}
    <div className="source-actions"><a className="btn small" href={source.url+(source.mime==='application/pdf'?'#page='+(page||1):'')} target="_blank" rel="noopener noreferrer">Open verified local copy</a><button className="btn small quiet" type="button" onClick={()=>{release();setSource(null);}}>Remove local copy</button></div>
  </>}
 </section>;
}
