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
 try{
  const day=new Date().toISOString().slice(0,10);
  await send('bankverto-export-schedules',{version:1},{idempotencyKey:'export-sweep:root:'+day});
  console.info('bankverto_export_cron_sweep',JSON.stringify({outcome:'queued'}));
  return Response.json({ok:true,queued:true},{headers:NO_CACHE});
 }catch{
  console.warn('bankverto_export_cron_sweep',JSON.stringify({outcome:'retry_required'}));
  return Response.json({error:'Scheduled export delivery needs retry.'},{status:503,headers:NO_CACHE});
 }
}
