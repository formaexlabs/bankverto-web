import {NextResponse} from "next/server";
import crypto from "node:crypto";
import {createClient} from "@/lib/supabase/server";

async function workspace(s:any,u:string,requested?:string){const q=s.from("workspaces").select("id").eq("owner_id",u).eq("workspace_type","ca").order("created_at",{ascending:true}).limit(1);if(requested)q.eq("id",requested);return (await q.maybeSingle()).data;}

export async function GET(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const w=await workspace(s,user.id,new URL(request.url).searchParams.get('workspaceId')||undefined);if(!w)return NextResponse.json({error:"CA Workspace not found"},{status:404});
 const {data,error}=await s.from("workspace_invites").select("id,email,role,expires_at,accepted_at,created_at").eq("workspace_id",w.id).order("created_at",{ascending:false});
 if(error)return NextResponse.json({error:"Could not load invitations"},{status:500});return NextResponse.json({invites:data||[]});
}
export async function POST(req:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const w=await workspace(s,user.id,new URL(req.url).searchParams.get('workspaceId')||undefined);if(!w)return NextResponse.json({error:"CA Workspace not found"},{status:404});
 const b=await req.json().catch(()=>null) as any;const email=typeof b?.email==="string"?b.email.trim().toLowerCase():"";
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>320)return NextResponse.json({error:"Invalid email"},{status:400});
 const role=b?.role==="user"?"user":null;if(!role)return NextResponse.json({error:"Invalid role"},{status:400});
 const {data:existingMember}=await s.from("workspace_members").select("user_id").eq("workspace_id",w.id).eq("role","user").maybeSingle();
 const {data:pendingInvite}=await s.from("workspace_invites").select("id").eq("workspace_id",w.id).eq("email",email).is("accepted_at",null).gt("expires_at",new Date().toISOString()).maybeSingle();
 if(existingMember||pendingInvite)return NextResponse.json({error:"This user already has a membership or pending invitation."},{status:409});
 const check=await s.rpc("enforce_ca_workspace_limits",{p_workspace_id:w.id,p_add_client:false,p_add_seat:true});if(check.error)return NextResponse.json({error:"Seat limit reached or CA subscription required."},{status:403});
 const token=crypto.randomBytes(32).toString("base64url");const hash=crypto.createHash("sha256").update(token).digest("hex");const expires=new Date(Date.now()+7*86400000).toISOString();
 const {data:invite,error}=await s.from("workspace_invites").insert({workspace_id:w.id,email,role,token_hash:hash,expires_at:expires}).select("id,email,role,expires_at,created_at").single();
 if(error)return NextResponse.json({error:"Could not create invitation."},{status:500});
 await s.from("audit_logs").insert({workspace_id:w.id,actor_id:user.id,action:"workspace_invite_created",entity_type:"workspace_invite",entity_id:invite.id,metadata:{email,role}});
 const base=process.env.NEXT_PUBLIC_APP_URL||new URL(req.url).origin;
 return NextResponse.json({invite,inviteUrl:`${base}/ca/invite/accept?token=${encodeURIComponent(token)}`},{status:201});
}