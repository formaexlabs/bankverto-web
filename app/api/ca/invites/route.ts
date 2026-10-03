import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {NextResponse} from "next/server";
import {recordAudit} from "@/lib/audit";
import crypto from "node:crypto";
import {createClient} from "@/lib/supabase/server";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function teamRolesEnabled(s:any,userId:string,workspaceId:string){const access=await s.rpc("has_plan_feature",{p_user_id:userId,p_workspace_id:workspaceId,p_feature_key:"team_roles"});return !access.error&&access.data===true;}

async function managerWorkspace(s:any,request:Request){
 const {data,error}=await s.rpc("get_user_ca_workspaces");
 if(error)return null;
 const requested=requestedCAWorkspace(request);
 const workspace=requested
  ?(data||[]).find((w:any)=>w.workspace_id===requested)
  :(data||[]).find((w:any)=>w.role==="owner"||w.role==="admin");
 if(!workspace||!["owner","admin"].includes(workspace.role))return null;
 return workspace;
}

export async function GET(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const w=await managerWorkspace(s,request);
 if(!w)return NextResponse.json({error:"CA Workspace manager access required."},{status:403});
 if(!await teamRolesEnabled(s,user.id,w.workspace_id))return NextResponse.json({error:"Team invitations require CA Practice or higher."},{status:403});
 const {data,error}=await s.from("workspace_invites").select("id,email,role,expires_at,accepted_at,created_at").eq("workspace_id",w.workspace_id).order("created_at",{ascending:false});
 if(error)return NextResponse.json({error:"Could not load invitations"},{status:500});
 return NextResponse.json({invites:data||[]});
}

export async function POST(req:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const w=await managerWorkspace(s,req);
 if(!w)return NextResponse.json({error:"CA Workspace manager access required."},{status:403});
 if(!await teamRolesEnabled(s,user.id,w.workspace_id))return NextResponse.json({error:"Team invitations require CA Practice or higher."},{status:403});
 const b=await req.json().catch(()=>null) as any;const email=typeof b?.email==="string"?b.email.trim().toLowerCase():"";
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>320)return NextResponse.json({error:"Invalid email"},{status:400});
 const role=b?.role==="user"?"user":null;if(!role)return NextResponse.json({error:"Invalid role"},{status:400});
 const {data:pendingInvite}=await s.from("workspace_invites").select("id").eq("workspace_id",w.workspace_id).eq("email",email).is("accepted_at",null).gt("expires_at",new Date().toISOString()).maybeSingle();
 if(pendingInvite)return NextResponse.json({error:"This email already has a pending invitation."},{status:409});
 const check=await s.rpc("enforce_ca_workspace_limits",{p_workspace_id:w.workspace_id,p_add_client:false,p_add_seat:true});
 if(check.error)return NextResponse.json({error:"Seat limit reached or CA subscription required."},{status:403});
 const token=crypto.randomBytes(32).toString("base64url");const hash=crypto.createHash("sha256").update(token).digest("hex");const expires=new Date(Date.now()+7*86400000).toISOString();
 const {data:invite,error}=await s.from("workspace_invites").insert({workspace_id:w.workspace_id,email,role,token_hash:hash,expires_at:expires}).select("id,email,role,expires_at,accepted_at,created_at").single();
 if(error)return NextResponse.json({error:"Could not create invitation."},{status:500});
 void recordAudit(s,{workspaceId:w.workspace_id,action:"workspace_invite_created",entityType:"workspace_invite",entityId:invite.id,metadata:{email,role}});
 const base=process.env.NEXT_PUBLIC_APP_URL||new URL(req.url).origin;
 return NextResponse.json({invite,inviteUrl:`${base}/ca/invite/accept?token=${encodeURIComponent(token)}`},{status:201});
}

export async function DELETE(req:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const w=await managerWorkspace(s,req);
 if(!w)return NextResponse.json({error:"CA Workspace manager access required."},{status:403});
 if(!await teamRolesEnabled(s,user.id,w.workspace_id))return NextResponse.json({error:"Team invitations require CA Practice or higher."},{status:403});
 const id=new URL(req.url).searchParams.get("id")||"";
 if(!UUID.test(id))return NextResponse.json({error:"Invalid invitation."},{status:400});
 const {data:invite,error:readError}=await s.from("workspace_invites").select("id,email,accepted_at").eq("id",id).eq("workspace_id",w.workspace_id).maybeSingle();
 if(readError||!invite)return NextResponse.json({error:"Invitation not found."},{status:404});
 if(invite.accepted_at)return NextResponse.json({error:"Accepted invitations cannot be revoked."},{status:409});
 const {error}=await s.from("workspace_invites").delete().eq("id",id).eq("workspace_id",w.workspace_id).is("accepted_at",null);
 if(error)return NextResponse.json({error:"Could not revoke invitation."},{status:500});
 void recordAudit(s,{workspaceId:w.workspace_id,action:"workspace_invite_revoked",entityType:"workspace_invite",entityId:id,metadata:{email:invite.email}});
 return NextResponse.json({ok:true});
}
