import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase/admin";

const currentWorkspace=async(s:any,requested?:string)=>{const {data,error}=await s.rpc("get_user_ca_workspaces");if(error)return null;const w=requested?(data||[]).find((x:any)=>x.workspace_id===requested):(data||[]).find((x:any)=>x.role==="admin"||x.role==="owner")||(data||[])[0];return w?{id:w.workspace_id,role:w.role,clientId:w.client_id||null}:null;};
export async function GET(request:Request){
 const {createClient}=await import("@/lib/supabase/server");
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const workspace=await currentWorkspace(s,requestedCAWorkspace(request));if(!workspace)return NextResponse.json({error:"CA Workspace not found"},{status:404});
 let query=s.from("ca_clients").select("id,name,email,status,created_at").eq("workspace_id",workspace.id).order("created_at",{ascending:false});
 if(!["admin","owner"].includes(workspace.role)){
  if(!workspace.clientId)return NextResponse.json({clients:[]});
  query=query.eq("id",workspace.clientId);
 }
 const {data:clients,error}=await query;
 if(error)return NextResponse.json({error:"Could not load clients"},{status:500});
 return NextResponse.json({clients:clients||[]});
}
export async function POST(request:Request){
 const {createClient}=await import("@/lib/supabase/server");
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const workspace=await currentWorkspace(s,requestedCAWorkspace(request));if(!workspace)return NextResponse.json({error:"CA Workspace not found"},{status:404});
 const manager=await s.rpc("is_ca_workspace_manager",{p_workspace_id:workspace.id});
 if(manager.error||!manager.data)return NextResponse.json({error:"Workspace manager access required."},{status:403});
 const body=await request.json().catch(()=>null) as {name?:unknown,email?:unknown}|null;
 const name=typeof body?.name==="string"?body.name.trim():"";
 const email=typeof body?.email==="string"?body.email.trim().toLowerCase():null;
 if(name.length<1||name.length>200)return NextResponse.json({error:"Client name must be between 1 and 200 characters."},{status:400});
 if(email&&email.length>320)return NextResponse.json({error:"Invalid client email."},{status:400});
 const limitCheck=await s.rpc("enforce_ca_workspace_limits",{p_workspace_id:workspace.id,p_add_client:true,p_add_seat:false});
 if(limitCheck.error)return NextResponse.json({error:"Client limit reached or CA subscription is inactive."},{status:403});
 const {data:client,error}=await s.from("ca_clients").insert({workspace_id:workspace.id,name,email,status:"active"}).select("id,name,email,status,created_at").single();
 if(error)return NextResponse.json({error:"Could not create client."},{status:500});
 await createAdminClient().from("audit_logs").insert({workspace_id:workspace.id,actor_id:user.id,action:"client_created",entity_type:"ca_client",entity_id:client.id,metadata:{email}});
 return NextResponse.json({client},{status:201});
}
