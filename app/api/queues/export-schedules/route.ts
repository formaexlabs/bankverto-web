import {createServiceAdmin} from '@/lib/supabase/service-admin';
import {handleCallback,send} from '@vercel/queue';

export const dynamic='force-dynamic';
export const maxDuration=300;

/** One durable claim per delivery keeps a growing practice population out of
 * the daily cron's request budget. The database retains an unacknowledged
 * snapshot; publishing the same export ID again is safe. */
export const POST:(request:Request)=>Promise<Response>=handleCallback(async(message:unknown,metadata)=>{
 if(!message||typeof message!=='object'||Array.isArray(message)||
    Object.keys(message).length!==1||!('version' in message)||message.version!==1){
  throw new Error('invalid_export_sweep_message');
 }
 const db=createServiceAdmin();
 const deadline=AbortSignal.timeout(25_000);
 const {data:next,error:claimError}=await db.rpc('claim_due_export_schedule').abortSignal(deadline);
 if(claimError)throw new Error('schedule_database_unavailable');
 if(!next||typeof next!=='object'||Array.isArray(next))throw new Error('invalid_schedule_claim');
 if(next.status==='idle'){
  console.info('bankverto_export_schedule_sweep',JSON.stringify({outcome:'idle'}));
  return;
 }
 if(next.status==='ready'){
  const exportId=next.exportId;
  if(typeof exportId!=='string'||
     !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(exportId)){
   throw new Error('invalid_schedule_claim');
  }
  await send('bankverto-exports',{exportId},{idempotencyKey:'export:'+exportId});
  const {data:acknowledged,error:ackError}=await db.rpc('ack_scheduled_export_dispatch',{p_export:exportId}).abortSignal(deadline);
  if(ackError)throw new Error('schedule_database_unavailable');
  // False means the pending ID was already cleared by a concurrent delivery.
  if(typeof acknowledged!=='boolean')throw new Error('invalid_schedule_acknowledgement');
 }else if(next.status!=='skipped'){
  throw new Error('invalid_schedule_claim');
 }
 // Do not return successfully until continuation is durable. A failed send
 // retries this delivery; database snapshot/ack guards preserve correctness.
 await send('bankverto-export-schedules',{version:1},{
  idempotencyKey:'export-sweep:continue:'+metadata.messageId,
 });
 console.info('bankverto_export_schedule_sweep',JSON.stringify({outcome:next.status==='ready'?'dispatched':'skipped'}));
},{
 visibilityTimeoutSeconds:300,
 retry:(error,metadata)=>{
  if(error instanceof Error&&error.message==='invalid_export_sweep_message')return {acknowledge:true};
  if(metadata.deliveryCount>=8){
   console.warn('bankverto_export_schedule_sweep',JSON.stringify({outcome:'retry_exhausted'}));
   return {acknowledge:true};
  }
  return {afterSeconds:60};
 },
});
