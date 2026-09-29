import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function context(){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return {error:NextResponse.json({error:"Authentication required"},{status:401})} as const;
 const {data:workspaceId,error}=await s.rpc("ensure_personal_workspace");
 if(error||!workspaceId)return {error:NextResponse.json({error:"Personal workspace unavailable"},{status:503})} as const;
 return {s,user,workspaceId} as const;
}

export async function PATCH(request:Request){
 const ctx=await context();if("error" in ctx)return ctx.error;
 const body=await request.json().catch(()=>null) as {id?:unknown;canonicalName?:unknown;categoryId?:unknown}|null;
 const id=typeof body?.id==="string"?body.id:"";
 const canonicalName=typeof body?.canonicalName==="string"?body.canonicalName.trim():"";
 const categoryId=body?.categoryId===null||body?.categoryId===""?null:typeof body?.categoryId==="string"?body.categoryId:"invalid";
 if(!UUID.test(id))return NextResponse.json({error:"Invalid merchant rule."},{status:400});
 if(!canonicalName||canonicalName.length>300)return NextResponse.json({error:"Canonical name must be 1–300 characters."},{status:400});
 if(categoryId!==null&&!UUID.test(categoryId))return NextResponse.json({error:"Invalid category."},{status:400});
 if(categoryId){
  const {data:category}=await ctx.s.from("categories").select("id").eq("id",categoryId).or(`workspace_id.is.null,workspace_id.eq.${ctx.workspaceId}`).maybeSingle();
  if(!category)return NextResponse.json({error:"Category is not available in this workspace."},{status:400});
 }
 const {data,error}=await ctx.s.from("merchant_memory").update({canonical_name:canonicalName,category_id:categoryId,updated_by:ctx.user.id}).eq("id",id).eq("workspace_id",ctx.workspaceId).select("id,merchant_key,canonical_name,category_id,updated_at").maybeSingle();
 if(error)return NextResponse.json({error:"Could not update merchant rule."},{status:500});
 if(!data)return NextResponse.json({error:"Merchant rule not found."},{status:404});
 return NextResponse.json({rule:data});
}

export async function DELETE(request:Request){
 const ctx=await context();if("error" in ctx)return ctx.error;
 const id=new URL(request.url).searchParams.get("id")||"";
 if(!UUID.test(id))return NextResponse.json({error:"Invalid merchant rule."},{status:400});
 const {data,error}=await ctx.s.from("merchant_memory").delete().eq("id",id).eq("workspace_id",ctx.workspaceId).select("id").maybeSingle();
 if(error)return NextResponse.json({error:"Could not delete merchant rule."},{status:500});
 if(!data)return NextResponse.json({error:"Merchant rule not found."},{status:404});
 return NextResponse.json({ok:true});
}
