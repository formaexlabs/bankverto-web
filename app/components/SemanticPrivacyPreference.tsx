'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {ACCOUNT_SEMANTIC_NOTICE_VERSION} from '@/lib/legal-policy';

export default function SemanticPrivacyPreference(){
 const [ready,setReady]=useState(false),[available,setAvailable]=useState(false),[enabled,setEnabled]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState('');
 useEffect(()=>{
  const controller=new AbortController();
  fetch('/api/legal/semantic-preference',{cache:'no-store',signal:controller.signal}).then(async r=>{
   if(!r.ok)throw Error('Preference could not load.');
   const data=await r.json();setEnabled(data.enabled===true);setAvailable(data.available===true);setReady(true);
  }).catch(()=>{if(!controller.signal.aborted)setError('Preference could not load. Refresh to try again.');});
  return()=>controller.abort();
 },[]);
 async function save(){
  if(!ready||busy)return;
  setBusy(true);setError('');setSaved('');
  try{
   const r=await fetch('/api/legal/semantic-preference',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({enabled,noticeVersion:ACCOUNT_SEMANTIC_NOTICE_VERSION}),signal:AbortSignal.timeout(20000)});
   const d=await r.json();if(!r.ok)throw Error(d.error||'Preference could not save.');
   setEnabled(d.enabled===true);setSaved(d.enabled?'Enhanced AI is enabled for new uploads.':'Enhanced AI is off. Pending expanded processing is no longer authorized.');
  }catch(e){setError(e instanceof Error?e.message:'Preference could not save.')}finally{setBusy(false)}
 }
 return <div id="privacy-preferences" className="settings-row"><div>
  <strong>Enhanced AI transaction naming and categorization</strong>
  <p className="muted">Optional account-wide preference for future uploads. Cloudflare Workers AI receives minimized narrations and debit/credit direction; personal information can remain. Enable for client records only when authorized. <Link href="/privacy#statement-processing">Privacy details</Link>.</p>
  <label className="consent-field"><input type="checkbox" checked={enabled} disabled={!ready||busy||(!available&&!enabled)} onChange={e=>{setEnabled(e.target.checked);setSaved('')}}/><span>Enable enhanced AI for future uploads</span></label>
  {!available&&ready&&<p className="muted">Enhanced AI is currently unavailable. You can still turn off prior consent.</p>}
  <p className="muted">To withdraw previous optional consent, save with this option unchecked. Previously saved suggestions are not deleted.</p>
  <button type="button" className="btn" disabled={!ready||busy||(enabled&&!available)} onClick={()=>void save()}>{busy?'Saving…':'Save privacy preference'}</button>
  {error&&<p className="status warn" role="alert">{error}</p>}{saved&&<p className="status ok" role="status">{saved}</p>}
 </div></div>;
}
