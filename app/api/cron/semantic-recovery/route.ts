import {timingSafeEqual} from 'node:crypto';
import {reconcileSemanticDispatches} from '@/lib/processing/semantic-job';
export const dynamic='force-dynamic';
export const maxDuration=60;
const headers={'Cache-Control':'no-store, max-age=0'};
export async function GET(request:Request){
  const secret=process.env.CRON_SECRET;
  const expected='Bearer '+(secret||'');
  const actual=request.headers.get('authorization')||'';
  if(!secret||secret.length<16||Buffer.byteLength(actual)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(actual),Buffer.from(expected)))return Response.json({error:'Unauthorized'},{status:401,headers});
  try{
    const result=await reconcileSemanticDispatches();
    return Response.json(result,{status:result.failed?503:200,headers});
  }catch{return Response.json({error:'Semantic dispatch reconciliation unavailable'},{status:503,headers});}
}
