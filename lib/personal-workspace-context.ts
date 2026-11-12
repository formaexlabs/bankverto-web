import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";

export async function personalWorkspaceContext(){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return {error:NextResponse.json({error:"Authentication required"},{status:401})} as const;
 const {data:workspaceId,error}=await s.rpc("ensure_personal_workspace");
 if(error||!workspaceId)return {error:NextResponse.json({error:"Personal workspace unavailable"},{status:503})} as const;
 return {s,user,workspaceId} as const;
}
