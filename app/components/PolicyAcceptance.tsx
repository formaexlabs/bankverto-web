'use client';
import {useState} from 'react';
import Link from 'next/link';
import {TERMS_VERSION,PRIVACY_VERSION} from '@/lib/legal-policy';
import {formatDateTime} from '@/lib/display-date';
export default function PolicyAcceptance({acceptedAt}:{acceptedAt?:string}){
 const [saved,setSaved]=useState(acceptedAt||''),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function accept(){if(!checked||busy)return;setBusy(true);setError('');try{
  const r=await fetch('/api/legal/accept',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({acceptTerms:checked,confirmAdult:checked,termsVersion:TERMS_VERSION,privacyVersion:PRIVACY_VERSION})});
  const d=await r.json();if(!r.ok)throw Error(d.error||'Acceptance could not save.');setSaved(d.acceptedAt);
 }catch(e){setError(e instanceof Error?e.message:'Acceptance could not save.')}finally{setBusy(false)}}
 return <div className="policy-acceptance"><h3>Current policies</h3>{saved?<p role="status">Policy version {TERMS_VERSION} accepted on {formatDateTime(saved)}.</p>:<><p>Our terms and privacy notice were clarified on 11 October 2026. Review the current information before recording your acceptance.</p><label className="consent-field"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/><span>I accept the <Link href="/terms" target="_blank">current Terms</Link>, have read the <Link href="/privacy" target="_blank">Privacy Policy</Link>, and confirm I am at least 18 years old.</span></label><button className="btn" type="button" disabled={!checked||busy} onClick={()=>void accept()}>{busy?'Saving…':'Record policy acceptance'}</button></>}{error&&<p role="alert" className="status warn">{error}</p>}</div>;
}
