'use client';

import PolicyAcceptance from '@/app/components/PolicyAcceptance';
import PageHeader from '@/app/components/PageHeader';
import {useState} from 'react';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/browser';

export default function SettingsClient({email,emailConfirmed,createdAt,policyAcceptedAt}:{email:string;emailConfirmed:boolean;createdAt:string;policyAcceptedAt?:string}){
 const [password,setPassword]=useState('');
 const [confirm,setConfirm]=useState('');
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const [updating,setUpdating]=useState(false);
 const [signingOut,setSigningOut]=useState(false);

 async function updatePassword(event:React.FormEvent){
  event.preventDefault();
  setError('');setMessage('');
  if(password.length<8){setError('Password must be at least 8 characters.');return}
  if(password!==confirm){setError('Passwords do not match.');return}
  setUpdating(true);
  try{
   const {error}=await createClient().auth.updateUser({password});
   if(error)throw error;
   setPassword('');setConfirm('');setMessage('Password updated successfully.');
  }catch{
   setError('Password could not be updated. Refresh the page and try again.');
  }finally{setUpdating(false)}
 }

 async function signOut(){
  setSigningOut(true);setError('');
  try{
   const {error}=await createClient().auth.signOut({scope:'local'});
   if(error)throw error;
   window.location.assign('/');
  }catch{
   setError('Could not sign out. Please try again.');
   setSigningOut(false);
  }
 }

 function reopenCookieChoices(){
  document.cookie='bankverto_cookie_consent=; Path=/; Max-Age=0; SameSite=Lax';
  window.dispatchEvent(new Event('bankverto:cookie-preferences'));
 }

 const joined=new Date(createdAt).toLocaleDateString('en-IN',{year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Kolkata'});
 return <div className="settings-layout"><div className="settings-content">
  <PageHeader><div><h1>Personal settings</h1><p className="muted">Your personal workspace, account security and privacy preferences.</p></div><Link className="btn" href="/workspaces">All workspaces</Link></PageHeader>
  {error&&<div className="status warn settings-feedback" role="alert">{error}</div>}
  {message&&<div className="status ok settings-feedback" role="status">{message}</div>}
  <section id="billing" className="settings-section"><div className="settings-section-heading"><h2>Your workspace</h2></div><div className="settings-section-body"><div className="settings-row"><div><strong>Personal workspace</strong><p className="muted">Your Personal plan covers your own statements and finances. CA practices have separate settings and allowances.</p></div></div><div className="account-links"><Link className="btn" href="/billing">Billing and usage</Link><Link className="btn primary" href="/billing/upgrade">Upgrade Personal</Link></div></div></section>
  <section id="account" className="settings-section"><div className="settings-section-heading"><h2>Your account</h2></div><div className="settings-section-body"><div className="settings-row"><div><span className="settings-label">Email address</span><strong>{email}</strong></div><span className={'status '+(emailConfirmed?'ok':'warn')}>{emailConfirmed?'Verified':'Verification pending'}</span></div><p className="muted">Member since {joined}. Your sign-in and password apply to all your workspaces.</p><details id="security"><summary>Change password</summary><form onSubmit={updatePassword} className="settings-password-form"><div className="settings-form-grid"><label>New password<input minLength={8} maxLength={128} required type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input minLength={8} maxLength={128} required type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label></div><div className="settings-action-row"><p className="muted">Use at least 8 characters.</p><button className="btn primary" disabled={updating}>{updating?'Updating…':'Update password'}</button></div></form></details></div></section>
  <section id="privacy" className="settings-section"><div className="settings-section-heading"><h2>Privacy and cookies</h2></div><div className="settings-section-body"><button className="btn" type="button" onClick={reopenCookieChoices}>Review cookie choices</button><div className="settings-link-grid"><Link href="/privacy">Privacy policy</Link><Link href="/cookies">Cookie policy</Link><Link href="/terms">Terms</Link><Link href="/refunds">Refunds & cancellation</Link></div><PolicyAcceptance acceptedAt={policyAcceptedAt}/></div></section>
  <section id="session" className="settings-section"><div className="settings-section-heading"><h2>This device</h2></div><div className="settings-section-body"><div className="settings-danger-row"><div><strong>Stay signed in</strong><p className="muted">This browser stays signed in until you sign out or your session is revoked.</p></div><button className="btn" type="button" disabled={signingOut} onClick={signOut}>{signingOut?'Signing out…':'Sign out'}</button></div></div></section>
 </div></div>;
}
