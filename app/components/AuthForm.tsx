'use client';
import ActionIcon from '@/app/components/ActionIcon';

import {useState} from 'react';
import Link from 'next/link';
import {TERMS_VERSION,PRIVACY_VERSION} from '@/lib/legal-policy';
import {createClient} from '@/lib/supabase/browser';
import Brand from './Brand';
import {FileText,ScanLine,FileDown} from 'lucide-react';
import {safeReturnTo} from '@/lib/navigation';

export default function AuthForm({mode,next,linkError}:{mode:'login'|'signup';next?:string;linkError?:string}){
 const signup=mode==='signup';
 const destination=safeReturnTo(next);
 const authHref=(path:string)=>destination==='/workspaces'?path:`${path}?next=${encodeURIComponent(destination)}`;
 const linkErrors:Record<string,string>={'invalid-link':'This email link is incomplete. Open the full link from your latest Bankverto email.','expired-link':'This email link has expired or was already used. Sign in if you have verified your email, or request a new link.','verification-unavailable':'Email verification is temporarily unavailable. Try the link again shortly.'};
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[accepted,setAccepted]=useState(false),[adult,setAdult]=useState(false),[visible,setVisible]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(linkErrors[linkError||'']||''),[message,setMessage]=useState('');
 async function resend(){
  if(busy)return;setBusy(true);setError('');setMessage('');
  try{
   const response=await fetch('/api/auth/resend',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),body:JSON.stringify({email})});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Verification email could not be requested.');
   setMessage(result.message);
  }catch(e){setError(e instanceof Error?e.message:'Could not connect. Please try again.')}finally{setBusy(false)}
 }
 async function submit(event:React.FormEvent){
  event.preventDefault();if(busy)return;setBusy(true);setError('');setMessage('');
  try{
   if(signup){
    const response=await fetch('/api/auth/signup',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),body:JSON.stringify({email,password,acceptTerms:accepted,confirmAdult:adult,termsVersion:TERMS_VERSION,privacyVersion:PRIVACY_VERSION})});
    const result=await response.json();if(!response.ok)throw new Error(result.error||'Account creation failed.');
    if(result.signedIn){window.location.assign(destination);return}setMessage(result.message);
   }else{
    const {error}=await createClient().auth.signInWithPassword({email:email.trim(),password});
    if(error)throw new Error('We could not sign you in. Check your email and password, and verify your email if you have just joined.');
    window.location.assign(destination);return;
   }
  }catch(e){setError(e instanceof Error?e.message:'Could not connect. Please try again.')}finally{setBusy(false)}
 }
 return <main className="auth-shell auth-rebuilt">
  <section className="auth-aside"><Brand className="auth-brand"/><div className="auth-story"><h2>Your statements.<br/>A clearer view.</h2><p>One workspace from original statements to checked records.</p><div className="auth-ledger-art" aria-hidden="true"><div><FileText size={24}/><span>Import</span><b>Start with your statement</b></div><div><ScanLine size={24}/><span>Review</span><b>Check names, dates and amounts</b></div><div><FileDown size={24}/><span>Export</span><b>Take your records with you</b></div></div></div><p className="auth-aside-foot">Personal finance & accounting workspaces</p></section>
  <section className="auth-form"><div className="auth-card"><nav className="auth-tabs" aria-label="Account access"><Link href={authHref("/login")} aria-current={!signup?'page':undefined}>Sign in</Link><Link href={authHref("/signup")} aria-current={signup?'page':undefined}>Create account</Link></nav><h1>{signup?'Create your account':'Sign in'}</h1><p className="muted">{signup?(destination.startsWith('/workspaces/new')?'Create your account, then set up your CA practice.':'Create your account for Personal Finance and CA workspaces.'):'Sign in to continue working with your statements.'}</p>
  <form onSubmit={submit} className="auth-fields" aria-busy={busy}><label htmlFor="email">Email address<input id="email" name="email" required type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} disabled={busy}/></label><label htmlFor="password">Password<div className="password-field"><input id="password" name="password" required type={visible?'text':'password'} autoComplete={signup?'new-password':'current-password'} minLength={signup?8:undefined} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} disabled={busy} aria-describedby={signup?'password-hint':undefined}/><button type="button" onClick={()=>setVisible(v=>!v)} aria-label={visible?'Hide password':'Show password'} aria-pressed={visible} aria-controls="password"><ActionIcon name={visible?'hidden':'visible'}/>{visible?'Hide':'Show'}</button></div></label>{signup?<><p id="password-hint" className="field-hint">Use at least 8 characters. A unique passphrase works well.</p><label className="consent-field"><input type="checkbox" required checked={accepted} onChange={e=>setAccepted(e.target.checked)}/><span>I accept the <Link href="/terms" target="_blank">Terms & software licence</Link> and have read the <Link href="/privacy" target="_blank">Privacy Policy</Link>.</span></label><label className="consent-field"><input type="checkbox" required checked={adult} onChange={e=>setAdult(e.target.checked)}/><span>I am at least 18 years old and can enter into this agreement.</span></label></>:<Link className="auth-forgot" href="/forgot-password">Forgot password?</Link>}
  {error&&<p role="alert" className="status warn">{error}</p>}{message&&<p role="status" className="status ok">{message}</p>}<button className="btn primary" type="submit" disabled={busy||signup&&(!accepted||!adult)}>{busy?(signup?'Creating account…':'Signing in…'):(signup?'Create free account':'Sign in')}<span aria-hidden="true"><ActionIcon name="external"/></span></button></form>
  {(!signup||message)&&<button type="button" className="btn auth-resend" disabled={busy||!email.trim()} onClick={()=>void resend()}>Resend verification email</button>}
  <footer className="auth-legal"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/cookies">Cookies</Link></footer></div></section>
 </main>;
}
