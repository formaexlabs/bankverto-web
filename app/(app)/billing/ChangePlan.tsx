'use client';

import {useState} from 'react';
import Link from 'next/link';
import InlineConfirm from '../../components/InlineConfirm';

const TIER_RANK:Record<string,number>={
 personal_free:0,personal_plus:1,personal_pro:2,
 ca_free:0,ca_solo:1,ca_practice:2,ca_firm:3,
};
const tierRank=(code:string)=>TIER_RANK[code.replace(/_annual$/,'')]??-1;

export default function ChangePlan({subscriptionId,currentCode,plans,upgradeHref='/upgrade',onChanged}:{subscriptionId:string;currentCode:string;plans:{code:string;name:string}[];upgradeHref?:string;onChanged:()=>void}){
 const [open,setOpen]=useState(false);
 const [notice,setNotice]=useState('');
 async function change(code:string){
  const response=await fetch('/api/billing/change-plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({subscriptionId,planCode:code,scheduleChangeAt:'now'})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||'Could not change plan. Please retry.');
  // 202: the provider accepted the change but our record is still catching up.
  setNotice(response.status===202?(data.error||'Change accepted. It will show here shortly.'):'Plan changed.');
  setOpen(false);
  onChanged();
 }
 const current=plans.find(plan=>plan.code===currentCode);
 const alternatives=plans.filter(plan=>plan.code!==currentCode);
 const currentRank=tierRank(currentCode);
 const hasUpgrade=currentRank>=0&&alternatives.some(plan=>tierRank(plan.code)>currentRank);
 if(!alternatives.length)return null;
 return <div className="subscription-actions">
  {notice&&<p role="status">{notice}</p>}
  {!open?<button type="button" className="btn" aria-expanded={false} onClick={()=>{setNotice('');setOpen(true)}}>Change plan</button>:<div className="subscription-plan-options">
   <p className="muted">{current?`Current plan: ${current.name}. `:''}Choose a higher or lower plan, or switch between monthly and yearly. The change applies immediately, including lower limits on a downgrade, and the payment provider may prorate charges.</p>
   <p className="muted">Subscriptions paid by UPI or e-mandate usually cannot be changed in place.{hasUpgrade&&<> To move to a higher tier without waiting for your period to end, start a new checkout on the <Link href={upgradeHref}>upgrade page</Link>; your previous subscription is replaced after the new one activates.</>} For downgrades or same-tier monthly/yearly switches, cancel and choose the new plan when your paid period ends.</p>
   {alternatives.map(plan=><InlineConfirm key={plan.code} label={`Switch to ${plan.name}`} title={`Change to ${plan.name}?`} description="This applies now. The payment provider may charge or credit the difference." keepLabel="Not this plan" confirmLabel="Change plan" className="btn" onConfirm={()=>change(plan.code)}/>)}
   <button type="button" className="btn" onClick={()=>setOpen(false)}>Keep current plan</button>
  </div>}
 </div>;
}
