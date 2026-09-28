import {NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {createClient} from "@/lib/supabase/server";

export async function DELETE(_req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params; const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});
 const {data:doc,error}=await supabase.from("documents").select("id,workspace_id,storage_path").eq("id",id).single();
 if(error||!doc)return NextResponse.json({error:"Document not found"},{status:404});
 const {data:ca}=await supabase.rpc("get_user_ca_workspaces");
 const caWorkspace=(ca||[]).find((w:any)=>w.workspace_id===doc.workspace_id);
 if(caWorkspace){
   const manager=caWorkspace.role==="admin"||caWorkspace.role==="owner";
   if(!manager)return NextResponse.json({error:'A practice administrator must delete shared statements.'},{status:403});
 } else {
   const {data:personal}=await supabase.from("workspaces").select("id").eq("id",doc.workspace_id).eq("owner_id",user.id).eq("workspace_type","personal").maybeSingle();
   if(!personal)return NextResponse.json({error:"Document not found"},{status:404});
 }
 const storage=await supabase.storage.from("bank-statements").remove([doc.storage_path]);
 if(storage.error)return NextResponse.json({error:"Unable to remove stored file"},{status:500});
 const deleted=await supabase.from("documents").delete().eq("id",id).eq("workspace_id",doc.workspace_id).select("id").maybeSingle();
 if(deleted.error||!deleted.data)return NextResponse.json({error:"Could not delete document"},{status:500});
 await createAdminClient().from("audit_logs").insert({workspace_id:doc.workspace_id,actor_id:user.id,action:"document.deleted",entity_type:"document",entity_id:id,metadata:{filename:doc.storage_path.split("/").pop()}});
 return NextResponse.json({ok:true});
}
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:'Sign in required'},{status:401});
 const {id}=await params;
 const {data:doc}=await s.from('documents').select('storage_path,original_filename').eq('id',id).maybeSingle();
 if(!doc)return NextResponse.json({error:'Statement not found'},{status:404});
 const {data,error}=await s.storage.from('bank-statements').createSignedUrl(doc.storage_path,60,{download:doc.original_filename});
 if(error||!data?.signedUrl)return NextResponse.json({error:'The source file could not be downloaded.'},{status:503});
 return NextResponse.redirect(data.signedUrl,{status:302,headers:{'Cache-Control':'private, no-store'}});
}

export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:'Authentication required'},{status:401});
 const {id}=await params;
 const body=await req.json().catch(()=>null) as {financialAccountId?:unknown}|null;
 const accountId=body?.financialAccountId===null||body?.financialAccountId===''?null:typeof body?.financialAccountId==='string'?body.financialAccountId:undefined;
 if(accountId===undefined)return NextResponse.json({error:'financialAccountId is required.'},{status:400});
 if(accountId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(accountId))return NextResponse.json({error:'Invalid financial account.'},{status:400});
 const {error}=await s.rpc('set_document_financial_account',{p_document_id:id,p_account_id:accountId});
 if(error){
  if(error.message.includes('document_not_found'))return NextResponse.json({error:'Statement not found.'},{status:404});
  if(error.message.includes('account_not_found'))return NextResponse.json({error:'Financial account not found.'},{status:400});
  return NextResponse.json({error:'Could not update statement account.'},{status:500});
 }
 return NextResponse.json({ok:true,financialAccountId:accountId});
}
