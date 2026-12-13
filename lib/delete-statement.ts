import 'server-only';
import {recordAudit} from './audit';

type DeleteResult={ok:true;alreadyDeleted?:boolean}|{ok:false;error:string;status:number};
const failure=(error:string,status=503):DeleteResult=>({ok:false,error,status});

export async function removeStoredObject(s:any,bucket:string,path:string){
 if(!path)return;
 const storage=s.storage.from(bucket);
 const removed=await storage.remove([path]);
 if(removed.error)throw Error('storage_delete_failed');
 if((removed.data||[]).some((item:{name?:string})=>item.name===path))return;
 const parts=path.split('/');const filename=parts.pop();
 const check=await storage.list(parts.join('/'),{limit:100,search:filename});
 if(check.error||(check.data||[]).some((item:{name?:string})=>item.name===filename))throw Error('storage_delete_verification_failed');
}

/** A supplied authorizedWorkspace is an internal manager authorization result. */
export async function deleteStatement(s:any,userId:string,id:string,expectedWorkspace?:string,authorizedWorkspace?:string,deletionReserved=false):Promise<DeleteResult>{
 try{
  let query=s.from('documents').select('id,workspace_id,storage_path').eq('id',id);
  if(expectedWorkspace)query=query.eq('workspace_id',expectedWorkspace);
  const lookup=await query.maybeSingle();
  if(lookup.error)return failure('Could not load the statement. Please retry.');
  if(!lookup.data)return {ok:true,alreadyDeleted:true};
  const doc=lookup.data;
  if(authorizedWorkspace!==doc.workspace_id){
   const ca=await s.rpc('get_user_ca_workspaces');
   if(ca.error)return failure('Could not verify workspace access. Please retry.');
   const practice=(ca.data||[]).find((w:{workspace_id:string})=>w.workspace_id===doc.workspace_id);
   if(practice){
    if(!['admin','owner'].includes(practice.role))return failure('A practice manager must delete shared statements.',403);
   }else{
    const personal=await s.from('workspaces').select('id').eq('id',doc.workspace_id).eq('owner_id',userId).eq('workspace_type','personal').maybeSingle();
    if(personal.error)return failure('Could not verify workspace access. Please retry.');
    if(!personal.data)return {ok:true,alreadyDeleted:true};
   }
  }
  const review=await s.rpc('get_document_review_state',{p_document:id});
  if(review.error)return failure('Could not check the review status. Please retry.');
  if(review.data?.signed_at||review.data?.period_locked)return failure('Reopen the statement or its review period before deleting it.',409);
  if(!deletionReserved){
   const reserved=await s.rpc('set_document_deletion_intent',{p_document:id,p_deleting:true});
   if(reserved.error)return failure(reserved.error.message?.includes('locked')?'Reopen the review before deleting this statement.':'Could not start deletion. Please retry.',409);
  }
  const hasServiceAdminEnv = Boolean(
   process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
  const admin = hasServiceAdminEnv
   ? await import('./supabase/service-admin').then((m) => (m.serviceAdminConfigured() ? m.createServiceAdmin() : null)).catch(() => null)
   : null;
  try{
   await removeStoredObject(admin ?? s,'bank-statements',doc.storage_path||'');
  }catch{
   // Keep the reservation while storage state is uncertain. A retry resumes;
   // new sign-offs must not attach to a source that may already be removed.
   return failure('Could not remove the source file. Retry deletion to finish.');
  }
  if (admin) {
   await admin.from('statement_source_cleanup').delete().eq('document_id', id).then(() => undefined, () => undefined);
  }
  const removed=await s.from('documents').delete().eq('id',id).eq('workspace_id',doc.workspace_id).select('id').maybeSingle();
  if(removed.error)return failure('The source file was removed, but the statement record could not be deleted. Retry to finish.');
  if(!removed.data)return {ok:true,alreadyDeleted:true};
  await recordAudit(s,{workspaceId:doc.workspace_id,action:'document.deleted',entityType:'document',entityId:id});
  return {ok:true};
 }catch{return failure('Could not complete deletion. Retry to finish.');}
}
