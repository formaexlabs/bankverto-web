'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import ConfirmAction from '../../components/ConfirmAction';

export default function ChangePlan({subscriptionId,currentCode,plans}:{subscriptionId:string;currentCode:string;plans:{code:string;name:string}[]}){
 const router=useRouter();
 const [open,setOpen]=useState(false);
 async function change(code:string){
  const response=await fetch('/api/billing/change-plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({subscriptionId,planCode:code,scheduleChangeAt:'now'})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||'Could not change plan. Please retry.');
  setOpen(false);
  router.refresh();
 }
 const alternatives=plans.filter(plan=>plan.code!==currentCode);
 if(!alternatives.length)return null;
 return <div className="subscription-actions">{!open?<button type="button" className="btn" onClick={()=>setOpen(true)}>Change plan</button>:<div className="subscription-plan-options">{alternatives.map(plan=><ConfirmAction key={plan.code} label={`Switch to ${plan.name}`} title={`Change to ${plan.name}?`} description="The payment provider applies the change on the requested schedule and may prorate charges. Check the updated subscription in Billing after confirmation." confirmLabel="Change plan" className="btn" onConfirm={()=>change(plan.code)}/>)}<button type="button" className="btn" onClick={()=>setOpen(false)}>Keep current plan</button></div>}</div>;
}
