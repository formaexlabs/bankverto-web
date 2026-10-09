'use client';

import {useEffect,useState} from 'react';
import Link from 'next/link';

const COOKIE_NAME='bankverto_cookie_consent';
const MAX_AGE=180*24*60*60;

function readChoice(){
 if(typeof document==='undefined')return '';
 const match=document.cookie.match(new RegExp('(?:^|; )'+COOKIE_NAME+'=([^;]*)'));
 try{const value=match?decodeURIComponent(match[1]):'';return value==='all'||value==='essential'?value:''}catch{return ''}
}

function saveChoice(value:'all'|'essential'){
 const secure=window.location.protocol==='https:'?'; Secure':'';
 document.cookie=`${COOKIE_NAME}=${value}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure}`;
}

export default function CookieConsent(){
 const [open,setOpen]=useState(false);
 useEffect(()=>{
  setOpen(!readChoice());
  const reopen=()=>setOpen(true);
  window.addEventListener('bankverto:cookie-preferences',reopen);
  return()=>window.removeEventListener('bankverto:cookie-preferences',reopen);
 },[]);
 if(!open)return null;
 const choose=(value:'all'|'essential')=>{saveChoice(value);setOpen(false)};
 return <aside className="cookie-consent" role="dialog" aria-live="polite" aria-labelledby="cookie-choice-title">
  <div>
   <h2 id="cookie-choice-title">Your cookie choices</h2>
   <p>We use essential cookies for sign-in and workspace selection. No advertising or audience-analytics cookies are in use. <Link href="/cookies">Cookie Policy</Link>.</p>
  </div>
  <div className="cookie-consent-actions">
   <button className="btn" type="button" onClick={()=>choose('essential')}>Essential only</button>
   <button className="btn primary" type="button" onClick={()=>choose('all')}>Accept cookies</button>
  </div>
 </aside>;
}
