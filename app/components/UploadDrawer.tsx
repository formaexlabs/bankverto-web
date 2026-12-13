'use client';
import {useEffect,useId,useRef,useState} from 'react';
import dynamic from 'next/dynamic';
import styles from './UploadDrawer.module.css';
const Upload=dynamic(()=>import('../(app)/upload/UploadClient'),{loading:()=> <p role="status">Loading uploader…</p>});
export default function UploadDrawer({ca,workspace,selectedClient,selectedAccount,clients,onClose}:{ca:boolean;workspace:string;selectedClient:string;selectedAccount?:string;clients:{id:string;name:string}[];onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),restore=useRef<HTMLElement|null>(null),heading=useRef<HTMLHeadingElement>(null),id=useId();
 const [client,setClient]=useState(selectedClient),[busy,setBusy]=useState(false);
 useEffect(()=>{
  const element=dialog.current;
  if(!element)return;
  restore.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
  if(!element.open)element.showModal();
  requestAnimationFrame(()=>heading.current?.focus());
  return()=>{
   if(element.open)element.close();
   const target=restore.current;
   restore.current=null;
   if(target?.isConnected&&target.getClientRects().length)requestAnimationFrame(()=>target.focus());
   else requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.mobile-menu-button')?.focus());
  };
 },[]);
 useEffect(()=>{
  const onKeyDown=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){
    e.preventDefault();
    if(!busy)onClose();
   }
  };
  window.addEventListener('keydown',onKeyDown);
  return()=>window.removeEventListener('keydown',onKeyDown);
 },[busy,onClose]);
 return <dialog ref={dialog} className={styles.drawer} aria-labelledby={id} onCancel={e=>{e.preventDefault();if(!busy)onClose()}} onClick={e=>{
  if(e.target!==e.currentTarget||busy)return;
  const box=e.currentTarget.getBoundingClientRect();
  if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)onClose();
 }}>
  <header><h2 id={id} ref={heading} tabIndex={-1}>Upload {ca?'client ':''}statements</h2><button className="btn" type="button" disabled={busy} onClick={onClose}>Close</button></header>
  <div className={styles.body}>
   {ca&&clients.length>0&&<label>Client<select value={client} disabled={busy} onChange={e=>setClient(e.target.value)}><option value="">Choose a client</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
   {ca&&!client?<p>Choose one active client to begin.</p>:<Upload key={ca?workspace+':'+client:'personal'} caContext={ca?{workspaceId:workspace,clientId:client}:undefined} defaultAccountId={ca?undefined:selectedAccount} embedded onBusyChange={setBusy}/>}
  </div>
 </dialog>;
}
