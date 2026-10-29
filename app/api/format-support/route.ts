import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {FORMAT_SUPPORT_BUCKET,FORMAT_SUPPORT_MAX_BYTES,FORMAT_SUPPORT_NOTICE,formatSupportMime} from '@/lib/format-support';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers={'Cache-Control':'private, no-store'};
export async function POST(request:Request){
 const client=await createClient();const {data:{user}}=await client.auth.getUser();
 if(!user)return NextResponse.json({error:'Sign in required.'},{status:401,headers});
 const body=await request.json().catch(()=>null);
 if(!body||typeof body.id!=='string'||!UUID.test(body.id))return NextResponse.json({error:'Invalid support upload reference.'},{status:400,headers});
 if(body.action==='withdraw'){
  const result=await client.rpc('withdraw_format_support_upload',{p_id:body.id});
  return result.error||result.data!==true?NextResponse.json({error:'Support copy unavailable.'},{status:404,headers}):NextResponse.json({withdrawn:true},{headers});
 }
 if(body.action==='finish'){
  const result=await client.rpc('finish_format_support_upload',{p_id:body.id});
  if(result.error||!result.data)return NextResponse.json({error:'The support upload is not complete. Retry with the same file.'},{status:409,headers});
  return NextResponse.json({requestId:result.data},{headers});
 }
 if(body.action!=='prepare'||body.consented!==true||body.noticeVersion!==FORMAT_SUPPORT_NOTICE)return NextResponse.json({error:'Explicit support-copy consent is required before uploading.'},{status:400,headers});
 if(typeof body.documentId!=='string'||!UUID.test(body.documentId)||typeof body.filename!=='string'||body.filename.length<1||body.filename.length>240||typeof body.mimeType!=='string'||formatSupportMime(body.filename)!==body.mimeType||!Number.isSafeInteger(body.byteSize)||body.byteSize<1||body.byteSize>FORMAT_SUPPORT_MAX_BYTES||typeof body.sha256!=='string'||!/^[a-f0-9]{64}$/.test(body.sha256))return NextResponse.json({error:'Choose a supported statement file up to 25 MB.'},{status:400,headers});
 const result=await client.rpc('prepare_format_support_upload',{p_id:body.id,p_document:body.documentId,p_filename:body.filename,p_mime:body.mimeType,p_bytes:body.byteSize,p_sha256:body.sha256,p_consented:true,p_notice:FORMAT_SUPPORT_NOTICE});
 if(result.error||!result.data){
  const limited=String(result.error?.message||'').includes('format_support_limit');
  return NextResponse.json({error:limited?'Three support copies are pending or retained. Wait for their scheduled cleanup before sending another.':'This failed statement is unavailable for support sharing.'},{status:limited?429:403,headers});
 }
 const prepared=result.data as {id:string;storagePath:string;uploaded:boolean;requestId:string|null};
 if(prepared.uploaded&&prepared.requestId)return NextResponse.json({id:prepared.id,requestId:prepared.requestId,uploaded:true},{headers});
 // Recover a lost transfer/finish response before issuing another upload token.
 const recovered=await client.rpc('finish_format_support_upload',{p_id:body.id});
 if(!recovered.error&&recovered.data)return NextResponse.json({id:prepared.id,requestId:recovered.data,uploaded:true},{headers});
 if(!String(recovered.error?.message||'').includes('format_support_transfer_incomplete'))return NextResponse.json({error:'Support upload could not be resumed.'},{status:409,headers});
 const signed=await client.storage.from(FORMAT_SUPPORT_BUCKET).createSignedUploadUrl(prepared.storagePath,{upsert:false});
 if(signed.error||!signed.data)return NextResponse.json({error:'Support upload could not start. Retry with the same file.'},{status:503,headers});
 return NextResponse.json({id:prepared.id,path:prepared.storagePath,token:signed.data.token,uploaded:false},{headers});
}
