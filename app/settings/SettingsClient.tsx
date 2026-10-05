'use client';

import {useState} from 'react';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/browser';

export default function SettingsClient({email,emailConfirmed,createdAt}:{email:string;emailConfirmed:boolean;createdAt:string}){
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

 const joined=new Date(createdAt).toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'});

 return <div className="settings-layout">
  <aside className="settings-nav" aria-label="Settings sections">
   <span className="eyebrow">SETTINGS</span>
   <a href="#account">Account</a>
   <a href="#security">Security</a>
   <a href="#privacy">Privacy & cookies</a>
   <a href="#billing">Billing</a>
   <a href="#session">Session</a>
  </aside>

  <div className="settings-content">
   <header className="settings-heading">
    <div><span className="eyebrow">Account settings</span><h1>Settings</h1><p className="muted">Manage your account, cookie choices, billing and sign-in on this device.</p></div>
   </header>

   {error&&<div className="status warn settings-feedback" role="alert">{error}</div>}
   {message&&<div className="status ok settings-feedback" role="status">{message}</div>}

   <section id="account" className="settings-section">
    <div className="settings-section-copy"><span className="settings-index">01</span><div><h2>Account</h2><p>Your account details and sign-in status.</p></div></div>
    <div className="settings-panel">
     <div className="settings-row"><div><span className="settings-label">Email address</span><strong>{email}</strong></div><span className={'status '+(emailConfirmed?'ok':'warn')}>{emailConfirmed?'Verified':'Verification pending'}</span></div>
     <div className="settings-row"><div><span className="settings-label">Member since</span><strong>{joined}</strong></div></div>
     <div className="settings-row"><div><span className="settings-label">Workspace access</span><p className="muted">Your account can access a personal workspace and separate CA practices.</p></div><Link className="btn" href="/workspaces">Manage workspaces</Link></div>
    </div>
   </section>

   <section id="security" className="settings-section">
    <div className="settings-section-copy"><span className="settings-index">02</span><div><h2>Security</h2><p>Change the password used to access your account.</p></div></div>
    <div className="settings-panel">
     <form onSubmit={updatePassword} className="settings-password-form">
      <div className="settings-form-grid">
       <label>New password<input minLength={8} maxLength={128} required type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
       <label>Confirm password<input minLength={8} maxLength={128} required type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>
      </div>
      <div className="settings-action-row"><p className="muted">Use at least 8 characters and avoid reusing a password from another service.</p><button className="btn primary" disabled={updating}>{updating?'Updating…':'Update password'}</button></div>
     </form>
    </div>
   </section>

   <section id="privacy" className="settings-section">
    <div className="settings-section-copy"><span className="settings-index">03</span><div><h2>Privacy & cookies</h2><p>Check how we use browser storage and your financial records.</p></div></div>
    <div className="settings-panel">
     <div className="settings-row"><div><span className="settings-label">Cookie choices</span><p className="muted">Open your cookie choices again at any time.</p></div><button className="btn" type="button" onClick={reopenCookieChoices}>Review cookie choices</button></div>
     <div className="settings-link-grid"><Link href="/privacy">Privacy Policy <span>↗</span></Link><Link href="/cookies">Cookie Policy <span>↗</span></Link><Link href="/terms">Terms & Conditions <span>↗</span></Link><Link href="/support">Privacy & support requests <span>↗</span></Link></div>
    </div>
   </section>

   <section id="billing" className="settings-section">
    <div className="settings-section-copy"><span className="settings-index">04</span><div><h2>Billing</h2><p>Review current access, usage, and available subscription plans.</p></div></div>
    <div className="settings-panel settings-row"><div><span className="settings-label">Plans & usage</span><p className="muted">Check your allowance or change your plan from Billing.</p></div><div className="account-links"><Link className="btn" href="/billing">Open billing</Link><Link className="btn" href="/billing/upgrade">Compare plans</Link></div></div>
   </section>

   <section id="session" className="settings-section">
    <div className="settings-section-copy"><span className="settings-index">05</span><div><h2>Session</h2><p>Control this browser session.</p></div></div>
    <div className="settings-panel">
     <div className="settings-row"><div><span className="settings-label">Stay signed in</span><p className="muted">This browser stays signed in until you sign out or your session is revoked. Bankverto refreshes the session automatically.</p></div><span className="status ok">Active</span></div>
     <div className="settings-danger-row"><div><strong>Sign out of this device</strong><p className="muted">Ends the local Bankverto session on this browser.</p></div><button className="btn" type="button" disabled={signingOut} onClick={signOut}>{signingOut?'Signing out…':'Sign out'}</button></div>
    </div>
   </section>
  </div>
 </div>;
}

