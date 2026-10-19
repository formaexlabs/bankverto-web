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
 const endpoint=process.env.PROCESSING_API_URL?.replace(/\/$/,'');
 const secret=process.env.PROCESSING_SHARED_SECRET;
 if(!endpoint||!secret)throw new Error('schedule_bridge_unavailable');
 const op=async(operation:'claim'|'ack',exportId?:string)=>{
  const response=await fetch(endpoint+'/v1/internal/export-schedules',{
   method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},
   body:JSON.stringify({operation,...(exportId?{export_id:exportId}:{})}),
   signal:AbortSignal.timeout(25000),cache:'no-store',
  });
  if(!response.ok)throw new Error('schedule_bridge_unavailable');
  return await response.json() as {status:string;exportId?:string};
 };
 const next=await op('claim');
 if(next.status==='idle'){
  console.info('bankverto_export_schedule_sweep',JSON.stringify({outcome:'idle'}));
  return;
 }
 if(next.status==='ready'){
  const exportId=next.exportId;
  if(typeof exportId!=='string'||
     !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(exportId)){
   throw new Error('schedule_bridge_invalid_reply');
  }
  await send('bankverto-exports',{exportId},{idempotencyKey:'export:'+exportId});
  const acknowledged=await op('ack',exportId);
  if(!['acknowledged','already_acknowledged'].includes(acknowledged.status))throw new Error('schedule_bridge_invalid_reply');
 }else if(next.status!=='skipped'){
  throw new Error('schedule_bridge_invalid_reply');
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
