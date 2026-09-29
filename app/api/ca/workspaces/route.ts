import {NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {createClient} from "@/lib/supabase/server";
export async function GET(){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const {data,error}=await s.rpc("get_user_ca_workspaces");if(error)return NextResponse.json({error:"Could not load CA workspaces"},{status:500});
 return NextResponse.json({workspaces:data||[]});
}
export async function POST(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const body=await request.json().catch(()=>null);const name=typeof body?.name==="string"?body.name.trim():"";
 if(name.length<2||name.length>100)return NextResponse.json({error:"Workspace name must be 2–100 characters."},{status:400});
 const {data:workspaceId,error}=await s.rpc("create_ca_workspace",{p_name:name});
 if(error||!workspaceId)return NextResponse.json({error:"Could not create workspace."},{status:500});
 await createAdminClient().from("audit_logs").insert({workspace_id:workspaceId,actor_id:user.id,action:"ca_workspace_created",entity_type:"workspace",entity_id:workspaceId,metadata:{name}});
 return NextResponse.json({workspaceId},{status:201});
}
