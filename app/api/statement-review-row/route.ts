import {after, NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {validCalendarDate} from '@/lib/transaction-filters';
import {isValidIsoCalendarDate, sanitizePositiveAmountString, sanitizeText, UUID_RE} from '@/lib/processing/transaction-schema-guard';

export async function POST(req:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:'Sign in required.'},{status:401});
 const body=await req.json().catch(()=>null);
 if(!body||typeof body.documentId!=='string'||!UUID_RE.test(body.documentId)
  ||!Number.isInteger(body.sequence)||body.sequence<1||body.sequence>100000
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
