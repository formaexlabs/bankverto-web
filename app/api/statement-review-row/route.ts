import {after, NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {validCalendarDate} from '@/lib/transaction-filters';
import {isValidIsoCalendarDate, sanitizePositiveAmountString, sanitizeText, UUID_RE} from '@/lib/processing/transaction-schema-guard';

export async function POST(req:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:'Sign in required.'},{status:401});
 const body=await req.json().catch(()=>null);
 if(!body||typeof body.documentId!=='string'||!UUID_RE.test(body.documentId)){
  return NextResponse.json({error:'Invalid statement reference.'},{status:400});
 }

 if(body.action==='dismiss'){
  const dismissAll=body.dismissAll===true;
  const sequences:number[]=dismissAll
   ?[]:Array.isArray(body.sequences)
    ?body.sequences.filter((n:unknown):n is number=>Number.isInteger(n)&&(n as number)>=1&&(n as number)<=100000)
    :(Number.isInteger(body.sequence)&&body.sequence>=1&&body.sequence<=100000?[body.sequence]:[]);
  if(!dismissAll&&sequences.length===0){
   return NextResponse.json({error:'Select a valid row to dismiss.'},{status:400});
  }
  const {data:doc,error:docError}=await s.from('documents').select('id,workspace_id,uploaded_by,status,statement_metadata').eq('id',body.documentId).maybeSingle();
  if(docError||!doc)return NextResponse.json({error:'Statement not found.'},{status:404});
  const [{data:reviewState},{data:caWorkspaces},{data:personalWs}]=await Promise.all([
   s.rpc('get_document_review_state',{p_document:body.documentId}),
   s.rpc('get_user_ca_workspaces'),
   s.from('workspaces').select('id').eq('id',doc.workspace_id).eq('owner_id',user.id).eq('workspace_type','personal').maybeSingle(),
  ]);
  const caRole=(caWorkspaces||[]).find((w:{workspace_id:string;role:string})=>w.workspace_id===doc.workspace_id)?.role;
  const canDismiss=doc.uploaded_by===user.id||!!personalWs||['owner','admin'].includes(caRole||'');
  if(!canDismiss)return NextResponse.json({error:'You do not have permission to dismiss review rows on this statement.'},{status:403});
  if(reviewState?.signed_at||reviewState?.period_locked){
   return NextResponse.json({error:'Reopen this statement or its review period before dismissing rows.'},{status:409});
  }
  const {createServiceAdmin}=await import('@/lib/supabase/service-admin');
  const admin=createServiceAdmin(AbortSignal.timeout(8000));
  const currentMeta=(doc.statement_metadata&&typeof doc.statement_metadata==='object'?doc.statement_metadata:{}) as Record<string,unknown>;
  const existingPending=Array.isArray(currentMeta.review_pending_rows)?currentMeta.review_pending_rows:[];
  const seqSet=new Set(sequences);
  const remaining=dismissAll?[]:existingPending.filter((row:unknown)=>!row||typeof row!=='object'||!seqSet.has(Number((row as Record<string,unknown>).statement_sequence)));
  const dismissedNow=dismissAll
   ?existingPending.map((row:unknown)=>Number((row as Record<string,unknown>)?.statement_sequence)).filter((n:number)=>Number.isInteger(n))
   :sequences;
  const prevDismissed=Array.isArray(currentMeta.review_dismissed_sequences)?currentMeta.review_dismissed_sequences:[];
  const nextDismissed=[...new Set([...prevDismissed,...dismissedNow])];
  const nextMeta={
   ...currentMeta,
   review_pending_rows:remaining,
   review_pending_count:remaining.length,
   review_dismissed_sequences:nextDismissed,
  };
  const updatePayload:Record<string,unknown>={statement_metadata:nextMeta};
  if(remaining.length===0&&doc.status==='review_pending'){
   updatePayload.status='completed';
  }
  const {error:updateError}=await admin.from('documents').update(updatePayload).eq('id',doc.id).eq('workspace_id',doc.workspace_id);
  if(updateError)return NextResponse.json({error:'Could not dismiss review items. Please try again.'},{status:503});
  return NextResponse.json({ok:true,dismissed:true,remaining:remaining.length},{headers:{'Cache-Control':'private, no-store'}});
 }

 if(!Number.isInteger(body.sequence)||body.sequence<1||body.sequence>100000
  ||typeof body.reason!=='string'||body.reason.trim().length<10||body.reason.trim().length>500
  ||body.date!==null&&(typeof body.date!=='string'||!validCalendarDate(body.date)||!isValidIsoCalendarDate(body.date)||body.date<'1800-01-01'||body.date>'2200-12-31')
  ||body.direction!==null&&!['debit','credit'].includes(body.direction)||typeof body.confirmColumns!=='boolean'){
  return NextResponse.json({error:'Confirm the missing source fields and provide a reason.'},{status:400});
 }
 const modelExtracted=body.modelExtracted===true;
 const safeDesc=modelExtracted&&body.description!==null?sanitizeText(body.description,1500):null;
 const safeAmt=modelExtracted&&body.amount!==null?sanitizePositiveAmountString(body.amount):null;
 if(modelExtracted&&(body.description!==null&&!safeDesc||body.amount!==null&&!safeAmt)){
  return NextResponse.json({error:'Enter only the missing fields exactly as they appear in your original statement.'},{status:400});
 }
 // The guarded RPC confirms only missing fields, never overwriting established source evidence.
 const args={p_document_id:body.documentId,p_sequence:body.sequence,p_date:body.date,p_direction:body.direction,p_reason:body.reason.trim()};
 const result=modelExtracted?await s.rpc('complete_ai_statement_review_row',{...args,p_description:safeDesc,p_amount:safeAmt}):
  await s.rpc('complete_statement_review_row',{...args,p_confirm_columns:body.confirmColumns});
 if(result.error){
  const code=String(result.error.message||'');
  return NextResponse.json({error:code.includes('locked')?'Reopen this statement or its review period before completing rows.'
   :code.includes('already_completed')?'This source row has already been completed. Refresh the statement.'
   :'The source row could not be completed. Refresh and check your access and the original statement.'},{status:409});
 }
 after(async()=>{
  try{
   const {enrichReviewedStatement}=await import('@/lib/processing/statement-job');
   await enrichReviewedStatement(body.documentId);
  }catch{
   console.warn('Statement review descriptions unavailable');
  }
 });
 return NextResponse.json({ok:true,transactionId:result.data},{headers:{'Cache-Control':'private, no-store'}});
}
