import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {createClient} from "@/lib/supabase/server";

async function currentWorkspace(s:any,requested?:string){ const {data,error}=await s.rpc("get_user_ca_workspaces"); if(error)return null; const w=requested?(data||[]).find((x:any)=>x.workspace_id===requested):(data||[]).find((x:any)=>x.role==="admin"||x.role==="owner")||(data||[])[0]; return w?{id:w.workspace_id,role:w.role}:null; }
async function managerWorkspace(s:any,requested?:string){
 const w=await currentWorkspace(s,requested);if(!w)return null;
 const {data}=await s.rpc("is_ca_workspace_manager",{p_workspace_id:w.id});
 return data?w:null;
}
export async function GET(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const w=await managerWorkspace(s,requestedCAWorkspace(request));if(!w)return NextResponse.json({error:"CA Workspace manager access required."},{status:403});
 const {data,error}=await s.rpc("get_ca_team_directory",{p_workspace_id:w.id});if(error)return NextResponse.json({error:"Could not load team"},{status:500});
 return NextResponse.json({team:data||[]});
}
export async function PATCH(req:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const w=await managerWorkspace(s,requestedCAWorkspace(req));if(!w)return NextResponse.json({error:"CA Workspace manager access required."},{status:403});
 const b=await req.json().catch(()=>null) as any;const memberId=typeof b?.userId==="string"?b.userId:"";const clientId=b?.clientId===null?null:(typeof b?.clientId==="string"?b.clientId:"");
 if(!memberId||clientId==="")return NextResponse.json({error:"Invalid member or client."},{status:400});
 const {data:member}=await s.from("workspace_members").select("user_id,client_id,role").eq("workspace_id",w.id).eq("user_id",memberId).maybeSingle();
 if(!member)return NextResponse.json({error:"Member not found."},{status:404});
 if(["owner","admin"].includes(member.role))return NextResponse.json({error:"Manager assignments cannot be changed here."},{status:400});
 if(clientId){const {data:client}=await s.from("ca_clients").select("id").eq("id",clientId).eq("workspace_id",w.id).maybeSingle();if(!client)return NextResponse.json({error:"Client not found."},{status:400});}
 const {error}=await createAdminClient().from("workspace_members").update({client_id:clientId}).eq("workspace_id",w.id).eq("user_id",memberId).eq("role","user");
 if(error)return NextResponse.json({error:"Could not assign client."},{status:500});
 await createAdminClient().from("audit_logs").insert({workspace_id:w.id,actor_id:user.id,action:"team_member_client_assigned",entity_type:"workspace_member",entity_id:memberId,metadata:{client_id:clientId}});
 return NextResponse.json({ok:true});
}

export async function DELETE(req:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const w=await managerWorkspace(s,requestedCAWorkspace(req));if(!w)return NextResponse.json({error:"CA Workspace manager access required."},{status:403});
 const userId=new URL(req.url).searchParams.get("userId")||"";
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId))return NextResponse.json({error:"Invalid member."},{status:400});
 const result=await s.rpc("remove_ca_workspace_member",{p_workspace_id:w.id,p_user_id:userId});
 if(result.error){
  const message=String(result.error.message||"");
  if(message.includes("manager_removal_denied"))return NextResponse.json({error:"Owners and managers cannot be removed here."},{status:409});
  if(message.includes("member_not_found"))return NextResponse.json({error:"Member not found."},{status:404});
  return NextResponse.json({error:"Could not remove member."},{status:400});
 }
 await createAdminClient().from("audit_logs").insert({workspace_id:w.id,actor_id:user.id,action:"team_member_removed",entity_type:"workspace_member",entity_id:userId,metadata:{}});
 return NextResponse.json({ok:true});
}
