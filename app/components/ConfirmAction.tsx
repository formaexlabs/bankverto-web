'use client';

import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';

export default function ConfirmAction({
 label,
 ariaLabel,
 buttonTitle,
 title,
 description,
 confirmLabel='Confirm',
 keepLabel='Cancel',
 className='btn small',
 disabled=false,
 busy=false,
 onConfirm,
 error,
}:{
 label:ReactNode;
 ariaLabel?:string;
 buttonTitle?:string;
 title:string;
 description:string;
 confirmLabel?:string;
 keepLabel?:string;
 className?:string;
 disabled?:boolean;
 busy?:boolean;
 onConfirm:()=>void|boolean|Promise<void|boolean>;
 error?:string;
}){
 const [open,setOpen]=useState(false);
 const [submitting,setSubmitting]=useState(false);
 const [actionError,setActionError]=useState('');
 const titleId=useId();
 const descriptionId=useId();
 const triggerRef=useRef<HTMLButtonElement|null>(null);
 const cancelRef=useRef<HTMLButtonElement|null>(null);
 const dialogRef=useRef<HTMLElement|null>(null);
 const locked=disabled||busy||submitting;
 const lockedRef=useRef(locked);
 useEffect(()=>{lockedRef.current=locked},[locked]);

 useEffect(()=>{
  if(!open)return;
  const previousOverflow=document.body.style.overflow;
  const trigger=triggerRef.current;
  document.body.style.overflow='hidden';
  queueMicrotask(()=>cancelRef.current?.focus());
  const onKey=(event:KeyboardEvent)=>{
   if(event.key==='Escape'&&!lockedRef.current){setOpen(false);return}
   if(event.key!=='Tab'||!dialogRef.current)return;
   const focusable=[...dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled])')];
   if(!focusable.length){event.preventDefault();dialogRef.current.focus();return;}
   const first=focusable[0],last=focusable[focusable.length-1];
   if(!dialogRef.current.contains(document.activeElement)){event.preventDefault();first.focus()}
   else if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
  };
  window.addEventListener('keydown',onKey);
  return()=>{
   document.body.style.overflow=previousOverflow;
   window.removeEventListener('keydown',onKey);
   trigger?.focus();
  };
 },[open]);

 async function confirm(){
  if(locked)return;
  setSubmitting(true);
  setActionError('');
  try{
   const result=await onConfirm();
   if(result!==false)setOpen(false);
  }catch(e){
   setActionError(e instanceof Error?e.message:'The action could not finish. Please retry.');
  }finally{
   setSubmitting(false);
  }
 }

 return <>
  <button ref={triggerRef} type="button" className={className} aria-label={ariaLabel} title={buttonTitle} disabled={locked} onClick={()=>setOpen(true)}>{typeof label==='string'&&busy?confirmLabel+'…':label}</button>
  {open&&createPortal(<div className="confirm-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget&&!locked)setOpen(false)}}>
   <section ref={dialogRef} className="confirm-dialog" tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}>
    <h2 id={titleId}>{title}</h2>
    <p id={descriptionId}>{description}</p>
    {(error||actionError)&&<p className="confirm-error" role="alert">{error||actionError}</p>}
    <div className="confirm-actions">
     <button ref={cancelRef} type="button" className="btn" disabled={locked} onClick={()=>setOpen(false)}>{keepLabel}</button>
     <button type="button" className="btn primary" disabled={locked} onClick={()=>void confirm()}>{submitting||busy?confirmLabel+'…':confirmLabel}</button>
    </div>
   </section>
  </div>,document.body)}
 </>;
}
