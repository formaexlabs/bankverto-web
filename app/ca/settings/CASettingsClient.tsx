'use client';

import {useState} from 'react';
import Link from 'next/link';
import PageHeader from '@/app/components/PageHeader';
import ConfirmAction from '@/app/components/ConfirmAction';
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
 const href=(path:string)=>path+'?'+new URLSearchParams({workspaceId});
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

 return <div className="settings-layout practice-settings"><div className="settings-content">
  <PageHeader><div><span className="practice-settings-scope">CA workspace · {isOwner?'Owner':'Member'}</span><h1>Practice settings</h1><p className="muted">{savedName} · Changes apply only to this practice.</p></div><Link className="btn" href="/workspaces">All workspaces</Link></PageHeader>
  {error&&<p className="status warn settings-feedback" role="alert">{error}</p>}
  {message&&<p className="status ok settings-feedback" role="status">{message}</p>}
  {pendingDeletion&&<p className="status warn" role="status">Deletion has started. This practice is reserved for cleanup; resume deletion below.</p>}
  <section className="settings-section"><div className="settings-section-heading"><h2>Practice identity</h2><p className="muted">How your team sees this workspace.</p></div><div className="settings-section-body">
   {isOwner?<form className="practice-name-form" onSubmit={rename}><label htmlFor="practice-name">Workspace name<input id="practice-name" name="name" minLength={2} maxLength={100} required value={name} onChange={e=>setName(e.target.value)} disabled={saving||removing||pendingDeletion}/></label><div className="settings-action-row"><p className="muted">Renaming keeps your clients, statements and team in place.</p><button className="btn primary" disabled={saving||removing||pendingDeletion||name.trim()===savedName||name.trim().length<2}>{saving?'Saving…':'Save name'}</button></div></form>:<><strong>{savedName}</strong><p className="muted">Only the workspace owner can rename or delete this practice.</p></>}
  </div></section>
  {canManageBilling&&<><section className="settings-section"><div className="settings-section-heading"><h2>Plan and usage</h2><p className="muted">A separate allowance for this practice.</p></div><div className="settings-section-body"><p className="muted">View this practice’s page allowance, credits and billing history.</p><div className="account-links"><Link className="btn" href={href('/ca/billing')}>Billing and usage</Link><Link className="btn" href={href('/ca/billing/upgrade')}>Upgrade practice</Link></div></div></section>
  <section className="settings-section"><div className="settings-section-heading"><h2>Practice administration</h2><p className="muted">People, reporting and activity.</p></div><div className="settings-section-body"><nav className="settings-admin-links" aria-label="Practice administration"><Link href={href('/ca/team')}>Team and client assignments →</Link><Link href={href('/ca/reports')}>Practice reports →</Link><Link href={href('/ca/audit')}>Activity log →</Link></nav></div></section></>}
  <section className="settings-section"><div className="settings-section-heading"><h2>Account preferences</h2></div><div className="settings-section-body"><p className="muted">Your password, privacy choices and sign-in belong to your account and apply across workspaces.</p><Link className="btn" href="/settings#account">Open account settings</Link></div></section>
  {isOwner&&<section className="settings-section practice-delete-section"><div className="settings-section-heading"><h2>Delete workspace</h2><p className="muted">A permanent action for this practice.</p></div><div className="settings-section-body"><p className="muted">Permanently remove this practice’s clients, statements, source files, exports and team access. Your Personal workspace and other practices stay separate. Billing and audit history are retained.</p><label className="practice-delete-confirm" htmlFor="delete-practice-name"><span>Type <strong>{savedName}</strong> to confirm</span><input id="delete-practice-name" autoComplete="off" value={confirmation} onChange={e=>setConfirmation(e.target.value)} disabled={removing||saving}/></label><ConfirmAction label={pendingDeletion?'Resume deletion':'Delete CA workspace'} title={'Delete '+savedName+'?'} description="This permanently removes the data and files in this practice. You cannot undo this action." confirmLabel="Delete workspace" className="btn practice-delete-button" disabled={confirmation!==savedName||saving} busy={removing} error={error} onConfirm={remove}/></div></section>}
 </div></div>;
}
