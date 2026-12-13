import {NextResponse} from "next/server";
import {deleteStatement} from "@/lib/delete-statement";
import {validCalendarDate} from '@/lib/transaction-filters';
import {createClient} from "@/lib/supabase/server";

export async function DELETE(req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return NextResponse.json({error:"Invalid statement."},{status:400});
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const workspaceId=new URL(req.url).searchParams.get('workspaceId')||undefined;
 const result=await deleteStatement(s,user.id,id,workspaceId);
 return NextResponse.json(result,{status:result.ok?200:result.status});
}

export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:'Sign in required'},{status:401});
 const {id}=await params;
 const {data:doc}=await s.from('documents').select('storage_path,original_filename,status,source_deleted_at,source_retention_hold,statement_metadata').eq('id',id).maybeSingle();
 if(!doc)return NextResponse.json({error:'Statement not found'},{status:404});
 const review=doc.statement_metadata;
 const reviewAvailable=Array.isArray(review?.review_pending_rows)&&review.review_pending_rows.length>0
  &&(doc.source_retention_hold===true||Date.parse(review.review_source_expires_at||'')>Date.now());
 if((doc.status==='completed'&&!reviewAvailable)||doc.source_deleted_at)return NextResponse.json({error:'Original files are deleted after successful processing. Use your own copy to review extracted records.',code:'source_removed'},{status:410,headers:{'Cache-Control':'private, no-store'}});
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
 const {count:duplicateCount}=accountId
  ? await s.from('transactions').select('id',{count:'exact',head:true}).eq('document_id',id).eq('duplicate_candidate',true)
  : {count:0};
 return NextResponse.json({ok:true,financialAccountId:accountId,duplicateCount:duplicateCount??0});
}

