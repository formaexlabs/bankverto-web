import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
export async function GET(){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const [{data,error},{data:owned,error:ownershipError}]=await Promise.all([
  s.rpc("get_user_ca_workspaces"),
  s.from("workspaces").select("id").eq("owner_id",user.id).eq("workspace_type","ca").is("deleted_at",null),
 ]);
 if(error||ownershipError)return NextResponse.json({error:"Could not load CA workspaces"},{status:500});
 const ownerIds=new Set((owned||[]).map(w=>w.id));
 return NextResponse.json({workspaces:(data||[]).map((w:{workspace_id:string})=>({...w,is_owner:ownerIds.has(w.workspace_id)}))});
}
export async function POST(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const body=await request.json().catch(()=>null);const name=typeof body?.name==="string"?body.name.trim():"";
 if(name.length<2||name.length>100)return NextResponse.json({error:"Workspace name must be 2–100 characters."},{status:400});
 const {data:workspaceId,error}=await s.rpc("create_ca_workspace",{p_name:name});
 if(error||!workspaceId)return NextResponse.json({error:"Could not create workspace."},{status:500});
 return NextResponse.json({workspaceId},{status:201});
}
