import {serviceAdminConfigured} from '@/lib/supabase/service-admin';
import {indiaCalendarDate} from '@/lib/india';
import crypto from 'node:crypto';
import {send} from '@vercel/queue';

export const dynamic='force-dynamic';
export const maxDuration=60;
const NO_CACHE={'Cache-Control':'no-store, max-age=0'};
// Leaves headroom inside maxDuration for the export send and the response.
const SEMANTIC_BUDGET_MS=30_000;

/** Best-effort semantic dispatch cleanup. Resolves to null on error or timeout; never rejects. */
async function reconcileSemanticWithinBudget(){
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  // Loaded lazily so that a failure to load the semantic pipeline is contained here too.
  const {reconcileSemanticDispatches}=await import('@/lib/processing/semantic-job');
  return await Promise.race([
   reconcileSemanticDispatches(),
   new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),SEMANTIC_BUDGET_MS);}),
  ]);
 }catch{
  return null;
 }finally{
  clearTimeout(timer);
 }
}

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
  // Runs only after the export sweep is queued, so it cannot block export scheduling.
  const semantic=await reconcileSemanticWithinBudget();
  const semanticRecovered=semantic?.sent??0;
  console.info('bankverto_export_cron_sweep',JSON.stringify({
   outcome:'queued',semanticRecovered,
   semanticInterrupted:semantic?.interrupted??0,semanticFailed:semantic?.failed??0,
   semanticUnavailable:semantic===null,
  }));
  return Response.json({ok:true,queued:true,semanticRecovered},{headers:NO_CACHE});
 }catch{
  console.warn('bankverto_export_cron_sweep',JSON.stringify({outcome:'retry_required'}));
  return Response.json({error:'Scheduled export delivery needs retry.'},{status:503,headers:NO_CACHE});
 }
}
