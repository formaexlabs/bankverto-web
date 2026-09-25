import {NextResponse} from "next/server";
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
 const {data:workspace,error}=await s.from("workspaces").insert({name,owner_id:user.id,workspace_type:"ca"}).select("id").single();
 if(error||!workspace)return NextResponse.json({error:"Could not create workspace."},{status:500});
 const {error:memberError}=await s.from("workspace_members").insert({workspace_id:workspace.id,user_id:user.id,role:"owner"});
 if(memberError){await s.from("workspaces").delete().eq("id",workspace.id).eq("owner_id",user.id);return NextResponse.json({error:"Could not initialize workspace access."},{status:500})}
 return NextResponse.json({workspaceId:workspace.id},{status:201});
}
