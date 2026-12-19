'use client';
import ActionIcon from './ActionIcon';

import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import styles from './ExportDialog.module.css';

/** Export forms belong in the top layer, not in a page's heading/action grid. */
export default function ExportDialog({title,triggerLabel=title,onOpen,children}:{title:string;triggerLabel?:string;onOpen?:()=>void;children:ReactNode}){
 const [mounted,setMounted]=useState(false),[open,setOpen]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),heading=useRef<HTMLHeadingElement>(null),restoreFocus=useRef<HTMLElement|null>(null);
 const titleId=useId(),dialogId=useId();
 useEffect(()=>{
  if(!open||!dialog.current)return;
  const element=dialog.current,triggerElement=trigger.current;
  restoreFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:triggerElement;
  if(!element.open)element.showModal();
  requestAnimationFrame(()=>heading.current?.focus());
  const onKeyDown=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){
    event.preventDefault();
    setOpen(false);
   }
  };
  window.addEventListener('keydown',onKeyDown);
  return()=>{
   window.removeEventListener('keydown',onKeyDown);
   if(element.open)element.close();
   const target=restoreFocus.current?.isConnected?restoreFocus.current:triggerElement;
   restoreFocus.current=null;
   if(target?.isConnected)requestAnimationFrame(()=>target.focus());
  };
 },[open]);
 return <>
  <button ref={trigger} type="button" className="btn" aria-haspopup="dialog" aria-expanded={open} aria-controls={mounted?dialogId:undefined} onClick={()=>{onOpen?.();setMounted(true);setOpen(true)}}>{triggerLabel}</button>
  {mounted&&createPortal(<dialog ref={dialog} id={dialogId} className={styles.dialog} aria-labelledby={titleId} onCancel={event=>{event.preventDefault();setOpen(false)}} onClick={event=>{
   if(event.target!==event.currentTarget)return;
   const box=event.currentTarget.getBoundingClientRect();
   if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)setOpen(false);
  }}>
   <header className={styles.heading}><h2 ref={heading} id={titleId} tabIndex={-1}>{title}</h2><button type="button" className="btn" aria-label={'Close '+title.toLowerCase()} onClick={()=>setOpen(false)}><ActionIcon name="close"/>Close</button></header>
   <div className={styles.body}>{children}</div>
  </dialog>,document.body)}
 </>;
}
