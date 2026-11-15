import {after, NextResponse} from 'next/server';
import {serviceBridgeConfiguration} from '@/lib/billing-readiness';
import {createClient} from '@/lib/supabase/server';
import {validCalendarDate} from '@/lib/transaction-filters';

export async function POST(req:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:'Sign in required.'},{status:401});
 const body=await req.json().catch(()=>null);
 if(!body||typeof body.documentId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.documentId)
  ||!Number.isInteger(body.sequence)||body.sequence<1||body.sequence>100000
  ||typeof body.reason!=='string'||body.reason.trim().length<10||body.reason.trim().length>500
  ||body.date!==null&&(typeof body.date!=='string'||!validCalendarDate(body.date)||body.date<'1800-01-01'||body.date>'2200-12-31')
  ||body.direction!==null&&!['debit','credit'].includes(body.direction)||typeof body.confirmColumns!=='boolean'){
  return NextResponse.json({error:'Confirm the missing source fields and provide a reason.'},{status:400});
 }
 // The guarded RPC rechecks current ownership, locks and pending positions.
 // Amounts, balances and source text are never accepted from the browser.
 const result=await s.rpc('complete_statement_review_row',{p_document_id:body.documentId,p_sequence:body.sequence,
  p_date:body.date,p_direction:body.direction,p_confirm_columns:body.confirmColumns,p_reason:body.reason.trim()});
 if(result.error){
  const code=String(result.error.message||'');
  return NextResponse.json({error:code.includes('ledger_reconciliation_failed')?'The confirmed fields contradict the printed balance chain. Check the original statement.'
   :code.includes('statement_source_evidence_conflict')?'The recovered rows disagree with printed balances or totals. Reprocess the original statement.'
   :code.includes('locked')?'Reopen this statement or its review period before completing rows.'
   :code.includes('already_completed')?'This source row has already been completed. Refresh the statement.'
   :'The source row could not be completed. Refresh and check your access and the original statement.'},{status:409});
 }
 const bridge=serviceBridgeConfiguration();
 const documentId=body.documentId as string;
 if(bridge)after(async()=>{
  try{
   const response=await fetch(bridge.base+'/v1/internal/ca-enrichment/'+documentId,{
    method:'POST',headers:bridge.headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),
   });
   if(!response.ok)console.warn('CA enrichment dispatch failed',response.status);
  }catch{
   console.warn('CA enrichment dispatch unavailable');
  }
 });
 return NextResponse.json({ok:true,transactionId:result.data},{headers:{'Cache-Control':'private, no-store'}});
}
