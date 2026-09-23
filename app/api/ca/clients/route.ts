import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";

async function getWorkspace(supabase:any,userId:string){
  const {data,error}=await supabase.from("workspaces").select("id,workspace_type").eq("owner_id",userId).eq("workspace_type","ca").order("created_at",{ascending:true}).limit(1).maybeSingle();
  if(error||!data)return null;
  return data;
}

export async function GET(){
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
  const workspace=await getWorkspace(supabase,user.id);
  if(!workspace)return NextResponse.json({error:"CA Workspace not found"},{status:404});
  const {data:clients,error}=await supabase.from("ca_clients").select("id,name,email,status,created_at").eq("workspace_id",workspace.id).order("created_at",{ascending:false});
  if(error)return NextResponse.json({error:"Could not load clients"},{status:500});
  return NextResponse.json({clients});
}

export async function POST(request:Request){
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
  const workspace=await getWorkspace(supabase,user.id);
  if(!workspace)return NextResponse.json({error:"CA Workspace not found"},{status:404});
  const body=await request.json().catch(()=>null) as {name?:unknown,email?:unknown}|null;
  const name=typeof body?.name==="string"?body.name.trim():"";
  const email=typeof body?.email==="string"?body.email.trim().toLowerCase():null;
  if(name.length<1||name.length>200)return NextResponse.json({error:"Client name must be between 1 and 200 characters."},{status:400});
  if(email&&email.length>320)return NextResponse.json({error:"Invalid client email."},{status:400});
  const limitCheck=await supabase.rpc("enforce_ca_workspace_limits",{p_workspace_id:workspace.id,p_add_client:true,p_add_seat:false});
  if(limitCheck.error)return NextResponse.json({error:limitCheck.error.message.replace(/^.*?ca_|^.*?client_limit_reached/,"").trim()||"Client limit reached."},{status:403});
  const {data:client,error}=await supabase.from("ca_clients").insert({workspace_id:workspace.id,name,email,status:"active"}).select("id,name,email,status,created_at").single();
  if(error)return NextResponse.json({error:"Could not create client."},{status:500});
  await supabase.from("audit_logs").insert({workspace_id:workspace.id,actor_id:user.id,action:"client_created",entity_type:"ca_client",entity_id:client.id,metadata:{email}});
  return NextResponse.json({client},{status:201});
}