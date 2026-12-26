'use client';

import {useState} from 'react';
import Link from 'next/link';
import PageHeader from '@/app/components/PageHeader';
import styles from '@/app/components/WorkspaceDesk.module.css';
import pageStyles from './CASettings.module.css';
import InlineConfirm from '@/app/components/InlineConfirm';
import {ThemeSegmentedControl} from '@/app/components/ThemeToggle';
import {workspaceCookieValue} from '@/lib/ca-workspace-request';

export default function CASettingsClient({workspaceId,workspaceName,isOwner,canManageBilling,deleting=false,saved=false}:{workspaceId:string;workspaceName:string;isOwner:boolean;canManageBilling:boolean;deleting?:boolean;saved?:boolean}){
 const [name,setName]=useState(workspaceName);
 const [savedName,setSavedName]=useState(workspaceName);
 const [confirmation,setConfirmation]=useState('');
 const [message,setMessage]=useState(saved?'Workspace name saved.':'');
 const [error,setError]=useState('');
 const [saving,setSaving]=useState(false);
 const [removing,setRemoving]=useState(false);
 const [pendingDeletion,setPendingDeletion]=useState(deleting);
 const href=(path:string)=>path+(path.includes('?')?'&':'?')+new URLSearchParams({workspaceId});
 const endpoint='/api/ca/workspaces/'+encodeURIComponent(workspaceId);

 async function rename(event:React.FormEvent){
  event.preventDefault();setMessage('');setError('');setSaving(true);
  try{
   const response=await fetch(endpoint,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:name.trim()})});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Could not rename this practice. Please retry.');
   // Reload the same explicit workspace so the navigation and all selectors
   // pick up the saved name; never fall back to another practice.
   setSavedName(result.name);setName(result.name);setMessage('Workspace name saved.');
   window.location.assign(href('/ca/settings')+'&saved=1');
  }catch(e){setError(e instanceof Error?e.message:'Could not rename this practice. Please retry.')}finally{setSaving(false)}
 }

 async function remove(){
  setMessage('');setError('');setRemoving(true);
  try{
   let remaining=Infinity;
   // Small server batches keep cleanup retryable; one confirmation finishes
   // the entire practice, even when it contains more than five statements.
   while(true){
    const response=await fetch(endpoint,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmation:savedName})});
    const result=await response.json();
    if(result.pending)setPendingDeletion(true);
    if(!response.ok)throw Error(result.error||'Could not delete this practice. Please retry.');
    setPendingDeletion(true);
    if(result.deleted)break;
    if(typeof result.remaining!=='number'||result.remaining>=remaining)throw Error('Cleanup could not advance. Retry deletion to finish.');
    remaining=result.remaining;setMessage('Removing practice data… '+remaining+' items remaining.');
   }
   if(workspaceCookieValue(document.cookie)===workspaceId)document.cookie='bankverto_ca_workspace=; Path=/; Max-Age=0; SameSite=Lax; Secure';
   window.location.assign(new URL('/workspaces',window.location.origin).href);
  }catch(e){setError(e instanceof Error?e.message:'Could not delete this practice. Please retry.');return false}finally{setRemoving(false)}
 }

 return <div className={"settings-layout settings-page practice-settings "+pageStyles.page+" "+styles.desk+" "+styles.settingsDesk}><div className="settings-content">
  <PageHeader iconKey="settings" className={styles.header}><div><h1>CA workspace settings</h1><p className="muted practice-settings-identity">{savedName}</p></div></PageHeader>
  {error&&<p className={"status warn settings-feedback "+pageStyles.feedback} role="alert">{error}</p>}
  {message&&<p className={"status ok settings-feedback "+pageStyles.feedback} role="status">{message}</p>}
  {pendingDeletion&&<p className={"status warn "+pageStyles.feedback} role="status">Deletion has started. This practice is reserved for cleanup; resume deletion below.</p>}
  <div className="settings-panel-grid"><nav className="settings-jump-nav" aria-label="Settings sections"><a href="#practice">Workspace details</a><a href="#appearance">Appearance</a><a href="#workspaces">Workspaces</a>{canManageBilling&&<a href="#billing">Plan and payments</a>}<a href="#sign-in">Sign-in settings</a><a href="#privacy">Privacy</a>{isOwner&&<a href="#delete-workspace">Delete workspace</a>}</nav><div className="settings-section-stack">
  <section id="practice" className="settings-section"><div className="settings-section-heading"><h2>Workspace details</h2></div><div className="settings-section-body">
   {isOwner?<form className="practice-name-form" onSubmit={rename} aria-busy={saving}><label htmlFor="practice-name">Workspace name<input id="practice-name" name="name" minLength={2} maxLength={100} required value={name} onChange={e=>setName(e.target.value)} disabled={saving||removing||pendingDeletion}/></label><div className="settings-action-row">{name!==savedName&&<button type="button" className="btn quiet" disabled={saving||removing||pendingDeletion} onClick={()=>setName(savedName)}>Discard changes</button>}<button className="btn primary" disabled={saving||removing||pendingDeletion||name.trim()===savedName||name.trim().length<2}>{saving?'Saving…':'Save name'}</button></div></form>:<><strong>{savedName}</strong><p className="muted">Only the workspace owner can rename or delete this practice.</p></>}
  </div></section>
  <section id="appearance" className="settings-section"><div className="settings-section-heading"><h2>Appearance</h2></div><div className="settings-section-body"><p className="muted">Choose how Bankverto looks across public and workspace views. System follows your device setting automatically.</p><ThemeSegmentedControl layoutId="ca-settings-theme-thumb"/></div></section>
  <section id="workspaces" className="settings-section"><div className="settings-section-heading"><h2>Workspaces</h2></div><div className="settings-section-body"><div className="settings-danger-row"><div><strong>Quick switch</strong><p className="muted">Switch between CA practices or return to all workspaces.</p></div><div className="settings-link-actions"><Link className="btn" href="/workspaces?choose=1">All workspaces</Link></div></div></div></section>
  {canManageBilling&&<section id="billing" className="settings-section"><div className="settings-section-heading"><h2>Plan and payments</h2></div><div className="settings-section-body"><div className="settings-danger-row"><div><strong>Practice billing</strong><p className="muted">Check allowances, payments and subscription details for this practice.</p></div><div className="settings-link-actions"><Link className="btn" href={href('/ca/settings?tab=billing')}>Billing and usage</Link><Link className="btn primary" href={href('/ca/settings?tab=billing&billingView=plans')}>Compare CA plans</Link></div></div></div></section>}
  <section id="sign-in" className="settings-section"><div className="settings-section-heading"><h2>Sign-in settings</h2></div><div className="settings-section-body"><p className="muted">Password and account security are managed separately from this practice.</p><Link className="btn" href="/settings#account">Account settings</Link></div></section>
  <section id="privacy" className="settings-section"><div className="settings-section-heading"><h2>Privacy &amp; policies</h2></div><div className="settings-section-body"><div className="settings-link-actions"><Link className="btn" href={href('/ca/settings?tab=support')}>Support</Link><Link className="btn quiet" href="/privacy#privacy-preferences">Privacy</Link><Link className="btn quiet" href="/terms">Terms</Link><Link className="btn quiet" href="/security">Security</Link></div></div></section>
  {isOwner&&<section id="delete-workspace" className="settings-section practice-delete-section"><div className="settings-section-heading"><h2>Delete workspace</h2><p className="muted">A permanent action for this practice.</p></div><div className="settings-section-body"><p className="muted">Permanently remove this practice’s clients, statements, source files, exports and team access. Your Personal workspace and other practices stay separate. Billing and audit history are retained.</p><label className="practice-delete-confirm" htmlFor="delete-practice-name"><span>Type <strong>{savedName}</strong> to confirm</span><input id="delete-practice-name" autoComplete="off" value={confirmation} onChange={e=>setConfirmation(e.target.value)} disabled={removing||saving}/></label><InlineConfirm keepLabel="Keep workspace" label={pendingDeletion?'Resume deletion':'Delete CA workspace'} title={'Delete '+savedName+'?'} description="This permanently removes the data and files in this practice. You cannot undo this action." confirmLabel="Delete workspace" className="btn practice-delete-button" disabled={confirmation!==savedName||saving} busy={removing} error={error} onConfirm={remove}/></div></section>}
 </div></div></div></div>;
}
