import 'server-only';
import {createHmac,randomBytes} from 'node:crypto';
import {isIP} from 'node:net';
import {ANONYMOUS_PREVIEW_ACTION,ANONYMOUS_PREVIEW_NOTICE} from './anonymous-preview-contract';

export const PREVIEW_COOKIE='__Secure-bv-preview';
export function anonymousPreviewConfig(env:Record<string,string|undefined>=process.env){
 const host=env.BANKVERTO_PREVIEW_HOST;
 const siteKey=env.BANKVERTO_PREVIEW_TURNSTILE_SITE_KEY;
 const challengeSecret=env.BANKVERTO_PREVIEW_TURNSTILE_SECRET;
 const hashKey=env.BANKVERTO_PREVIEW_HMAC_KEY;
 const account=env.BANKVERTO_PREVIEW_VISION_ACCOUNT_ID?.toLowerCase();
 const token=env.BANKVERTO_PREVIEW_VISION_TOKEN;
 if(env.BANKVERTO_ANONYMOUS_PREVIEW_ENABLED!=='1'||env.BANKVERTO_PREVIEW_SCOPE_CONFIRMED!==ANONYMOUS_PREVIEW_NOTICE||
    env.BANKVERTO_AI_PROCESSING_PERMISSION_CONFIRMED!=='true'||env.BANKVERTO_SECURITY_OPERATIONS_CONFIRMED!=='true'||
    env.BANKVERTO_PREVIEW_CAPACITY_CONFIRMED!=='true'||env.BANKVERTO_DESIGN_PREVIEW==='1'||env.VERCEL!=='1'||
    (env.VERCEL_ENV==='production'?host!=='bankverto.com':env.VERCEL_ENV==='preview'?host!==env.VERCEL_URL:true)||
    !host||!/^([a-z0-9-]+\.)+[a-z0-9-]+$/.test(host)||
    !siteKey||!/^[\w-]{10,100}$/.test(siteKey)||!challengeSecret||challengeSecret.length<20||
    !hashKey||!/^[a-f0-9]{64}$/i.test(hashKey)||
    !account||!(/^[a-f0-9]{32}$/.test(account))||
    account===env.BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID?.trim().toLowerCase()||
    account===env.BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID?.trim().toLowerCase()||
    !token||token.length<20||!env.NEXT_PUBLIC_SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY)return null;
 return {host,siteKey,challengeSecret,hashKey,account,token};
}
export type PreviewConfig=NonNullable<ReturnType<typeof anonymousPreviewConfig>>;
export function previewDigest(config:PreviewConfig,domain:'ip'|'challenge'|'ticket',value:string){
 return createHmac('sha256',Buffer.from(config.hashKey,'hex')).update(domain+'\0'+value).digest('hex');
}
export function newPreviewTicket(){return randomBytes(32).toString('hex')}

export function previewVisitor(request:Request,config:PreviewConfig){
 // Vercel replaces its own forwarded-IP header. Do not trust CF-Connecting-IP,
 // X-Real-IP or arbitrary client-supplied proxy chains. Missing identity fails closed.
 const raw=request.headers.get('x-vercel-forwarded-for')?.trim()||'';
 if(!isIP(raw)||raw.includes('%'))return null;
 let ip=raw;
 if(isIP(raw)===6){
  // Normalize equivalent IPv6 notations, IPv4-mapped addresses and group IPv6
  // privacy addresses by /64 instead of permitting rotation of the interface ID.
  const normalized=new URL('http://['+raw+']/').hostname.slice(1,-1);
  if(/^::ffff:[0-9a-f]+:[0-9a-f]+$/.test(normalized)){
   const [hi,lo]=normalized.slice(7).split(':').map(x=>parseInt(x,16));
   ip=[hi>>8,hi&255,lo>>8,lo&255].join('.');
  }else{
   const [left,right]=normalized.split('::');
   const a=left?left.split(':'):[],b=right?right.split(':'):[];
   ip=(right===undefined?a:[...a,...Array(8-a.length-b.length).fill('0'),...b]).slice(0,4).map(x=>parseInt(x,16).toString(16)).join(':')+'::/64';
  }
 }
 return previewDigest(config,'ip',ip);
}
export function samePreviewOrigin(request:Request,config:PreviewConfig){
 return new URL(request.url).origin==='https://'+config.host&&request.headers.get('origin')==='https://'+config.host&&request.headers.get('sec-fetch-site')==='same-origin';
}
export async function boundedPreviewBody(request:Request,max:number,signal:AbortSignal){
 const declared=request.headers.get('content-length');
 if(!declared||!/^\d{1,8}$/.test(declared)||Number(declared)<1||Number(declared)>max||
    request.headers.has('content-encoding')||!request.body)throw Error('invalid_body');
 const length=Number(declared),bytes=Buffer.alloc(length);
 const reader=request.body.getReader();let offset=0;
 const abort=()=>{void reader.cancel().catch(()=>{})};
 signal.addEventListener('abort',abort,{once:true});
 try{
  while(true){
   signal.throwIfAborted();const part=await reader.read();signal.throwIfAborted();
   if(part.done)break;
   if(offset+part.value.byteLength>length)throw Error('invalid_body');
   bytes.set(part.value,offset);offset+=part.value.byteLength;
  }
  if(offset!==length)throw Error('invalid_body');
  return bytes;
 }catch(error){bytes.fill(0);await reader.cancel().catch(()=>{});throw error}
 finally{signal.removeEventListener('abort',abort);reader.releaseLock()}
}

export async function verifyPreviewChallenge(config:PreviewConfig,token:string,signal:AbortSignal){
 if(!token||token.length>2048)return false;
 const response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
  method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
  body:new URLSearchParams({secret:config.challengeSecret,response:token}),cache:'no-store',redirect:'error',
  signal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),
 });
 if(!response.ok)return false;
 const result=await response.json();
 return result?.success===true&&result?.hostname===config.host&&result?.action===ANONYMOUS_PREVIEW_ACTION;
}
export const previewResponseHeaders={'Cache-Control':'private, no-store, max-age=0','CDN-Cache-Control':'no-store','Vercel-CDN-Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'};
