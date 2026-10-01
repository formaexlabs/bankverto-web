import 'server-only';
import {createAdminClient} from '@/lib/supabase/admin';

type SessionClient={
 auth:{getUser:()=>Promise<{data:{user:{id:string}|null}}>}
};

export async function recordAudit(
 client:SessionClient,
 event:{
  workspaceId:string;
  action:string;
  entityType:string;
  entityId?:string|null;
  metadata?:Record<string,unknown>;
 }
){
 try{
  const {data:{user}}=await client.auth.getUser();
  if(!user)return;
  const admin=createAdminClient();
  const {error}=await admin.from('audit_logs').insert({
   workspace_id:event.workspaceId,
   actor_id:user.id,
   action:event.action,
   entity_type:event.entityType,
   entity_id:event.entityId||null,
   metadata:event.metadata||{},
  });
  if(error)console.error('workspace_audit_failed',{action:event.action,code:error.code});
 }catch(error){
  console.error('workspace_audit_unavailable',{
   action:event.action,
   error:error instanceof Error?error.message:'unknown',
  });
 }
}
