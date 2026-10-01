type AuditClient={
 rpc:(name:string,args:Record<string,unknown>)=>PromiseLike<{error:{code?:string;message?:string}|null}>;
};

export async function recordAudit(
 client:AuditClient,
 event:{
  workspaceId:string;
  action:string;
  entityType:string;
  entityId?:string|null;
  metadata?:Record<string,unknown>;
 }
){
 try{
  const {error}=await client.rpc('record_workspace_audit',{
   p_workspace_id:event.workspaceId,
   p_action:event.action,
   p_entity_type:event.entityType,
   p_entity_id:event.entityId||null,
   p_metadata:event.metadata||{},
  });
  if(error)console.error('workspace_audit_failed',{action:event.action,code:error.code});
 }catch(error){
  console.error('workspace_audit_unavailable',{
   action:event.action,
   error:error instanceof Error?error.message:'unknown',
  });
 }
}
