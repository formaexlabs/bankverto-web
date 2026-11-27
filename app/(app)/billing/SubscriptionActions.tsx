'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import ChangePlan from './ChangePlan';
import ConfirmAction from '../../components/ConfirmAction';

export default function SubscriptionActions({id,cancelled,currentCode,plans,currency="INR"}:{id:string;cancelled:boolean;currentCode:string;currency?:string;plans:{code:string;name:string}[]}){
 const router=useRouter();
 const [renewalCancelled,setRenewalCancelled]=useState(false);
 async function cancel(){
  const response=await fetch('/api/billing/cancel-subscription',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({subscriptionId:id})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||'Cancellation could not finish. Please retry.');
  setRenewalCancelled(true);
  router.refresh();
 }
 return <div className="subscription-actions">{!cancelled&&!renewalCancelled&&<ConfirmAction label="Cancel renewal" title="Stop the next renewal?" description="Access continues through the period you have already paid for. This cancels future renewal charges." confirmLabel="Cancel renewal" className="btn" onConfirm={cancel}/>} {renewalCancelled&&<p role="status">Renewal cancelled. Access continues through the paid period.</p>}{!cancelled&&!renewalCancelled&&currency==='INR'&&<ChangePlan subscriptionId={id} currentCode={currentCode} plans={plans}/>}{currency!=='INR'&&<p className="muted">To choose a different international plan or currency, cancel renewal and start the new plan after your paid term ends.</p>}</div>;
}

