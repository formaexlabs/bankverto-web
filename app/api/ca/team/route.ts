import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {NextResponse} from "next/server";
import {recordAudit} from "@/lib/audit";
import {createClient} from "@/lib/supabase/server";

async function currentWorkspace(s:any,requested?:string){ const {data,error}=await s.rpc("get_user_ca_workspaces"); if(error)return null; const w=requested?(data||[]).find((x:any)=>x.workspace_id===requested):(data||[]).find((x:any)=>x.role==="admin"||x.role==="owner")||(data||[])[0]; return w?{id:w.workspace_id,role:w.role}:null; }
async function managerWorkspace(s:any,requested?:string){
 const w=await currentWorkspace(s,requested);if(!w)return null;
 const {data}=await s.rpc("is_ca_workspace_manager",{p_workspace_id:w.id});
 return data?w:null;
}
async function feature(s:any,userId:string,workspaceId:string,key:string){const {data,error}=await s.rpc("has_plan_feature",{p_user_id:userId,p_workspace_id:workspaceId,p_feature_key:key});return error?null:data===true;}
export async function GET(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const w=await managerWorkspace(s,requestedCAWorkspace(request));if(!w)return NextResponse.json({error:"CA Workspace manager access required.",code:"access_denied"},{status:403});
 const enabled=await feature(s,user.id,w.id,"team_roles");if(enabled===null)return NextResponse.json({error:"Plan access could not load. Retry shortly."},{status:503});if(!enabled)return NextResponse.json({error:"Team management requires CA Practice or higher.",code:"plan_required"},{status:403});
 const {data,error}=await s.rpc("get_ca_team_directory",{p_workspace_id:w.id});if(error)return NextResponse.json({error:"Could not load team"},{status:500});
 return NextResponse.json({team:data||[]});
}
export async function PATCH(req:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const w=await managerWorkspace(s,requestedCAWorkspace(req));if(!w)return NextResponse.json({error:"CA Workspace manager access required.",code:"access_denied"},{status:403});
 const enabled=await feature(s,user.id,w.id,"client_assignment");if(enabled===null)return NextResponse.json({error:"Plan access could not load. Retry shortly."},{status:503});if(!enabled)return NextResponse.json({error:"Client assignment requires CA Practice or higher.",code:"plan_required"},{status:403});
 const b=await req.json().catch(()=>null) as any;
 const memberId=typeof b?.userId==="string"?b.userId:"";
 const clientId=b?.clientId===null?null:(typeof b?.clientId==="string"?b.clientId:"");
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 if(!uuid.test(memberId)||(clientId!==null&&!uuid.test(clientId)))return NextResponse.json({error:"Invalid member or client."},{status:400});
 const result=await s.rpc("assign_ca_workspace_member_client",{p_workspace_id:w.id,p_user_id:memberId,p_client_id:clientId});
 if(result.error){
  const message=String(result.error.message||"");
  if(message.includes("member_not_found"))return NextResponse.json({error:"Member not found."},{status:404});
  if(message.includes("client_not_found"))return NextResponse.json({error:"Client not found or inactive."},{status:400});
  if(message.includes("manager_assignment_denied"))return NextResponse.json({error:"Manager assignments cannot be changed here."},{status:409});
  if(message.includes("workspace_manager_required"))return NextResponse.json({error:"CA Workspace manager access required.",code:"access_denied"},{status:403});
  if(message.includes("client_assignment_plan_required"))return NextResponse.json({error:"Client assignment requires CA Practice or higher.",code:"plan_required"},{status:403});
  return NextResponse.json({error:"Could not assign client."},{status:500});
 }
 void recordAudit(s,{workspaceId:w.id,action:"team_member_client_assigned",entityType:"workspace_member",entityId:memberId,metadata:{client_id:clientId}});
 return NextResponse.json({ok:true,assignment:result.data});
}

export async function DELETE(req:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const w=await managerWorkspace(s,requestedCAWorkspace(req));if(!w)return NextResponse.json({error:"CA Workspace manager access required.",code:"access_denied"},{status:403});
 const enabled=await feature(s,user.id,w.id,"team_roles");if(enabled===null)return NextResponse.json({error:"Plan access could not load. Retry shortly."},{status:503});if(!enabled)return NextResponse.json({error:"Team management requires CA Practice or higher.",code:"plan_required"},{status:403});
 const userId=new URL(req.url).searchParams.get("userId")||"";
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId))return NextResponse.json({error:"Invalid member."},{status:400});
 const result=await s.rpc("remove_ca_workspace_member",{p_workspace_id:w.id,p_user_id:userId});
 if(result.error){
  const message=String(result.error.message||"");
  if(message.includes("manager_removal_denied"))return NextResponse.json({error:"Owners and managers cannot be removed here."},{status:409});
  if(message.includes("member_not_found"))return NextResponse.json({error:"Member not found."},{status:404});
  return NextResponse.json({error:"Could not remove member."},{status:400});
 }
 void recordAudit(s,{workspaceId:w.id,action:"team_member_removed",entityType:"workspace_member",entityId:userId,metadata:{}});
 return NextResponse.json({ok:true});
}

