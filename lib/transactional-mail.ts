import 'server-only';
import {serviceBridgeConfiguration} from '@/lib/billing-readiness';
import {after} from 'next/server';
import {drainTransactionalOutbox} from '@/lib/email/transactional-outbox';

/** Outbox is authoritative. Provider failure must never fail auth or billing. */
export function scheduleTransactionalMail(userId?:string){
 after(async()=>{
  if(process.env.BANKVERTO_TRANSACTIONAL_MAIL_RUNTIME==='vercel'){
   try{await drainTransactionalOutbox(userId)}catch{/* The outbox can be retried. */}
   return;
  }
  const service=serviceBridgeConfiguration();
  if(!service)return;
  try{
   await fetch(service.base+'/v1/internal/transactional-emails',{
    method:'POST',headers:{...service.headers,'Content-Type':'application/json'},
    body:JSON.stringify(userId?{user_id:userId}:{}),
    redirect:'error',cache:'no-store',signal:AbortSignal.timeout(28000),
   });
  }catch{/* The durable outbox remains pending for retry. */}
 });
}
