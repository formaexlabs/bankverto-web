import 'server-only';
import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {createClient} from '@/lib/supabase/server';

/** Scoped caller, checked at route layer and again by SECURITY DEFINER RPCs. */
export async function caInvoiceContext(request:Request){
 const s=await createClient();
 const {data:{user}}=await s.auth.getUser();
 if(!user)return null;
 const {data:memberships,error}=await s.rpc('get_user_ca_workspaces');
 if(error||!Array.isArray(memberships))return null;
 const requested=requestedCAWorkspace(request);
 const w=requested?memberships.find(x=>x.workspace_id===requested):
  memberships.find(x=>x.role==='owner'||x.role==='admin');
 if(!w||!['owner','admin'].includes(w.role))return null;
 const {data:manager,error:permissionError}=await s.rpc('is_ca_workspace_manager',{p_workspace_id:w.workspace_id});
 if(permissionError||manager!==true)return null;
 return {s,user,workspaceId:w.workspace_id as string};
}
