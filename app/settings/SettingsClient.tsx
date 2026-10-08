'use client';

import PageHeader from '@/app/components/PageHeader';
import {useState} from 'react';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/browser';

export default function SettingsClient({email,emailConfirmed,createdAt,workspaceId,workspaceName,canManageBilling=true}:{email:string;emailConfirmed:boolean;createdAt:string;workspaceId?:string;workspaceName?:string;canManageBilling?:boolean}){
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

 const joined=new Date(createdAt).toLocaleDateString('en-IN',{year:'numeric',month:'long',day:'numeric'});
 const ca=Boolean(workspaceId),scope=workspaceName||'Personal workspace';
 const href=(path:string)=>ca?path+'?'+new URLSearchParams({workspaceId:workspaceId!}):path;
 return <div className="settings-layout"><div className="settings-content">
  <PageHeader><div><h1>{ca?'Practice settings':'Settings'}</h1><p className="muted">{scope} · Manage this workspace and your account.</p></div></PageHeader>
  {error&&<div className="status warn settings-feedback" role="alert">{error}</div>}
  {message&&<div className="status ok settings-feedback" role="status">{message}</div>}
  <section id="billing" className="settings-section"><div className="settings-section-heading"><h2>{ca?'This practice':'Your workspace'}</h2></div><div className="settings-section-body"><div className="settings-row"><div><strong>{scope}</strong><p className="muted">{ca?'This practice has its own plan, billing and client records.':'Your Personal plan covers your own statements and finances.'}</p></div></div>{canManageBilling&&<div className="account-links"><Link className="btn" href={href(ca?'/ca/billing':'/billing')}>Billing and usage</Link><Link className="btn primary" href={href(ca?'/ca/billing/upgrade':'/billing/upgrade')}>{ca?'Upgrade practice':'Upgrade Personal'}</Link></div>}</div></section>
  {ca&&canManageBilling&&<section className="settings-section"><div className="settings-section-heading"><h2>Practice administration</h2></div><div className="settings-section-body"><nav className="settings-admin-links" aria-label="Practice administration"><Link href={href('/ca/team')}>Team and client assignments →</Link><Link href={href('/ca/reports')}>Practice reports →</Link><Link href={href('/ca/audit')}>Activity log →</Link></nav></div></section>}
  <section id="account" className="settings-section"><div className="settings-section-heading"><h2>Your account</h2></div><div className="settings-section-body"><div className="settings-row"><div><span className="settings-label">Email address</span><strong>{email}</strong></div><span className={'status '+(emailConfirmed?'ok':'warn')}>{emailConfirmed?'Verified':'Verification pending'}</span></div><p className="muted">Member since {joined}. Your sign-in and password apply to all your workspaces.</p><details id="security"><summary>Change password</summary><form onSubmit={updatePassword} className="settings-password-form"><div className="settings-form-grid"><label>New password<input minLength={8} maxLength={128} required type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input minLength={8} maxLength={128} required type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label></div><div className="settings-action-row"><p className="muted">Use at least 8 characters.</p><button className="btn primary" disabled={updating}>{updating?'Updating…':'Update password'}</button></div></form></details></div></section>
  <section id="privacy" className="settings-section"><div className="settings-section-heading"><h2>Privacy and cookies</h2></div><div className="settings-section-body"><button className="btn" type="button" onClick={reopenCookieChoices}>Review cookie choices</button><div className="settings-link-grid"><Link href="/privacy">Privacy policy</Link><Link href="/cookies">Cookie policy</Link><Link href="/terms">Terms</Link></div></div></section>
  <section id="session" className="settings-section"><div className="settings-section-heading"><h2>This device</h2></div><div className="settings-section-body"><div className="settings-danger-row"><div><strong>Stay signed in</strong><p className="muted">This browser stays signed in until you sign out or your session is revoked.</p></div><button className="btn" type="button" disabled={signingOut} onClick={signOut}>{signingOut?'Signing out…':'Sign out'}</button></div></div></section>
 </div></div>;
}
