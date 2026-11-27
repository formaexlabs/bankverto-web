'use client';
import {useEffect,useId,useRef,useState} from 'react';
import CreateWorkspace from '../(app)/workspaces/CreateWorkspace';
import styles from './CreatePracticeDialog.module.css';

export default function CreatePracticeDialog({onClose}:{onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),heading=useId();
 const [busy,setBusy]=useState(false);
 useEffect(()=>{
  const element=dialog.current,trigger=document.activeElement instanceof HTMLElement?document.activeElement:null;
  if(!element)return;
  element.showModal();
  return()=>{element.close();if(trigger?.isConnected&&trigger.getClientRects().length)trigger.focus();else document.querySelector<HTMLElement>('.mobile-menu-button')?.focus()};
 },[]);
 return <dialog ref={dialog} className={styles.dialog} aria-labelledby={heading} onCancel={event=>{event.preventDefault();if(!busy)onClose()}}>
  <header><h2 id={heading}>Create a CA practice</h2><button type="button" className="btn" disabled={busy} onClick={onClose} aria-label="Close create practice">Close</button></header>
  <p className="muted">Give the new workspace a name. Existing workspaces and records remain separate.</p>
  <CreateWorkspace onBusyChange={setBusy} onCreated={onClose}/>
 </dialog>;
}
