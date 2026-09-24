import {NextResponse} from "next/server";
import crypto from "node:crypto";
import {createClient} from "@/lib/supabase/server";

export async function POST(req:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const b=await req.json().catch(()=>null) as any;const token=typeof b?.token==="string"?b.token:"";if(token.length<32)return NextResponse.json({error:"Invalid invitation."},{status:400});
 const hash=crypto.createHash("sha256").update(token).digest("hex");
 const {data:workspaceId,error}=await s.rpc("accept_ca_invitation",{p_token_hash:hash});
 if(error){
   const message=String(error.message||"");
   const status=message.includes("email_mismatch")?403:message.includes("already_member")?409:message.includes("seat_limit")?403:400;
   return NextResponse.json({error:"Invitation could not be accepted.",code:message.includes("email_mismatch")?"email_mismatch":message.includes("already_member")?"already_member":message.includes("seat_limit")?"seat_limit":"invalid_invitation"},{status});
 }
 return NextResponse.json({ok:true,workspaceId});
}