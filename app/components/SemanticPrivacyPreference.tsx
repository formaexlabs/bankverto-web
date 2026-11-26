'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {ACCOUNT_SEMANTIC_NOTICE_VERSION} from '@/lib/legal-policy';

type Preference={status:'loading'|'signed-out'|'error'}|{status:'ready';enabled:boolean;available:boolean};

export default function SemanticPrivacyPreference(){
 const [preference,setPreference]=useState<Preference>({status:'loading'});
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState('');
 useEffect(()=>{
  const controller=new AbortController();
  fetch('/api/legal/semantic-preference',{cache:'no-store',signal:controller.signal}).then(async r=>{
   if(r.status===401){setPreference({status:'signed-out'});return}
   if(!r.ok)throw Error('Preference could not load.');
   const data=await r.json();
   if(!controller.signal.aborted)setPreference({status:'ready',enabled:data.enabled===true,available:data.available===true});
  }).catch(()=>{if(!controller.signal.aborted)setPreference({status:'error'});});
  return()=>controller.abort();
 },[]);
 async function save(nextEnabled:boolean){
  if(preference.status!=='ready'||busy||(nextEnabled&&!preference.available))return;
  setBusy(true);setError('');setSaved('');
  try{
   const r=await fetch('/api/legal/semantic-preference',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({enabled:nextEnabled,noticeVersion:ACCOUNT_SEMANTIC_NOTICE_VERSION}),signal:AbortSignal.timeout(20000)});
   if(r.status===401){setPreference({status:'signed-out'});return}
   const d=await r.json();if(!r.ok)throw Error(d.error||'Preference could not save.');
   setPreference({status:'ready',enabled:d.enabled===true,available:d.available===true});
   setSaved(d.enabled?'Enhanced AI is enabled for new uploads.':'Consent withdrawn. New expanded processing and pending persistence are no longer authorized.');
  }catch(e){setError(e instanceof Error?e.message:'Preference could not save.')}finally{setBusy(false)}
 }
 return <div className="policy-semantic-choice" aria-busy={busy||preference.status==='loading'}>
  {preference.status==='loading'?<p role="status">Checking your privacy choice…</p>:preference.status==='signed-out'?<p><Link href="/login?next=%2Fprivacy%23privacy-preferences">Sign in</Link> to review or change your account’s enhanced AI choice.</p>:preference.status==='error'?<p role="alert">Your preference could not load. Refresh this page to try again.</p>:preference.status==='ready'?<>
   <p><strong>Account choice: {preference.enabled?'Enhanced AI allowed':'Standard processing only'}</strong></p>
   {!preference.available&&<p className="muted">Enhanced AI is currently unavailable. Any previous consent can still be withdrawn.</p>}
   {(preference.enabled||preference.available)&&<button type="button" className="btn" disabled={busy} onClick={()=>void save(!preference.enabled)}>{busy?'Saving…':preference.enabled?'Withdraw enhanced AI consent':'Allow enhanced AI for future uploads'}</button>}
   {error&&<p className="status warn" role="alert">{error}</p>}{saved&&<p className="status ok" role="status">{saved}</p>}
  </>:null}
 </div>;
}
