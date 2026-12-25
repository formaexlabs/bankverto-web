'use client';

import {useRouter} from 'next/navigation';
import Link from 'next/link';
import InlineConfirm from '../../components/InlineConfirm';

/** Resume or discard a checkout that was opened but never paid. */
export default function PendingCheckoutActions({id,resumeHref,onCancelled}:{id:string;resumeHref:string;onCancelled?:()=>void}){
 const router=useRouter();
 async function cancel(){
  const response=await fetch('/api/billing/cancel-subscription',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({subscriptionId:id})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||'The checkout could not be cancelled. Please retry.');
  // Client-loaded pages refetch themselves; server pages rerender.
  if(onCancelled)onCancelled();else router.refresh();
 }
 return <div className="subscription-actions"><Link className="btn" href={resumeHref}>Resume checkout</Link> <InlineConfirm keepLabel="Keep checkout" label="Cancel checkout" title="Cancel this unfinished checkout?" description="No payment has been completed on it. Cancelling lets you choose a different plan." confirmLabel="Cancel checkout" className="btn" onConfirm={cancel}/></div>;
}
