import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {deleteStatement,removeStoredObject} from '@/lib/delete-statement';

type Context={params:Promise<{id:string}>};
const validId=(id:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

async function ownerClient(id:string){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return {response:NextResponse.json({error:'Authentication required.'},{status:401})};
 if(!validId(id))return {response:NextResponse.json({error:'Invalid workspace.'},{status:400})};
 const {data:workspace,error}=await s.from('workspaces').select('id,name,deleted_at').eq('id',id).eq('owner_id',user.id).eq('workspace_type','ca').maybeSingle();
 if(error)return {response:NextResponse.json({error:'Could not verify workspace access. Please retry.'},{status:503})};
 if(!workspace)return {response:NextResponse.json({error:'Only the owner can manage this CA workspace.'},{status:403})};
 return {s,user,workspace};
}

export async function PATCH(request:Request,context:Context){
 const {id}=await context.params;const access=await ownerClient(id);if(access.response)return access.response;
 const body=await request.json().catch(()=>null);const name=typeof body?.name==='string'?body.name.trim():'';
 if(name.length<2||name.length>100)return NextResponse.json({error:'Workspace name must be 2–100 characters.'},{status:400});
 const {data,error}=await access.s.rpc('rename_ca_workspace',{p_workspace:id,p_name:name});
 if(error)return NextResponse.json({error:error.message?.includes('deletion_in_progress')?'Deletion has started. Resume deletion to finish.':'Could not rename this practice. Please retry.'},{status:409});
 return NextResponse.json({name:data,workspaceId:id});
}

export async function DELETE(request:Request,context:Context){
 const {id}=await context.params;const access=await ownerClient(id);if(access.response)return access.response;
 if(access.workspace.deleted_at)return NextResponse.json({deleted:true,alreadyDeleted:true});
 const body=await request.json().catch(()=>null);
 if(typeof body?.confirmation!=='string'||body.confirmation!==access.workspace.name)return NextResponse.json({error:'Type the exact workspace name to confirm deletion.'},{status:400});
 const {data:prepared,error}=await access.s.rpc('prepare_ca_workspace_deletion',{p_workspace:id,p_confirmation:body.confirmation});
 if(error){
  const code=error.message||'';
  const message=code.includes('review_period_locked')?'Reopen signed statements and locked review periods before deleting this practice.':code.includes('jobs_active')?'Statement processing or an export is still running. Wait for it to finish, then retry.':code.includes('subscription_active')?'Cancel the practice subscription before deleting this workspace.':code.includes('payment_pending')?'A payment is pending. Wait for it to finish before deleting this workspace.':code.includes('name_confirmation')?'The workspace name changed. Refresh and confirm the current name.':'Could not start workspace deletion. Please retry.';
  return NextResponse.json({error:message},{status:409});
 }
 if(prepared?.deleted)return NextResponse.json({deleted:true,alreadyDeleted:true});
 const removedExports:string[]=[];
 for(const doc of prepared?.documents||[]){
  const result=await deleteStatement(access.s,access.user.id,doc.id,id,id,true);
  if(!result.ok)return NextResponse.json({error:result.error,pending:true},{status:result.status});
 }
 try{
  for(const item of prepared?.exports||[]){
   if(!item.storage_path?.startsWith(id+'/'+item.id+'/'))throw Error('export_scope_invalid');
   await removeStoredObject(access.s,'bankverto-exports',item.storage_path);
   removedExports.push(item.id);
  }
 }catch{return NextResponse.json({error:'Could not remove practice export files. Retry deletion to finish.',pending:true},{status:503})}
 const {data:finished,error:finishError}=await access.s.rpc('finish_ca_workspace_deletion',{p_workspace:id,p_removed_exports:removedExports});
 if(finishError)return NextResponse.json({error:'Files were removed, but workspace cleanup could not finish. Retry deletion to complete it.',pending:true},{status:503});
 return NextResponse.json({deleted:Boolean(finished?.deleted),remaining:finished?.remaining||0});
}
