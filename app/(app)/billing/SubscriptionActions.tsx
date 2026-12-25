'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import ChangePlan from './ChangePlan';
import InlineConfirm from '../../components/InlineConfirm';
import {formatDate} from '@/lib/display-date';

export default function SubscriptionActions({id,cancelled,currentCode,plans,currency="INR",periodEnd=null,changeable=true,upgradeHref="/upgrade",onChanged}:{id:string;cancelled:boolean;currentCode:string;currency?:string;periodEnd?:string|null;changeable?:boolean;upgradeHref?:string;plans:{code:string;name:string}[];onChanged?:()=>void}){
 const router=useRouter();
 const [renewalCancelled,setRenewalCancelled]=useState(false);
 const ended=cancelled||renewalCancelled;
 const until=periodEnd?`until ${formatDate(periodEnd)}, the end of the period you have paid for`:'until the end of the current billing period';
 // Client-loaded pages refetch themselves; server pages rerender.
 const refresh=()=>{if(onChanged)onChanged();else router.refresh()};
 async function cancel(){
  const response=await fetch('/api/billing/cancel-subscription',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({subscriptionId:id})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||'Cancellation could not finish. Please retry.');
  setRenewalCancelled(true);
  refresh();
 }
 return <div className="subscription-actions">
  {ended?<p role="status">Subscription cancelled. It will not renew, and your access continues {until}.</p>:<>
   {changeable&&currency==='INR'&&<ChangePlan subscriptionId={id} currentCode={currentCode} plans={plans} upgradeHref={upgradeHref} onChanged={refresh}/>}
   {currency!=='INR'&&<p className="muted">To choose a different international plan or currency, cancel and start the new plan after your paid term ends.</p>}
   <InlineConfirm label="Cancel subscription" title="Cancel this subscription?" description={`Your access does not end today. It continues ${until}. No further renewal is charged. Cancelling does not refund the current period.`} keepLabel="Keep subscription" confirmLabel="Cancel at period end" className="btn" onConfirm={cancel}/>
   <p className="muted"><Link href="/terms">Cancellation and refund terms</Link></p>
  </>}
 </div>;
}
