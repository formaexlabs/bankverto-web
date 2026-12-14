"use client";
import {useState,useTransition} from "react";
import {useRouter} from "next/navigation";

export default function SyncRecentPaymentButton(){
 const router=useRouter();
 const [isPending,startTransition]=useTransition();
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState<{ok:boolean;text:string}|null>(null);

 async function sync(){
  if(busy||isPending)return;
  setBusy(true);
  setStatus(null);
  try{
   const res=await fetch("/api/billing/verify-checkout",{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({kind:"sync_recent"}),
   });
   const data=await res.json().catch(()=>({}));
   if(!res.ok)throw new Error(data.error||"Could not sync recent payment.");
   const activated=Boolean(data.activated);
   setStatus({ok:activated,text:typeof data.message==="string"?data.message:(activated?"Recent payment verified and activated.":"No newly captured pending payment found yet.")});
   if(activated){
    startTransition(()=>{router.refresh();});
   }
  }catch(e){
   setStatus({ok:false,text:e instanceof Error?e.message:"Could not sync recent payment."});
  }finally{
   setBusy(false);
  }
 }

 return <div style={{display:"inline-flex",flexDirection:"column",alignItems:"flex-end",gap:6}}>
  <button
   type="button"
   className="capsule-btn capsule-outline"
   style={{borderRadius:999,minHeight:40,padding:"8px 16px",fontSize:13}}
   disabled={busy||isPending}
   onClick={()=>void sync()}
  >
   {busy||isPending?"Syncing…":"Sync Recent Payment"}
  </button>
  {status&&<span role="status" className={status.ok?"status ok":"field-hint"} style={{fontSize:12,margin:0}}>{status.text}</span>}
 </div>;
}
