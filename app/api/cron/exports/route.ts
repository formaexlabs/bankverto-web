import crypto from 'node:crypto';
import {send} from '@vercel/queue';

export const dynamic='force-dynamic';
export const maxDuration=60;
const NO_CACHE={'Cache-Control':'no-store, max-age=0'};

/** Vercel Cron once daily at 04:00 UTC. No interactive session. */
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET;
 if(!secret||secret.length<16)return Response.json({error:'Scheduled export cron is not configured.'},{status:503,headers:NO_CACHE});
 const actual=request.headers.get('authorization')||'';
 const expected='Bearer '+secret;
 if(Buffer.byteLength(actual)!==Buffer.byteLength(expected)||
    !crypto.timingSafeEqual(Buffer.from(actual),Buffer.from(expected))){
  return Response.json({error:'Unauthorized'},{status:401,headers:NO_CACHE});
 }
 const endpoint=process.env.PROCESSING_API_URL?.replace(/\/$/,'');
 const internalSecret=process.env.PROCESSING_SHARED_SECRET;
 if(!endpoint||!internalSecret)return Response.json({error:'Processing bridge is unavailable.'},{status:503,headers:NO_CACHE});
 const op=async(operation:'claim'|'ack',exportId?:string)=>{
  const result=await fetch(endpoint+'/v1/internal/export-schedules',{
   method:'POST',
   headers:{'Authorization':'Bearer '+internalSecret,'Content-Type':'application/json'},
   body:JSON.stringify({operation,...(exportId?{export_id:exportId}:{})}),
   signal:AbortSignal.timeout(25000),
   cache:'no-store',
  });
  if(!result.ok)throw new Error('schedule_bridge_unavailable');
  return await result.json() as {status:string;exportId?:string};
 };
 let dispatched=0,skipped=0,idle=false;
 try{
  // Bounded to three immutable snapshots per free-tier daily invocation.
  // DB row locking prevents duplicate snapshots. Queue deduplicates the same
  // export ID if the cron route is delivered more than once.
  for(let i=0;i<3;i++){
   const next=await op('claim');
   if(next.status==='idle'){idle=true;break;}
   if(next.status==='skipped'){skipped++;continue;}
   const exportId=next.exportId;
   if(next.status!=='ready'||typeof exportId!=='string'||
      !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(exportId))throw new Error('schedule_bridge_invalid_reply');
   await send('bankverto-exports',{exportId},{idempotencyKey:'export:'+exportId});
   await op('ack',exportId);
   dispatched++;
  }
  // Low-cardinality production evidence for the first cron execution. No IDs, tokens, or row data.
  console.info('bankverto_export_cron_sweep',JSON.stringify({outcome:idle?'idle':'bounded',dispatched,skipped}));
  return Response.json({ok:true,dispatched,skipped},{headers:NO_CACHE});
 }catch{
  // Database retains pending_export_id. The next daily cron retries the SAME
  // export ID, never creates a second financial snapshot for the due period.
  console.warn('bankverto_export_cron_sweep',JSON.stringify({outcome:'retry_required',dispatched,skipped}));
  return Response.json({error:'Scheduled export delivery needs retry.',dispatched,skipped},
   {status:503,headers:NO_CACHE});
 }
}
