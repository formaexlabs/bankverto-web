import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  const s=await createClient();const {data:{user}}=await s.auth.getUser();
  if(!user)return NextResponse.json({error:'Sign in to view the source.'},{status:401});
  const {id}=await params;
  const workspaceId=new URL(request.url).searchParams.get('workspaceId');
  let query=s.from('documents').select('workspace_id,storage_path,mime_type,original_filename,status,source_deleted_at').eq('id',id);
  if(workspaceId)query=query.eq('workspace_id',workspaceId);
  const {data:doc,error}=await query.maybeSingle();
  if(error)return NextResponse.json({error:'Could not open the source. Try again.'},{status:503});
  if(!doc)return NextResponse.json({error:'Statement not found.'},{status:404});
  if(doc.status==='completed'||doc.source_deleted_at)return NextResponse.json({error:'Original files are deleted after successful processing. Compare extracted records with your own copy.',code:'source_removed'},{status:410,headers:{'Cache-Control':'private, no-store'}});
  const {data,error:storageError}=await s.storage.from('bank-statements').createSignedUrl(doc.storage_path,120);
  if(storageError||!data)return NextResponse.json({error:'Could not open the source file. Try again.'},{status:503});
  return NextResponse.json({url:data.signedUrl,mime:doc.mime_type,filename:doc.original_filename},{headers:{'Cache-Control':'private, no-store'}});
}
