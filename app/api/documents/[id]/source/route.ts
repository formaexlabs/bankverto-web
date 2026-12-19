import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  const s=await createClient();const {data:{user}}=await s.auth.getUser();
  if(!user)return NextResponse.json({error:'Sign in to view the source.'},{status:401});
  const {id}=await params;
  if(!UUID.test(id))return NextResponse.json({error:'Statement not found.'},{status:404});
  const workspaceId=new URL(request.url).searchParams.get('workspaceId');
  if(workspaceId&&!UUID.test(workspaceId))return NextResponse.json({error:'Statement not found.'},{status:404});
  let query=s.from('documents').select('workspace_id,storage_path,mime_type,original_filename,status,source_deleted_at').eq('id',id);
  if(workspaceId)query=query.eq('workspace_id',workspaceId);
  const {data:doc,error}=await query.maybeSingle();
  if(error)return NextResponse.json({error:'Could not open the source. Try again.'},{status:503});
  if(!doc)return NextResponse.json({error:'Statement not found.'},{status:404});

  // Row-level security already limited the read above. Enforce the same boundary in application
  // code before any signed URL exists, so a policy regression cannot expose another workspace's file.
  const {data:workspace,error:workspaceError}=await s.from('workspaces').select('workspace_type,owner_id').eq('id',doc.workspace_id).maybeSingle();
  if(workspaceError)return NextResponse.json({error:'Could not open the source. Try again.'},{status:503});
  if(!workspace)return NextResponse.json({error:'Statement not found.'},{status:404});
  let allowed=false;
  if(workspace.workspace_type==='personal')allowed=workspace.owner_id===user.id;
  else if(workspace.workspace_type==='ca'){
    const [memberships,admin]=await Promise.all([s.rpc('get_user_ca_workspaces'),s.rpc('is_admin')]);
    if(memberships.error||admin.error)return NextResponse.json({error:'Could not open the source. Try again.'},{status:503});
    allowed=(Array.isArray(memberships.data)?memberships.data:[]).some((w:{workspace_id:string})=>w.workspace_id===doc.workspace_id)||admin.data===true;
  }
  if(!allowed)return NextResponse.json({error:'You do not have access to this statement.'},{status:403,headers:{'Cache-Control':'private, no-store'}});

  if(doc.status==='completed'||doc.source_deleted_at)return NextResponse.json({error:'Original files are deleted after successful processing. Compare extracted records with your own copy.',code:'source_removed'},{status:410,headers:{'Cache-Control':'private, no-store'}});
  const {data,error:storageError}=await s.storage.from('bank-statements').createSignedUrl(doc.storage_path,120);
  if(storageError||!data)return NextResponse.json({error:'Could not open the source file. Try again.'},{status:503});
  return NextResponse.json({url:data.signedUrl,mime:doc.mime_type,filename:doc.original_filename},{headers:{'Cache-Control':'private, no-store'}});
}
