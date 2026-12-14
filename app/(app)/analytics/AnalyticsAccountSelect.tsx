'use client';

import {useRouter} from 'next/navigation';

export type AnalyticsAccount = {id:string;name:string;currency?:string|null;active:boolean};

export default function AnalyticsAccountSelect({accounts,accountId,from,to}:{accounts:AnalyticsAccount[];accountId:string;from:string;to:string}){
 const router=useRouter();
 return <label>Account<select name='accountId' value={accountId} onChange={event=>{
  const params=new URLSearchParams();
  if(event.target.value)params.set('accountId',event.target.value);
  if(from)params.set('from',from);if(to)params.set('to',to);
  // Let the new account choose one of its own source currencies.
  router.push('/analytics'+(params.size?'?'+params.toString():''));
 }}><option value=''>All accounts</option>{accounts.map(account=><option key={account.id} value={account.id}>{account.name}{account.currency?` · ${account.currency}`:''}{account.active?'':' (archived)'}</option>)}</select></label>;
}
