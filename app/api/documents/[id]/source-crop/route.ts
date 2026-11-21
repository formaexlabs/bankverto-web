import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

export const dynamic='force-dynamic';

export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  const s=await createClient();
  const {data:{user}}=await s.auth.getUser();
  if(!user)return NextResponse.json({error:'Sign in to inspect source evidence.'},{status:401});

  const {id}=await params;
  const url=new URL(request.url);
  const transactionId=url.searchParams.get('transactionId');
  const workspaceId=url.searchParams.get('workspaceId');
  if(!transactionId)return NextResponse.json({error:'Transaction is required.'},{status:400});

  let documentQuery=s.from('documents').select('id,workspace_id,status,source_deleted_at,storage_path,source_sha256,byte_size,mime_type').eq('id',id);
  if(workspaceId)documentQuery=documentQuery.eq('workspace_id',workspaceId);
  const {data:document,error:documentError}=await documentQuery.maybeSingle();
  if(documentError)return NextResponse.json({error:'Could not authorize source evidence.'},{status:503});
  if(!document)return NextResponse.json({error:'Statement not found.'},{status:404});
  if(document.status==='completed'||document.source_deleted_at)return NextResponse.json({error:'Original files and source previews are removed after successful processing.',code:'source_removed'},{status:410,headers:{'Cache-Control':'private, no-store'}});

  const {data:transaction,error:transactionError}=await s.from('transactions')
    .select('id,document_id,source_page,source_bbox')
    .eq('id',transactionId)
    .eq('document_id',document.id)
    .maybeSingle();
  if(transactionError)return NextResponse.json({error:'Could not authorize transaction evidence.'},{status:503});
  if(!transaction)return NextResponse.json({error:'Transaction not found.'},{status:404});
  if(!transaction.source_page||!transaction.source_bbox)return NextResponse.json({error:'Precise source crop is unavailable for this row.'},{status:404});

  if (document.mime_type !== 'application/pdf' || transaction.source_bbox.coordinate_system !== 'pdf_points_bottom_left') {
    return NextResponse.json({error:'Use the original page to inspect this source row.'},{status:404});
  }
  if (!document.storage_path || !document.source_sha256 || !Number.isSafeInteger(document.byte_size) ||
      document.byte_size < 1 || document.byte_size > 25 * 1024 * 1024) {
    return NextResponse.json({error:'Precise source crop is unavailable for this row.'},{status:404});
  }

  try {
    const source = await s.storage.from('bank-statements').download(document.storage_path);
    if (source.error || !source.data || source.data.size !== document.byte_size) {
      return NextResponse.json({error:'Could not open the source.'},{status:503});
    }
    const {renderStructuredStatementCrop} = await import('@/lib/processing/source-rendering');
    const image = await renderStructuredStatementCrop(Buffer.from(await source.data.arrayBuffer()),
      {byteSize:document.byte_size,sha256:document.source_sha256},transaction.source_page,transaction.source_bbox);
    if (!image) return NextResponse.json({error:'Precise source crop is unavailable for this row.'},{status:404});
    return new NextResponse(Uint8Array.from(image),{headers:{
      'Content-Type':'image/png','Cache-Control':'private, no-store',
      'Content-Disposition':'inline; filename="transaction-source.png"',
    }});
  } catch (error) {
    if (error instanceof Error && error.name === 'PasswordException') {
      return NextResponse.json({error:'Use the original page to inspect this protected source.'},{status:404});
    }
    return NextResponse.json({error:'Could not render the source crop.'},{status:503});
  }
}
