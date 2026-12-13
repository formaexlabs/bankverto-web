'use client';
import {useState,useTransition} from 'react';
import {useRouter} from 'next/navigation';
export default function TransferReviewButton({debitId,creditId,kind}:{debitId:string;creditId:string;kind:'transfer'|'card_settlement'}){
 const router=useRouter();const [isPending,startTransition]=useTransition();const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 const locked=busy||saved||isPending;
 async function confirm(){
  if(locked)return;setBusy(true);setError('');
  try{
   const response=await fetch('/api/transactions/'+debitId+'/accounting',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({counterpartId:creditId,kind}),signal:AbortSignal.timeout(20000)});
   const data=await response.json();if(!response.ok)throw Error(data.error||'Could not confirm transfer.');
   setSaved(true);startTransition(()=>{router.refresh();});
  }catch(e){setError(e instanceof Error?e.message:'Could not confirm transfer.')}finally{setBusy(false);}
 }
 return <><button className="btn small" type="button" onClick={()=>void confirm()} disabled={locked}>{saved?'Confirmed':busy?'Confirming…':isPending?'Updating…':'Confirm match'}</button>{error&&<p role="alert" className="muted">{error}</p>}</>;
}
