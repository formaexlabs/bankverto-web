'use client';
import {clearUploadResumeState} from '@/lib/upload-resume';
import {useRouter} from 'next/navigation';

import PageHeader from '@/app/components/PageHeader';
import styles from '@/app/components/WorkspaceDesk.module.css';
import {useState} from 'react';
import {createClient} from '@/lib/supabase/browser';
import Link from 'next/link';
import SemanticPrivacyPreference from '@/app/components/SemanticPrivacyPreference';

export default function SettingsClient({email,emailConfirmed,createdAt}:{email:string;emailConfirmed:boolean;createdAt:string;}){
 const router=useRouter();
 const [password,setPassword]=useState('');
 const [confirm,setConfirm]=useState('');
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const [updating,setUpdating]=useState(false);
 const [signingOut,setSigningOut]=useState(false);
 const [globalSignOutPending,setGlobalSignOutPending]=useState(false);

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

 async function signOut(scope:'local'|'global'){
  clearUploadResumeState();
  setSigningOut(true);setError('');
  try{
   const {error}=await createClient().auth.signOut({scope});
   if(error)throw error;
   router.replace('/');router.refresh();
  }catch{
   setError('Could not sign out. Please try again.');
   setSigningOut(false);
  }
 }

 const joined=new Date(createdAt).toLocaleDateString('en-IN',{year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Kolkata'});
 return <div className={"settings-layout "+styles.desk+" "+styles.settingsDesk}><div className="settings-content">
  <PageHeader iconKey="settings" className={styles.header}><div><h1>Personal settings</h1><p className="muted">Manage your account, plan, and signed-in devices.</p></div></PageHeader>
  {error&&<div className="status warn settings-feedback" role="alert">{error}</div>}
  {message&&<div className="status ok settings-feedback" role="status">{message}</div>}
  <div className="settings-panel-grid"><nav className="settings-jump-nav" aria-label="Settings sections"><a href="#account">Account</a><a href="#billing">Plan and payments</a><a href="#support">Help and privacy</a><a href="#session">Sign-in and sessions</a></nav><div className="settings-section-stack">
  <section id="account" className="settings-section"><div className="settings-section-heading"><h2>Your account</h2></div><div className="settings-section-body"><div className="settings-row"><div><span className="settings-label">Email address</span><strong>{email}</strong></div><span className={'status '+(emailConfirmed?'ok':'warn')}>{emailConfirmed?'Verified':'Verification pending'}</span></div><p className="muted">Member since {joined}.</p><details id="security"><summary>Change password</summary><form onSubmit={updatePassword} className="settings-password-form" aria-busy={updating}><div className="settings-form-grid"><label>New password<input minLength={8} maxLength={128} required type="password" autoComplete="new-password" value={password} disabled={updating||signingOut} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input minLength={8} maxLength={128} required type="password" autoComplete="new-password" value={confirm} disabled={updating||signingOut} aria-invalid={Boolean(confirm&&password!==confirm)} aria-describedby="password-confirm-feedback" onChange={e=>setConfirm(e.target.value)}/></label></div><div className="settings-action-row"><p id="password-confirm-feedback" className="muted" role="status" aria-live="polite">{confirm&&password!==confirm?'Passwords do not match.':'Enter the same password in both fields.'}</p><button className="btn primary" disabled={updating||signingOut||password.length<8||password!==confirm}>{updating?'Updating…':'Update password'}</button></div></form></details></div></section>
  <section id="billing" className="settings-section"><div className="settings-section-heading"><h2>Plan and payments</h2></div><div className="settings-section-body"><div className="settings-danger-row"><div><strong>Billing &amp; usage</strong><p className="muted">View your allowance, subscription and payment history.</p></div><div className="settings-link-actions"><Link className="btn" href="/settings?tab=billing">Billing and usage</Link><Link className="btn primary" href="/settings?tab=billing&billingView=plans">Compare Personal plans</Link></div></div></div></section>
  <section id="support" className="settings-section"><div className="settings-section-heading"><h2>Help and privacy</h2></div><div className="settings-section-body"><SemanticPrivacyPreference /><p><Link href="/privacy#privacy-preferences">Privacy Policy and processing choices</Link></p><p className="muted">Get help or request changes to your data.</p><div className="settings-action-row"><Link className="btn" href="/settings?tab=support">Help &amp; privacy requests</Link></div></div></section>
  <section id="session" className="settings-section"><div className="settings-section-heading"><h2>Sign-in and sessions</h2></div><div className="settings-section-body"><div className="settings-danger-row"><div><strong>Signed-in session</strong><p className="muted">Sign out of this device.</p></div><button className="btn" type="button" disabled={signingOut||updating} onClick={()=>void signOut('local')}>{signingOut?'Signing out…':'Sign out'}</button></div>
  <div className="settings-danger-row"><div><strong>All devices</strong><p className="muted">Sign out everywhere, including this device, if a device is lost or shared. Other devices may remain signed in until their current session expires.</p></div>
   {globalSignOutPending?
    <div className="settings-action-row"><button className="btn" type="button" disabled={signingOut||updating} onClick={()=>setGlobalSignOutPending(false)}>Cancel</button><button className="btn primary" type="button" disabled={signingOut||updating} onClick={()=>void signOut('global')}>{signingOut?'Signing out…':'Confirm sign out everywhere'}</button></div>:
    <button className="btn" type="button" disabled={signingOut||updating} onClick={()=>setGlobalSignOutPending(true)}>Sign out on all devices</button>}
  </div></div></section>
 </div></div></div></div>;
}
