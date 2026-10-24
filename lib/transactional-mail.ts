import 'server-only';
import {after} from 'next/server';

/** Outbox is authoritative. Provider failure must never fail auth or billing. */
export function scheduleTransactionalMail(userId?:string){
 after(async()=>{
  const base=process.env.PROCESSING_API_URL?.replace(/\/$/,'');
  const secret=process.env.PROCESSING_SHARED_SECRET;
  if(!base||!secret)return;
  try{
   await fetch(base+'/v1/internal/transactional-emails',{
    method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},
    body:JSON.stringify(userId?{user_id:userId}:{}),
    cache:'no-store',signal:AbortSignal.timeout(28000),
   });
  }catch{/* The durable outbox remains pending for retry. */}
 });
}
