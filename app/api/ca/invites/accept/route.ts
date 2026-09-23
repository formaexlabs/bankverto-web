import {NextResponse} from "next/server";
import crypto from "node:crypto";
import {createClient} from "@/lib/supabase/server";

export async function POST(req:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const b=await req.json().catch(()=>null) as any;const token=typeof b?.token==="string"?b.token:"";if(token.length<32)return NextResponse.json({error:"Invalid invitation."},{status:400});
 const hash=crypto.createHash("sha256").update(token).digest("hex");
 const {data:inv}=await s.from("workspace_invites").select("id,workspace_id,email,role,expires_at,accepted_at").eq("token_hash",hash).maybeSingle();
 if(!inv||inv.accepted_at||new Date(inv.expires_at).getTime()<Date.now())return NextResponse.json({error:"Invitation is invalid or expired."},{status:400});
 if(user.email?.toLowerCase()!==inv.email.toLowerCase())return NextResponse.json({error:"This invitation is for a different email address."},{status:403});
 const {data:alreadyMember}=await s.from("workspace_members").select("user_id").eq("workspace_id",inv.workspace_id).eq("user_id",user.id).maybeSingle();if(alreadyMember)return NextResponse.json({error:"You are already a workspace member."},{status:409});
 const check=await s.rpc("enforce_ca_workspace_limits",{p_workspace_id:inv.workspace_id,p_add_client:false,p_add_seat:true});if(check.error)return NextResponse.json({error:"Seat limit reached or CA subscription is inactive."},{status:403});
 const {error:memberError}=await s.from("workspace_members").upsert({workspace_id:inv.workspace_id,user_id:user.id,role:inv.role},{onConflict:"workspace_id,user_id"});
 if(memberError)return NextResponse.json({error:"Could not join workspace."},{status:500});
 const {error:updateError}=await s.from("workspace_invites").update({accepted_at:new Date().toISOString()}).eq("id",inv.id).is("accepted_at",null);
 if(updateError)return NextResponse.json({error:"Could not finalize invitation."},{status:500});
 await s.from("audit_logs").insert({workspace_id:inv.workspace_id,actor_id:user.id,action:"workspace_invite_accepted",entity_type:"workspace_invite",entity_id:inv.id,metadata:{}});
 return NextResponse.json({ok:true,workspaceId:inv.workspace_id});
}