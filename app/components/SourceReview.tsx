'use client';
import {useEffect,useState} from 'react';

export type SourceSelection={page:number|null;row:number|null;narration:string;name:string};
export default function SourceReview({documentId,workspaceId,selection,onClose}:{documentId:string;workspaceId?:string;selection:SourceSelection;onClose:()=>void}){
  const [source,setSource]=useState<{url:string;mime:string;filename:string}|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/documents/'+documentId+'/source'+(workspaceId?'?workspaceId='+encodeURIComponent(workspaceId):''),{signal:controller.signal,cache:'no-store'})
      .then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.error||'Source unavailable.');setSource(b);setError('');})
      .catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Source unavailable.');});
    return()=>controller.abort();
  },[documentId,workspaceId,retry]);
  return <aside className='source-review' aria-label='Statement source'>
    <div className='section-head'><h3>Source statement</h3><button type='button' className='btn small quiet' onClick={onClose}>Close source</button></div>
    <p><strong>{selection.name}</strong></p><p className='muted'>{selection.page?`Page ${selection.page}`:'Page reference unavailable'}{selection.row?` · Source row ${selection.row}`:''}</p>
    <blockquote className='source-narration'>{selection.narration||'Original narration unavailable.'}</blockquote>
    {error?<p role='alert'>{error} <button type='button' className='btn small' onClick={()=>setRetry(n=>n+1)}>Retry source</button></p>:!source?<p role='status'>Opening source…</p>:<>
      {source.mime==='application/pdf'?<iframe title={`Source statement, page ${selection.page||1}`} src={source.url+'#page='+(selection.page||1)} referrerPolicy='no-referrer'/>:source.mime?.startsWith('image/')?<img src={source.url} alt='Original statement scan' referrerPolicy='no-referrer'/>:<p className='muted'>Download the original file to inspect its rows.</p>}
      <div className='source-actions'><a className='btn small' href={source.url} target='_blank' rel='noopener noreferrer' referrerPolicy='no-referrer'>Open source in a new tab</a><button type='button' className='btn small quiet' onClick={()=>setRetry(n=>n+1)}>Refresh source link</button></div>
      <p className='field-hint'>The link expires after two minutes. On phones, open the source in a new tab if the preview is unavailable.</p>
    </>}
  </aside>;
}
