import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
export async function GET(){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const {data,error}=await s.rpc("get_user_ca_workspaces");if(error)return NextResponse.json({error:"Could not load CA workspaces"},{status:500});
 return NextResponse.json({workspaces:data||[]});
}