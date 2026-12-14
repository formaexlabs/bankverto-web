import {createServiceAdmin,serviceAdminConfigured} from '@/lib/supabase/service-admin';
import {indiaCalendarDate} from '@/lib/india';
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
 if(!serviceAdminConfigured())return Response.json({error:'Scheduled export storage is unavailable.'},{status:503,headers:NO_CACHE});
 try{
  const day=indiaCalendarDate();
  await send('bankverto-export-schedules',{version:1},{idempotencyKey:'export-sweep:root:'+day});
  let semanticRecovered=0;
  try{
   const db=createServiceAdmin(AbortSignal.timeout(8000));
   if(typeof db.from==='function'){
    const cutoffIso=new Date(Date.now()-5*60*1000).toISOString();
    const {data:stalled}=await db
     .from('statement_semantic_dispatch')
     .select('document_id,dispatch_id,state')
     .in('state',['pending','leased','running'])
     .lt('updated_at',cutoffIso)
     .limit(20);
    if(Array.isArray(stalled)){
     for(const job of stalled){
      if(!job?.document_id)continue;
      if(job.dispatch_id){
       await send('bankverto-semantic-enrichment',{documentId:job.document_id,dispatchId:job.dispatch_id},{idempotencyKey:`semantic:recover:${job.dispatch_id}:${day}`});
       semanticRecovered++;
      }else if(job.state==='pending'){
       const leased=await db.rpc('lease_statement_semantic_dispatch',{p_document_id:job.document_id});
       const dispatch=leased.data as {status?:string;documentId?:string;dispatchId?:string}|null;
       if(dispatch?.status==='ready'&&dispatch.documentId&&dispatch.dispatchId){
        await send('bankverto-semantic-enrichment',{documentId:dispatch.documentId,dispatchId:dispatch.dispatchId},{idempotencyKey:`semantic:recover:${dispatch.dispatchId}:${day}`});
        semanticRecovered++;
       }
      }
     }
    }
   }
  }catch{
   // Non-fatal: scheduled export sweep still succeeds if semantic recovery fails.
  }
  console.info('bankverto_export_cron_sweep',JSON.stringify({outcome:'queued',semanticRecovered}));
  return Response.json({ok:true,queued:true,semanticRecovered},{headers:NO_CACHE});
 }catch{
  console.warn('bankverto_export_cron_sweep',JSON.stringify({outcome:'retry_required'}));
  return Response.json({error:'Scheduled export delivery needs retry.'},{status:503,headers:NO_CACHE});
 }
}
