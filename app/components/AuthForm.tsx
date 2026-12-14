'use client';
import ActionIcon from '@/app/components/ActionIcon';

import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {motion} from 'framer-motion';
import {MECHANICAL_EASE} from '@/lib/motion';
import {TERMS_VERSION,PRIVACY_VERSION} from '@/lib/legal-policy';
import {DISPOSABLE_EMAIL_ERROR,isDisposableEmail} from '@/lib/disposable-email';
import {createClient} from '@/lib/supabase/browser';
import Brand from './Brand';
import {FileText,ScanLine,FileDown,Mail} from 'lucide-react';
import {safeReturnTo} from '@/lib/navigation';

export default function AuthForm({mode,next,linkError}:{mode:'login'|'signup';next?:string;linkError?:string}){
 const signup=mode==='signup';
 const destination=safeReturnTo(next);
 const authHref=(path:string)=>destination==='/workspaces'?path:`${path}?next=${encodeURIComponent(destination)}`;
 const linkErrors:Record<string,string>={'invalid-link':'This email link is incomplete. Open the full link from your latest Bankverto email.','expired-link':'This email link has expired or was already used. Sign in if you have verified your email, or request a new link.','verification-unavailable':'Email verification is temporarily unavailable. Try the link again shortly.','session-replaced':'Your previous session ended because this account was opened on another device. Sign in below to continue on this device.'};
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[adult,setAdult]=useState(false),[accepted,setAccepted]=useState(false),[visible,setVisible]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(linkErrors[linkError||'']||''),[message,setMessage]=useState('');
 const [deviceConflict,setDeviceConflict]=useState(false);
 const [verificationEmail,setVerificationEmail]=useState<string|null>(null);
 const [confirmationEmail,setConfirmationEmail]=useState<string|null>(null);
 const [resendAt,setResendAt]=useState(0),[remaining,setRemaining]=useState(0);
 const confirmationHeading=useRef<HTMLHeadingElement>(null);
 const emailInput=useRef<HTMLInputElement>(null);
 const restoreEmailFocus=useRef(false);
 useEffect(()=>{
  if(confirmationEmail){window.scrollTo({top:0,behavior:'instant'});confirmationHeading.current?.focus({preventScroll:true})}
  else if(restoreEmailFocus.current){restoreEmailFocus.current=false;emailInput.current?.focus()}
 },[confirmationEmail]);
 useEffect(()=>{
  if(!resendAt)return;
  const update=()=>setRemaining(Math.max(0,Math.ceil((resendAt-Date.now())/1000)));
  update();const timer=window.setInterval(update,1000);
  return()=>window.clearInterval(timer);
 },[resendAt]);
 const cooldown=useCallback((seconds:unknown=60)=>{const wait=typeof seconds==='number'&&Number.isFinite(seconds)?Math.max(1,Math.min(3600,Math.ceil(seconds))):60;setRemaining(wait);setResendAt(Date.now()+wait*1000)},[]);
 async function resend(){
  if(busy||remaining>0)return;setBusy(true);setError('');setMessage('');
  try{
   const response=await fetch('/api/auth/resend',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),body:JSON.stringify({email})});
   const result=await response.json();
   if(response.status===429)cooldown(Number(response.headers.get('Retry-After')||60));
   if(!response.ok)throw Error(result.error||'Verification email could not be requested.');
   setConfirmationEmail(email.trim());setPassword('');cooldown(result.retryAfter);setMessage(result.message);
  }catch(e){setError(e instanceof Error?e.message:'Could not connect. Please try again.')}finally{setBusy(false)}
 }
 async function submit(event:React.FormEvent){
  event.preventDefault();if(busy)return;setBusy(true);setError('');setMessage('');
  try{
   if(signup){
    if(isDisposableEmail(email.trim())){throw new Error(DISPOSABLE_EMAIL_ERROR);}
    const response=await fetch('/api/auth/signup',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),body:JSON.stringify({email,password,acceptTerms:accepted,confirmAdult:adult,termsVersion:TERMS_VERSION,privacyVersion:PRIVACY_VERSION})});
    const result=await response.json();if(!response.ok)throw new Error(result.error||'Account creation failed.');
    if(result.signedIn){
     await fetch('/api/auth/device-lock',{method:'POST',credentials:'same-origin'}).catch(()=>undefined);
     window.location.assign(destination);return;
    }setPassword('');setConfirmationEmail(email.trim());cooldown(result.retryAfter);
   }else{
    const {error}=await createClient().auth.signInWithPassword({email:email.trim(),password});
    if(error?.code==='email_not_confirmed'){
     setVerificationEmail(email.trim());
     setError('This email address has not been verified yet. Request a new verification email to continue.');
     return;
    }
    if(error)throw new Error('We could not sign you in. Check your email and password.');
    const lockRes=await fetch('/api/auth/device-lock',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({checkConflict:true})}).catch(()=>null);
    if(lockRes?.status===409){
     setDeviceConflict(true);
     setError('');
     setMessage('');
     return;
    }
    window.location.assign(destination);return;
   }
  }catch(e){setError(e instanceof Error?e.message:'Could not connect. Please try again.')}finally{setBusy(false)}
 }
 async function confirmDeviceTransfer(){
  if(busy)return;
  setBusy(true);setError('');
  try{
   const res=await fetch('/api/auth/device-lock',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({force:true})});
   if(!res.ok)throw new Error('Could not transfer your active session. Please try again.');
   window.location.assign(destination);
  }catch(e){
   setError(e instanceof Error?e.message:'Could not transfer your active session. Please try again.');
   setBusy(false);
  }
 }
 async function cancelDeviceTransfer(){
  if(busy)return;
  setBusy(true);
  await createClient().auth.signOut({scope:'local'}).catch(()=>undefined);
  setDeviceConflict(false);
  setPassword('');
  setError('');
  setBusy(false);
 }
 return <div className="auth-shell auth-rebuilt">
  <motion.section initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{duration:0.45,ease:MECHANICAL_EASE}} className="auth-aside"><Brand className="auth-brand"/><div className="auth-story"><p className="auth-story-kicker">FROM STATEMENT TO RECORD</p><h2>Your statements.<br/>A clearer view.</h2><p>Import your bank records, check the details and export what you need.</p><div className="auth-ledger-art" aria-hidden="true"><div><FileText size={24}/><span>Import</span><b>Start with your statement</b></div><div><ScanLine size={24}/><span>Review</span><b>Check names, dates and amounts</b></div><div><FileDown size={24}/><span>Export</span><b>Take your records with you</b></div></div></div><p className="auth-aside-foot">Personal finance &amp; accounting workspaces</p></motion.section>
  <motion.section initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{duration:0.45,delay:0.08,ease:MECHANICAL_EASE}} className="auth-form"><div className="auth-card"><div className="auth-mobile-header"><Brand className="auth-brand"/></div>{confirmationEmail?<section className="auth-confirmation" aria-labelledby="confirmation-heading">
   <span className="auth-confirmation-mark" aria-hidden="true"><Mail size={28} strokeWidth={1.5}/></span>
   <p className="auth-confirmation-kicker">One more step</p>
   <h1 id="confirmation-heading" ref={confirmationHeading} tabIndex={-1}>Check your inbox</h1>
   <p>A confirmation email has been requested for <strong className="auth-confirmation-email">{confirmationEmail}</strong></p>
   <ol className="auth-confirmation-steps"><li><strong>Find the email</strong><span>Look in your inbox, spam or junk folder.</span></li><li><strong>Confirm your address</strong><span>Open the latest Bankverto email and follow the verification link.</span></li><li><strong>Return to Bankverto</strong><span>Continue to your workspace after verification.</span></li></ol>
   <div className="auth-confirmation-actions">
    <button type="button" className="btn primary" disabled={busy||remaining>0} onClick={()=>void resend()}>{busy?'Sending…':remaining>0?`Resend email in ${remaining}s`:'Resend confirmation email'}</button>
    <p className="field-hint">Use the latest confirmation email. A successful resend replaces the earlier link.</p>
    {error&&<p role="alert" className="status warn">{error}</p>}{message&&<p role="status" className="status ok">{message}</p>}
    <Link className="btn" href={authHref('/login')} onClick={()=>{setConfirmationEmail(null);setError('');setMessage('')}}>Back to sign in</Link>
    <button type="button" className="auth-change-email" disabled={busy} onClick={()=>{restoreEmailFocus.current=true;setConfirmationEmail(null);setError('');setMessage('')}}>Use a different email address</button>
   </div>
  </section>:deviceConflict?<section className="auth-confirmation" aria-labelledby="device-handoff-heading">
   <p className="auth-confirmation-kicker">Session handoff</p>
   <h1 id="device-handoff-heading">Active session on another device</h1>
   <p>Your account is currently signed in on another device. Bankverto allows 1 active session at a time to protect your financial statements.</p>
   {error&&<p role="alert" className="status warn">{error}</p>}
   <div className="auth-confirmation-actions" style={{display:'flex',flexDirection:'column',gap:10,marginTop:16}}>
    <button type="button" className="btn primary" style={{borderRadius:12,minHeight:44}} disabled={busy} onClick={()=>void confirmDeviceTransfer()}>{busy?'Transferring session…':'Continue on this device & sign out previous session'}</button>
    <button type="button" className="btn" style={{borderRadius:12,minHeight:44}} disabled={busy} onClick={()=>void cancelDeviceTransfer()}>Cancel</button>
   </div>
  </section>:<><nav className="auth-tabs" aria-label="Account access"><Link href={authHref("/login")} aria-current={!signup?'page':undefined}>Sign in</Link><Link href={authHref("/signup")} aria-current={signup?'page':undefined}>Create account</Link></nav><h1>{signup?'Create your account':'Sign in'}</h1><p className="muted">{signup?(destination.startsWith('/workspaces/new')?'Create your account, then set up your CA practice.':'Create your account for Personal Finance and CA workspaces.'):'Sign in to continue working with your statements.'}</p>
  <form method="post" onSubmit={submit} className="auth-fields" aria-busy={busy}><label htmlFor="email">Email address<input ref={emailInput} id="email" name="email" required type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>{setEmail(e.target.value);setVerificationEmail(null)}} disabled={busy}/></label><label htmlFor="password">Password<div className="password-field"><input id="password" name="password" required type={visible?'text':'password'} autoComplete={signup?'new-password':'current-password'} minLength={signup?8:undefined} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} disabled={busy} aria-describedby={signup?'password-hint':undefined}/><button type="button" onClick={()=>setVisible(v=>!v)} aria-label={visible?'Hide password':'Show password'} aria-pressed={visible} aria-controls="password"><ActionIcon name={visible?'hidden':'visible'}/>{visible?'Hide':'Show'}</button></div></label>{signup?<><p id="password-hint" className="field-hint">Use at least 8 characters. A unique passphrase works well.</p><label className="consent-field"><input type="checkbox" required checked={accepted} onChange={e=>setAccepted(e.target.checked)} disabled={busy}/><span>I accept the <Link href="/terms" target="_blank">Terms &amp; software licence</Link> and have read the <Link href="/privacy" target="_blank">Privacy Policy</Link>.</span></label><label className="consent-field"><input type="checkbox" required checked={adult} onChange={e=>setAdult(e.target.checked)} disabled={busy}/><span>I am at least 18 years old and can enter into this agreement.</span></label></>:<Link className="auth-forgot" href="/forgot-password">Forgot password?</Link>}
  {error&&<p role="alert" className="status warn">{error}</p>}{message&&<p role="status" className="status ok">{message}</p>}<button className="btn primary" type="submit" disabled={busy||signup&&(!accepted||!adult)}>{busy?(signup?'Creating account…':'Signing in…'):(signup?'Create free account':'Sign in')}<span aria-hidden="true"><ActionIcon name="external"/></span></button></form>
  {!signup&&verificationEmail&&verificationEmail.toLowerCase()===email.trim().toLowerCase()&&<button type="button" className="btn auth-resend" disabled={busy||remaining>0} onClick={()=>void resend()}>{remaining>0?`Resend email in ${remaining}s`:'Resend verification email'}</button>}</>}
  <footer className="auth-legal"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/privacy#cookies">Cookies</Link></footer></div></motion.section>
 </div>;
}
