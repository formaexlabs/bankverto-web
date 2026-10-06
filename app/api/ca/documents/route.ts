import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {NextResponse} from 'next/server';
import {recordAudit} from '@/lib/audit';
import {createClient} from '@/lib/supabase/server';

async function currentWorkspace(s:any,requested?:string){ const {data,error}=await s.rpc('get_user_ca_workspaces'); if(error) return {error:NextResponse.json({error:'Could not resolve CA workspace'},{status:500})}; const workspace=requested?(data||[]).find((w:any)=>w.workspace_id===requested):(data||[]).find((w:any)=>w.role==='admin'||w.role==='owner')||(data||[])[0]; return {workspace:workspace||null}; }
export async function GET(req:Request){
 const s=await createClient(); const {data:{user}}=await s.auth.getUser();
 if(!user) return NextResponse.json({error:'Authentication required'},{status:401});
 const {workspace,error}=await currentWorkspace(s,requestedCAWorkspace(req)); if(error) return error;
 if(!workspace) return NextResponse.json({error:'CA Workspace not found'},{status:404});
 const requestedClientId=new URL(req.url).searchParams.get('clientId');
 const manager=workspace.role==='admin'||workspace.role==='owner';
 if(!manager && requestedClientId && requestedClientId!==workspace.client_id)return NextResponse.json({error:'Client access denied'},{status:403});
 const clientId=manager?requestedClientId:workspace.client_id;
 if(clientId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clientId))return NextResponse.json({error:'Invalid client.'},{status:400});
 let q=s.from('documents').select(`id,original_filename,mime_type,byte_size,status,password_required,password_supplied_at,error_code,error_message,page_count,created_at,updated_at,client_documents${clientId?'!inner':''}(client_id,ca_clients(id,name,email,status))`).eq('workspace_id',workspace.workspace_id).order('created_at',{ascending:false}).limit(200);
 if(clientId) q=q.eq('client_documents.client_id',clientId);
 const [{data,error:dbError},directory]=await Promise.all([q,manager?s.from('ca_clients').select('id,name,status,deletion_started_at').eq('workspace_id',workspace.workspace_id).order('name'):Promise.resolve({data:[],error:null})]);
 if(dbError) return NextResponse.json({error:'Could not load CA documents'},{status:500});
 if(directory.error)return NextResponse.json({error:'Could not load the client directory.'},{status:503});
 if(manager&&clientId&&!directory.data?.some((client:{id:string})=>client.id===clientId))return NextResponse.json({error:'Client not found in this practice.'},{status:404});
 return NextResponse.json({workspace,documents:data||[],clients:directory.data||[]});
}

export async function POST(req:Request){
 const s=await createClient(); const {data:{user}}=await s.auth.getUser();
 if(!user) return NextResponse.json({error:'Authentication required'},{status:401});
 const {workspace,error}=await currentWorkspace(s,requestedCAWorkspace(req)); if(error) return error;
 if(!workspace) return NextResponse.json({error:'CA Workspace not found'},{status:404});
 const body=await req.json().catch(()=>null) as any;
 const documentId=typeof body?.documentId==='string'?body.documentId:'';
 const clientId=typeof body?.clientId==='string'?body.clientId:'';
 if(!documentId||!clientId) return NextResponse.json({error:'documentId and clientId are required'},{status:400});
 if(!['admin','owner'].includes(workspace.role))return NextResponse.json({error:'Workspace manager access required.'},{status:403});
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(!uuid.test(documentId)||!uuid.test(clientId))return NextResponse.json({error:'Select a valid statement and client.'},{status:400});
 const scoped=await s.from('documents').select('id').eq('id',documentId).eq('workspace_id',workspace.workspace_id).maybeSingle();
 if(scoped.error)return NextResponse.json({error:'Could not verify statement access.'},{status:503});
 if(!scoped.data)return NextResponse.json({error:'Statement not found in this practice.'},{status:404});
 const result=await s.rpc('assign_ca_document_client',{p_document_id:documentId,p_client_id:clientId});
 if(result.error){
   const message=String(result.error.message||'');
   const status=message.includes('not_found')?404:message.includes('access_denied')?403:400;
   return NextResponse.json({error:'Could not assign document to client',code:status===404?'not_found':status===403?'access_denied':'invalid_request'},{status});
 }
 void recordAudit(s,{workspaceId:workspace.workspace_id,action:'ca_document_client_assigned',entityType:'document',entityId:documentId,metadata:{client_id:clientId}});
 return NextResponse.json({ok:true});
}
