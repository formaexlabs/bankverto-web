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

  let documentQuery=s.from('documents').select('id,workspace_id,status,source_deleted_at').eq('id',id);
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

  const processingUrl=(process.env.PROCESSING_API_URL||'https://bankverto-processing.vercel.app').replace(/\/$/,'');
  const secret=process.env.PROCESSING_SHARED_SECRET;
  if(!secret)return NextResponse.json({error:'Source crop service is not configured.'},{status:503});

  try{
    const response=await fetch(processingUrl+'/v1/internal/source-crop',{
      method:'POST',
      headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},
      body:JSON.stringify({document_id:document.id,transaction_id:transaction.id}),
      cache:'no-store',
      signal:AbortSignal.timeout(30000),
    });
    if(response.status===404)return NextResponse.json({error:'Precise source crop is unavailable for this row.'},{status:404});
    if(!response.ok)return NextResponse.json({error:'Could not render the source crop.'},{status:response.status===422?422:503});
    const image=await response.arrayBuffer();
    return new NextResponse(image,{
      status:200,
      headers:{
        'Content-Type':'image/png',
        'Cache-Control':'private, no-store',
        'Content-Disposition':'inline; filename="transaction-source.png"',
      },
    });
  }catch{
    return NextResponse.json({error:'Could not reach the source crop service.'},{status:503});
  }
}
