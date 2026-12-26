'use client';

import {useEffect,useId,useRef,useState,type ReactNode} from 'react';

/** Two-step confirmation that expands in place. No dialog, overlay or focus trap. */
export default function InlineConfirm({
 label,
 ariaLabel,
 title,
 description,
 confirmLabel='Confirm',
 keepLabel='Go back',
 className='btn small',
 disabled=false,
 busy=false,
 onConfirm,
 error:externalError,
}:{
 label:ReactNode;
 ariaLabel?:string;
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
 const [error,setError]=useState('');
 const titleId=useId();
 const descriptionId=useId();
 const triggerRef=useRef<HTMLButtonElement|null>(null);
 const keepRef=useRef<HTMLButtonElement|null>(null);
 const wasOpen=useRef(false);
 const locked=disabled||busy||submitting;

 useEffect(()=>{
  if(open)keepRef.current?.focus();
  else if(wasOpen.current)triggerRef.current?.focus();
  wasOpen.current=open;
 },[open]);

 async function confirm(){
  if(locked)return;
  setSubmitting(true);
  setError('');
  try{
   if(await onConfirm()!==false)setOpen(false);
  }catch(e){
   setError(e instanceof Error?e.message:'The action could not finish. Please retry.');
  }finally{
   setSubmitting(false);
  }
 }

 if(!open)return <button ref={triggerRef} type="button" className={className} disabled={locked} aria-expanded={false} aria-label={ariaLabel} onClick={()=>{setError('');setOpen(true)}}>{busy?confirmLabel+'…':label}</button>;

 return <div className="inline-confirm" role="group" aria-labelledby={titleId} aria-describedby={descriptionId} onKeyDown={event=>{if(event.key==='Escape'&&!locked)setOpen(false)}}>
  <strong id={titleId}>{title}</strong>
  <p id={descriptionId}>{description}</p>
  {(externalError||error)&&<p className="status warn" role="alert">{externalError||error}</p>}
  <div className="inline-confirm-actions">
   <button ref={keepRef} type="button" className="btn" disabled={locked} onClick={()=>setOpen(false)}>{keepLabel}</button>
   <button type="button" className="btn primary" disabled={locked} onClick={()=>void confirm()}>{submitting||busy?confirmLabel+'…':confirmLabel}</button>
  </div>
 </div>;
}
