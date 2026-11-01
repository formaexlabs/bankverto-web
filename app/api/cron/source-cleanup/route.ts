import {scheduleTransactionalMail} from '@/lib/transactional-mail';
import {timingSafeEqual} from 'node:crypto';

export const dynamic='force-dynamic';
export const maxDuration=60;
const headers={'Cache-Control':'no-store, max-age=0'};

export async function GET(request:Request){
  const secret=process.env.CRON_SECRET;
  const actual=request.headers.get('authorization')||'';
  const expected='Bearer '+(secret||'');
  if(!secret||secret.length<16||Buffer.byteLength(actual)!==Buffer.byteLength(expected)||
     !timingSafeEqual(Buffer.from(actual),Buffer.from(expected)))
    return Response.json({error:'Unauthorized'},{status:401,headers});
  const endpoint=process.env.PROCESSING_API_URL?.replace(/\/$/,'');
  const bridgeSecret=process.env.PROCESSING_SHARED_SECRET;
  if(!endpoint||!bridgeSecret)return Response.json({error:'Source cleanup is unavailable.'},{status:503,headers});
  scheduleTransactionalMail();
  try{
    const response=await fetch(endpoint+'/v1/internal/source-cleanup',{
      method:'POST',headers:{Authorization:'Bearer '+bridgeSecret},
      cache:'no-store',signal:AbortSignal.timeout(45000),
    });
    if(!response.ok)throw Error('source_cleanup_pending');
    const result=await response.json() as {removed?:number;expiredExportsRemoved?:number;formatSupportRemoved?:number;failed?:number;queueErrors?:number;recoveryExpired?:number;cleanupHealth?:{pending_count:number;oldest_pending_age_seconds:number;backlog_alert:boolean;retry_pending_count:number}};
    if(typeof result.removed!=='number'||!Number.isInteger(result.removed)||result.removed < 0||result.removed > 200)
      throw Error('source_cleanup_invalid_response');
    const expiredExportsRemoved=result.expiredExportsRemoved??0;
    if(!Number.isInteger(expiredExportsRemoved)||expiredExportsRemoved<0||expiredExportsRemoved>200)
      throw Error('export_cleanup_invalid_response');
    const formatSupportRemoved=result.formatSupportRemoved??0;
    if(!Number.isInteger(formatSupportRemoved)||formatSupportRemoved<0||formatSupportRemoved>200)throw Error('support_cleanup_invalid_response');
    for(const value of [result.failed??0,result.queueErrors??0,result.recoveryExpired??0])if(!Number.isInteger(value)||value<0||value>1000)throw Error('cleanup_invalid_response');
    let cleanupHealth;
    if(result.cleanupHealth){
      const health=result.cleanupHealth;
      for(const value of [health.pending_count,health.oldest_pending_age_seconds,health.retry_pending_count])if(!Number.isSafeInteger(value)||value<0)throw Error('cleanup_health_invalid_response');
      if(typeof health.backlog_alert!=='boolean')throw Error('cleanup_health_invalid_response');
      cleanupHealth={pending_count:health.pending_count,oldest_pending_age_seconds:health.oldest_pending_age_seconds,retry_pending_count:health.retry_pending_count,backlog_alert:health.backlog_alert};
    }
    return Response.json({ok:!(result.failed||result.queueErrors),removed:result.removed,expiredExportsRemoved,formatSupportRemoved,
      failed:result.failed??0,queueErrors:result.queueErrors??0,recoveryExpired:result.recoveryExpired??0,...(cleanupHealth?{cleanupHealth}:{})},{headers});
  }catch{
    return Response.json({error:'Source cleanup needs retry.'},{status:503,headers});
  }
}

