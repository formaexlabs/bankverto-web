import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
Deno.serve(async (req)=>{
 const supabase=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:req.headers.get("authorization")||""}}});
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return new Response(JSON.stringify({error:"Unauthorized"}),{status:401});
 const {data:docs,error}=await supabase.from("documents").select("id,workspace_id,status").eq("uploaded_by",user.id).eq("status","queued").order("created_at").limit(1);
 if(error)return new Response(JSON.stringify({error:error.message}),{status:400});
 if(!docs?.length)return new Response(JSON.stringify({status:"idle"}),{headers:{"content-type":"application/json"}});
 const doc=docs[0];const {data:job}=await supabase.from("processing_jobs").select("id,status").eq("document_id",doc.id).single();
 return new Response(JSON.stringify({status:"queued",document:doc,job}),{headers:{"content-type":"application/json"}});
});