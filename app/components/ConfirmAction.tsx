'use client';

import {useEffect,useId,useState} from 'react';

export default function ConfirmAction({
 label,
 title,
 description,
 confirmLabel='Confirm',
 className='btn small',
 disabled=false,
 busy=false,
 onConfirm,
}:{
 label:string;
 title:string;
 description:string;
 confirmLabel?:string;
 className?:string;
 disabled?:boolean;
 busy?:boolean;
 onConfirm:()=>void|Promise<void>;
}){
 const [open,setOpen]=useState(false);
 const [submitting,setSubmitting]=useState(false);
 const titleId=useId();
 const descriptionId=useId();
 const locked=disabled||busy||submitting;

 useEffect(()=>{
  if(!open)return;
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!locked)setOpen(false)};
  window.addEventListener('keydown',onKey);
  return()=>window.removeEventListener('keydown',onKey);
 },[open,locked]);

 async function confirm(){
  if(locked)return;
  setSubmitting(true);
  try{
   await onConfirm();
   setOpen(false);
  }finally{
   setSubmitting(false);
  }
 }

 return <>
  <button type="button" className={className} disabled={locked} onClick={()=>setOpen(true)}>{busy?confirmLabel+'…':label}</button>
  {open&&<div className="confirm-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget&&!locked)setOpen(false)}}>
   <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}>
    <span className="eyebrow">CONFIRM ACTION</span>
    <h2 id={titleId}>{title}</h2>
    <p id={descriptionId}>{description}</p>
    <div className="confirm-actions">
     <button type="button" className="btn" disabled={locked} onClick={()=>setOpen(false)}>Cancel</button>
     <button type="button" className="btn primary" disabled={locked} onClick={()=>void confirm()}>{submitting||busy?confirmLabel+'…':confirmLabel}</button>
    </div>
   </section>
  </div>}
 </>;
}
