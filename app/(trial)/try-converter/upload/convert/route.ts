import {NextResponse,type NextRequest} from 'next/server';
import {createHash} from 'node:crypto';
import {createServiceAdmin} from '@/lib/supabase/service-admin';
import {anonymousPreviewConfig,boundedPreviewBody,PREVIEW_COOKIE,previewDigest,previewResponseHeaders,previewVisitor,samePreviewOrigin} from '@/lib/anonymous-preview';
import {ANONYMOUS_PREVIEW_NOTICE,ANONYMOUS_PREVIEW_MAX_BYTES,ANONYMOUS_PREVIEW_MAX_PAGES,ANONYMOUS_PREVIEW_MAX_ROWS,ANONYMOUS_PREVIEW_MIMES,type PreviewMime,type PreviewRow} from '@/lib/anonymous-preview-contract';
import {readStatementPdf,readStatementImage} from '@/lib/processing/source-rendering';
import {createStatementVision} from '@/lib/processing/workers-ai.mjs';

export const maxDuration=300;
export const runtime='nodejs';

export async function POST(request:NextRequest){
 const config=anonymousPreviewConfig();
 const reply=(body:unknown,status=200,clear=false)=>{
  const response=NextResponse.json(body,{status,headers:previewResponseHeaders});
  if(clear)response.cookies.set(PREVIEW_COOKIE,'',{httpOnly:true,secure:true,sameSite:'strict',path:'/try-converter/upload',maxAge:0});
  return response;
 };
 if(!config)return reply({error:'Preview unavailable.'},404);
 if(!samePreviewOrigin(request,config))return reply({error:'Request rejected.'},403);
 const visitor=previewVisitor(request,config),ticket=request.cookies.get(PREVIEW_COOKIE)?.value;
 const mime=request.headers.get('content-type') as PreviewMime;
 if(!visitor||!ticket||!/^[a-f0-9]{64}$/.test(ticket))return reply({error:'Complete verification first.'},403,true);
 if(!ANONYMOUS_PREVIEW_MIMES.includes(mime)||request.headers.get('x-preview-notice')!==ANONYMOUS_PREVIEW_NOTICE)
  return reply({error:'Choose a PDF, JPEG or PNG and confirm the current processing notice.'},400);
 const signal=AbortSignal.any([request.signal,AbortSignal.timeout(180_000)]);
 let bytes:Buffer|undefined;
 try{
  // Consume before reading or rendering. Failed calls do not restore capacity.
  const {data,error}=await createServiceAdmin(signal).rpc('consume_anonymous_conversion',{p_ticket:previewDigest(config,'ticket',ticket),p_visitor:visitor,p_notice:ANONYMOUS_PREVIEW_NOTICE});
  if(error)return reply({error:'Preview unavailable.'},503,true);
  if(data!==true)return reply({error:'This verification has expired or been used.'},429,true);
  try{bytes=await boundedPreviewBody(request,ANONYMOUS_PREVIEW_MAX_BYTES,signal)}
  catch{return reply({error:'Choose a complete file no larger than 3 MB.'},400,true)}
  const source={byteSize:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  const vision=createStatementVision({BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID:config.account,BANKVERTO_VISION_CLOUDFLARE_API_TOKEN:config.token,BANKVERTO_VISION_TIMEOUT_MS:'30000'});
  const rows:PreviewRow[]=[];let pages=0,truncated=false;
  const read=async(page:{pageNumber:number;pageCount:number;jpeg:Buffer;text:string})=>{
   signal.throwIfAborted();
   try{
    const output=await vision.extractPage(page.jpeg,signal,page.text,{pageNumber:page.pageNumber,pageCount:page.pageCount});
    pages++;
    for(const [date,narration,amount,balance] of output.rows){
     if(rows.length>=ANONYMOUS_PREVIEW_MAX_ROWS){truncated=true;break}
     rows.push({page:page.pageNumber,date,narration,amount,balance,currency:output.currency});
    }
   }finally{page.jpeg.fill(0)}
  };
  // Exactly one AI call per page, no fallback/retry/summary, no inferred
  // arithmetic, no checkpoint/queue/storage or authenticated workspace bypass.
  if(mime==='application/pdf'){
   for await(const page of readStatementPdf(bytes,source,ANONYMOUS_PREVIEW_MAX_PAGES)){await read(page)}
  }else await read(await readStatementImage(bytes,source,mime));
  if(!pages||!rows.length)return reply({error:'No transaction rows were returned. Use the full signed-in workflow for further review.'},422,true);
  return reply({rows,pages,truncated},200,true);
 }catch(error){
  const code=error instanceof Error?error.message:'';
  if(code==='statement_page_limit')return reply({error:'Choose a PDF with no more than five pages.'},400,true);
  // Never expose or log the original error, provider response, source or output.
  return reply({error:'The preview could not be completed. No retry was sent; try the signed-in workflow.'},422,true);
 }finally{bytes?.fill(0)}
}
