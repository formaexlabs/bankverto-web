"use client";
import {useEffect,useRef,useState} from 'react';

export default function ReportActions({from,to,currency,excel}:{from:string;to:string;currency:string;excel:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 async function download(){
  if(request.current)return;setBusy(true);setError('');
  const controller=new AbortController();request.current=controller;
  try{
   const query=new URLSearchParams({from,to,currency});
   const response=await fetch('/api/export/personal-report?'+query,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(60000)])});
   if(!response.ok){const body=await response.json().catch(()=>null);throw Error(body?.error||'Report download unavailable.');}
   const blob=await response.blob();controller.signal.throwIfAborted();
   const url=URL.createObjectURL(blob);
   const a=document.createElement('a');a.href=url;a.download='bankverto-financial-report.xlsx';document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Report download unavailable.');}
  finally{if(request.current===controller){request.current=null;if(!controller.signal.aborted)setBusy(false);}}
 }
 return <div className="report-actions" aria-busy={busy}><button type="button" className="btn" onClick={()=>window.print()}>Print / Save PDF</button>{excel&&<button className="btn primary" type="button" disabled={busy} onClick={()=>void download()}>{busy?'Preparing…':'Download Excel report'}</button>}{error&&<p role="alert" className="status warn">{error}</p>}</div>;
}
