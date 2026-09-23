import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";

export async function DELETE(_req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params; const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser(); if(!user) return NextResponse.json({error:"Unauthorized"},{status:401});
 const {data:workspace}=await supabase.from("workspaces").select("id").eq("owner_id",user.id).limit(1).single();
 if(!workspace) return NextResponse.json({error:"Workspace not found"},{status:404});
 const {data:doc,error}=await supabase.from("documents").select("id,storage_path").eq("id",id).eq("workspace_id",workspace.id).single();
 if(error||!doc) return NextResponse.json({error:"Document not found"},{status:404});
 const storage=await supabase.storage.from("bank-statements").remove([doc.storage_path]);
 if(storage.error) return NextResponse.json({error:"Unable to remove stored file"},{status:500});
 const deleted=await supabase.from("documents").delete().eq("id",id).eq("workspace_id",workspace.id);
 if(deleted.error) return NextResponse.json({error:deleted.error.message},{status:500});
 await supabase.from("audit_logs").insert({workspace_id:workspace.id,actor_id:user.id,action:"document.deleted",entity_type:"document",entity_id:id,metadata:{filename:doc.storage_path.split("/").pop()}});
 return NextResponse.json({ok:true});
}