import {NextResponse} from "next/server";
import {recordAudit} from "@/lib/audit";
import {validCalendarDate} from '@/lib/transaction-filters';
import {createClient} from "@/lib/supabase/server";

async function sourceObjectStillExists(supabase:any,storagePath:string){
 const parts=storagePath.split("/").filter(Boolean);
 const filename=parts.pop();
 if(!filename)return false;
 const folder=parts.join("/");
 const {data,error}=await supabase.storage.from("bank-statements").list(folder,{limit:10,search:filename});
 if(error)throw new Error("storage_delete_verification_failed");
 return (data||[]).some((item:{name?:string})=>item.name===filename);
}

export async function DELETE(_req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});

 const lookup=await supabase.from("documents").select("id,workspace_id,storage_path").eq("id",id).maybeSingle();
 if(lookup.error)return NextResponse.json({error:"Could not load statement"},{status:503});
 // Idempotent deletion: RLS-hidden, already-deleted and repeated requests all
 // resolve to the same successful end state without revealing other tenants.
 if(!lookup.data)return NextResponse.json({ok:true,alreadyDeleted:true});
 const doc=lookup.data;

 const {data:ca,error:caError}=await supabase.rpc("get_user_ca_workspaces");
 if(caError)return NextResponse.json({error:"Could not verify workspace access"},{status:503});
 const caWorkspace=(ca||[]).find((w:any)=>w.workspace_id===doc.workspace_id);
 if(caWorkspace){
  const manager=caWorkspace.role==="admin"||caWorkspace.role==="owner";
  if(!manager)return NextResponse.json({error:"A practice administrator must delete shared statements."},{status:403});
 }else{
  const {data:personal,error:personalError}=await supabase.from("workspaces").select("id").eq("id",doc.workspace_id).eq("owner_id",user.id).eq("workspace_type","personal").maybeSingle();
  if(personalError)return NextResponse.json({error:"Could not verify workspace access"},{status:503});
  if(!personal)return NextResponse.json({ok:true,alreadyDeleted:true});
 }

 const lock=await supabase.rpc('get_document_review_state',{p_document:id});
 if(lock.error)return NextResponse.json({error:'Could not check review locks. Retry shortly.'},{status:503});
 if(lock.data?.signed_at||lock.data?.period_locked)return NextResponse.json({error:'Reopen the statement or its review period before deleting it.'},{status:409});
 const reserved=await supabase.rpc('set_document_deletion_intent',{p_document:id,p_deleting:true});
 if(reserved.error)return NextResponse.json({error:reserved.error.message.includes('locked')?'Reopen the review before deleting this statement.':'Could not reserve statement deletion. Retry shortly.'},{status:409});
 const release=()=>supabase.rpc('set_document_deletion_intent',{p_document:id,p_deleting:false});
 const storage=await supabase.storage.from("bank-statements").remove([doc.storage_path]);
 if(storage.error){await release();return NextResponse.json({error:"Could not remove the source file. Please try again."},{status:503});}

 const removed=(storage.data||[]).some((item:any)=>item?.name===doc.storage_path||item?.name===doc.storage_path.split("/").pop());
 if(!removed){
  try{
   if(await sourceObjectStillExists(supabase,doc.storage_path)){
    await release();
    return NextResponse.json({error:"The source file could not be removed. Please try again."},{status:503});
   }
  }catch{
   return NextResponse.json({error:"Could not verify source-file deletion. Please try again."},{status:503});
  }
 }

 const deleted=await supabase.from("documents").delete().eq("id",id).eq("workspace_id",doc.workspace_id).select("id").maybeSingle();
 if(deleted.error)return NextResponse.json({error:"Could not delete statement. Please try again."},{status:503});
 if(!deleted.data)return NextResponse.json({ok:true,alreadyDeleted:true});

 // Cascading FKs remove processing jobs/chunks, client links and transactions.
 void recordAudit(supabase,{workspaceId:doc.workspace_id,action:'document.deleted',entityType:'document',entityId:id,metadata:{filename:doc.storage_path.split('/').pop()}});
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
 const body=await req.json().catch(()=>null) as {financialAccountId?:unknown;accountLabel?:unknown;periodStart?:unknown;periodEnd?:unknown}|null;
 if(body&&'accountLabel' in body){
  const from=body.periodStart===null?null:typeof body.periodStart==='string'?body.periodStart:undefined;
  const to=body.periodEnd===null?null:typeof body.periodEnd==='string'?body.periodEnd:undefined;
  if(typeof body.accountLabel!=='string'||body.accountLabel.length>120||from===undefined||to===undefined||!!from!==!!to||from&&!validCalendarDate(from)||to&&!validCalendarDate(to))return NextResponse.json({error:'Confirm an account label and valid statement dates.'},{status:400});
  const result=await s.rpc('set_document_review_scope',{p_document:id,p_account_label:body.accountLabel,p_start:from,p_end:to});
  if(result.error)return NextResponse.json({error:result.error.message.includes('locked')?'Reopen this statement or its review period first.':'Could not confirm statement details.'},{status:409});
  return NextResponse.json({ok:true});
 }
 const accountId=body?.financialAccountId===null||body?.financialAccountId===''?null:typeof body?.financialAccountId==='string'?body.financialAccountId:undefined;
 if(accountId===undefined)return NextResponse.json({error:'financialAccountId is required.'},{status:400});
 if(accountId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(accountId))return NextResponse.json({error:'Invalid financial account.'},{status:400});
 const {error}=await s.rpc('set_document_financial_account',{p_document_id:id,p_account_id:accountId});
 if(error){
  if(error.message.includes('review_period_locked'))return NextResponse.json({error:'Reopen the statement or its review period before changing its account.'},{status:409});
  if(error.message.includes('document_not_found'))return NextResponse.json({error:'Statement not found.'},{status:404});
  if(error.message.includes('account_not_found'))return NextResponse.json({error:'Financial account not found.'},{status:400});
  return NextResponse.json({error:'Could not update statement account.'},{status:500});
 }
 return NextResponse.json({ok:true,financialAccountId:accountId});
}

