import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {NextResponse} from "next/server";
import {deleteStatement,removeStoredObject} from "@/lib/delete-statement";
import {recordAudit} from "@/lib/audit";

const currentWorkspace=async(s:any,requested?:string)=>{const {data,error}=await s.rpc("get_user_ca_workspaces");if(error)return null;const w=requested?(data||[]).find((x:any)=>x.workspace_id===requested):(data||[]).find((x:any)=>x.role==="admin"||x.role==="owner")||(data||[])[0];return w?{id:w.workspace_id,role:w.role,clientId:w.client_id||null}:null;};
export async function GET(request:Request){
 const {createClient}=await import("@/lib/supabase/server");
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const workspace=await currentWorkspace(s,requestedCAWorkspace(request));if(!workspace)return NextResponse.json({error:"CA Workspace not found"},{status:404});
 let query=s.from("ca_clients").select("id,name,email,pan_gstin,default_fy_start,status,created_at,deletion_started_at").eq("workspace_id",workspace.id).order("created_at",{ascending:false});
 if(!["admin","owner"].includes(workspace.role)){
  if(!workspace.clientId)return NextResponse.json({clients:[],workspaceId:workspace.id,canManageClients:false});
  query=query.eq("id",workspace.clientId);
 }
 const {data:clients,error}=await query;
 if(error)return NextResponse.json({error:"Could not load clients"},{status:500});
 return NextResponse.json({clients:clients||[],workspaceId:workspace.id,canManageClients:["admin","owner"].includes(workspace.role)});
}
export async function POST(request:Request){
 const {createClient}=await import("@/lib/supabase/server");
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const workspace=await currentWorkspace(s,requestedCAWorkspace(request));if(!workspace)return NextResponse.json({error:"CA Workspace not found"},{status:404});
 const manager=await s.rpc("is_ca_workspace_manager",{p_workspace_id:workspace.id});
 if(manager.error||!manager.data)return NextResponse.json({error:"Workspace manager access required."},{status:403});
 const body=await request.json().catch(()=>null) as {name?:unknown,email?:unknown,panGstin?:unknown,defaultFyStart?:unknown}|null;
 const name=typeof body?.name==="string"?body.name.trim():"";
 const email=typeof body?.email==="string"?body.email.trim().toLowerCase():null;
 const panGstin=typeof body?.panGstin==="string"&&body.panGstin.trim()?body.panGstin.trim().toUpperCase():null;
 const defaultFyStart=typeof body?.defaultFyStart==="number"&&Number.isInteger(body.defaultFyStart)?body.defaultFyStart:2025;
 if(name.length<1||name.length>200)return NextResponse.json({error:"Client name must be between 1 and 200 characters."},{status:400});
 if(email&&email.length>320)return NextResponse.json({error:"Invalid client email."},{status:400});
 const limitCheck=await s.rpc("enforce_ca_workspace_limits",{p_workspace_id:workspace.id,p_add_client:true,p_add_seat:false});
 if(limitCheck.error)return NextResponse.json({error:"Client limit reached or CA subscription is inactive."},{status:403});
 const {data:client,error}=await s.from("ca_clients").insert({workspace_id:workspace.id,name,email,pan_gstin:panGstin,default_fy_start:defaultFyStart,status:"active"}).select("id,name,email,pan_gstin,default_fy_start,status,created_at,deletion_started_at").single();
 if(error)return NextResponse.json({error:"Could not create client."},{status:500});
 void recordAudit(s,{workspaceId:workspace.id,action:"client_created",entityType:"ca_client",entityId:client.id,metadata:{email}});
 return NextResponse.json({client},{status:201});
}

export async function DELETE(request:Request){
 const {createClient}=await import("@/lib/supabase/server");
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const requested=requestedCAWorkspace(request);
 if(!requested)return NextResponse.json({error:"Select a CA workspace before deleting a client."},{status:400});
 const workspace=await currentWorkspace(s,requested);
 if(!workspace)return NextResponse.json({error:"CA workspace not found."},{status:404});
 if(!["admin","owner"].includes(workspace.role))return NextResponse.json({error:"Workspace manager access required."},{status:403});
 const manager=await s.rpc("is_ca_workspace_manager",{p_workspace_id:workspace.id});
 if(manager.error||!manager.data)return NextResponse.json({error:"Workspace manager access required."},{status:403});
 const body=await request.json().catch(()=>null) as {clientId?:unknown}|null;
 const clientId=typeof body?.clientId==="string"?body.clientId:"";
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clientId))return NextResponse.json({error:"Select a valid client."},{status:400});
 const prepared=await s.rpc("prepare_ca_client_deletion",{p_workspace:workspace.id,p_client:clientId});
 if(prepared.error){
  const code=prepared.error.message||"";
  const message=code.includes('locked')?'Reopen the client’s signed-off statements and review periods before deleting them.':code.includes('client_export_processing')?'An export for this client is still running. Wait for it to finish, then retry.':code.includes('client_manager_assignment')?'Remove the client assignment from practice managers before deleting this client.':'Could not start client deletion. Please retry.';
  return NextResponse.json({error:message},{status:409});
 }
 if(prepared.data?.missing)return NextResponse.json({deleted:true,alreadyDeleted:true});
 let statementsDeleted=0;
 for(const doc of prepared.data?.documents||[]){
  const result=await deleteStatement(s,user.id,doc.id,workspace.id,workspace.id);
  if(!result.ok)return NextResponse.json({error:result.error,statementsDeleted,pending:true},{status:result.status});
  statementsDeleted++;
 }
 const removedExports:string[]=[];
 try{
  const exports=prepared.data?.exports||[];
  for(const item of exports){
   if(item.storage_path){
    if(!item.storage_path.startsWith(workspace.id+'/'+item.id+'/'))throw Error('export_path_scope_invalid');
    await removeStoredObject(s,'bankverto-exports',item.storage_path);
   }
   removedExports.push(item.id);
  }
 }catch{return NextResponse.json({error:'Some export files could not be removed. Retry client deletion to finish.',pending:true,statementsDeleted},{status:503});}
 const finished=await s.rpc('finish_ca_client_deletion',{p_workspace:workspace.id,p_client:clientId,p_removed_exports:removedExports});
 if(finished.error)return NextResponse.json({error:'Could not finish client deletion. Retry to continue from the remaining records.',pending:true,statementsDeleted},{status:503});
 return NextResponse.json({...finished.data,statementsDeleted},{status:finished.data?.pending?202:200});
}
