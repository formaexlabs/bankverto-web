import {NextResponse} from 'next/server';
import {createServiceAdmin} from '@/lib/supabase/service-admin';
import {anonymousPreviewConfig,boundedPreviewBody,newPreviewTicket,PREVIEW_COOKIE,previewDigest,previewResponseHeaders,previewVisitor,samePreviewOrigin,verifyPreviewChallenge} from '@/lib/anonymous-preview';
import {ANONYMOUS_PREVIEW_NOTICE} from '@/lib/anonymous-preview-contract';

export async function POST(request:Request){
 const config=anonymousPreviewConfig();
 if(!config)return Response.json({error:'Preview unavailable.'},{status:404,headers:previewResponseHeaders});
 if(!samePreviewOrigin(request,config))return Response.json({error:'Request rejected.'},{status:403,headers:previewResponseHeaders});
 const retry=(reason:string)=>NextResponse.redirect(new URL('/try-converter?status='+reason,request.url),{status:303,headers:previewResponseHeaders});
 const visitor=previewVisitor(request,config);
 if(!visitor||request.headers.get('content-type')!=='application/x-www-form-urlencoded')return retry('unavailable');
 const signal=AbortSignal.any([request.signal,AbortSignal.timeout(20_000)]);
 try{
  const bytes=await boundedPreviewBody(request,8192,signal);
  const form=new URLSearchParams(bytes.toString('utf8'));bytes.fill(0);
  const challenge=form.get('cf-turnstile-response')||'';
  if(form.get('adult')!=='yes'||form.get('authority')!=='yes'||form.get('consent')!==ANONYMOUS_PREVIEW_NOTICE||
      form.getAll('cf-turnstile-response').length!==1||!await verifyPreviewChallenge(config,challenge,signal))return retry('verification');
  const ticket=newPreviewTicket();
  const db=createServiceAdmin(signal);
  const {data,error}=await db.rpc('reserve_anonymous_conversion',{p_ticket:previewDigest(config,'ticket',ticket),p_visitor:visitor,p_challenge:previewDigest(config,'challenge',challenge),p_notice:ANONYMOUS_PREVIEW_NOTICE});
  if(error)return retry('unavailable');
  if(data!==true)return retry('capacity');
  // Native form POST + full document redirect: the third-party challenge script
  // is never loaded in the file selection/result page.
  const next=NextResponse.redirect(new URL('/try-converter/upload',request.url),{status:303,headers:previewResponseHeaders});
  next.cookies.set(PREVIEW_COOKIE,ticket,{httpOnly:true,secure:true,sameSite:'strict',path:'/try-converter/upload',maxAge:180});
  return next;
 }catch{return retry('unavailable')}
}
