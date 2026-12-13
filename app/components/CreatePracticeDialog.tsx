'use client';
import {useEffect,useId,useRef,useState} from 'react';
import CreateWorkspace from '../(app)/workspaces/CreateWorkspace';
import styles from './CreatePracticeDialog.module.css';

export default function CreatePracticeDialog({onClose}:{onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),headingRef=useRef<HTMLHeadingElement>(null),restoreFocus=useRef<HTMLElement|null>(null),heading=useId();
 const [busy,setBusy]=useState(false);
 useEffect(()=>{
  const element=dialog.current;
  if(!element)return;
  restoreFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
  if(!element.open)element.showModal();
  requestAnimationFrame(()=>headingRef.current?.focus());
  return()=>{
   if(element.open)element.close();
   const trigger=restoreFocus.current;
   restoreFocus.current=null;
   if(trigger?.isConnected&&trigger.getClientRects().length)requestAnimationFrame(()=>trigger.focus());
   else requestAnimationFrame(()=>document.querySelector<HTMLElement>('.mobile-menu-button')?.focus());
  };
 },[]);
 useEffect(()=>{
  const onKeyDown=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){
    event.preventDefault();
    if(!busy)onClose();
   }
  };
  window.addEventListener('keydown',onKeyDown);
  return()=>window.removeEventListener('keydown',onKeyDown);
 },[busy,onClose]);
 return <dialog ref={dialog} className={styles.dialog} aria-labelledby={heading} onCancel={event=>{event.preventDefault();if(!busy)onClose()}} onClick={event=>{
  if(event.target!==event.currentTarget||busy)return;
  const box=event.currentTarget.getBoundingClientRect();
  if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)onClose();
 }}>
  <header><h2 ref={headingRef} id={heading} tabIndex={-1}>Create a CA practice</h2><button type="button" className="btn" disabled={busy} onClick={onClose} aria-label="Close create practice">Close</button></header>
  <p className="muted">Give the new workspace a name. Existing workspaces and records remain separate.</p>
  <CreateWorkspace onBusyChange={setBusy} onCreated={onClose}/>
 </dialog>;
}
