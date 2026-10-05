import {NextResponse} from 'next/server';
import {workflowContext,UUID} from '@/lib/workflow-context';
import {validCalendarDate} from '@/lib/transaction-filters';

export async function POST(request:Request){
  const ctx=await workflowContext(request,true);if('error' in ctx)return ctx.error;
  const body=await request.json().catch(()=>null) as {documentId?:string;lock?:boolean;reason?:string;from?:string;to?:string;accountId?:string}|null;
  if(!body||typeof body.lock!=='boolean')return NextResponse.json({error:'Choose a review action.'},{status:400});
  let result;
  if(body.documentId){
    if(!UUID.test(body.documentId))return NextResponse.json({error:'Invalid statement.'},{status:400});
    const {data:doc}=await ctx.s.from('documents').select('id').eq('id',body.documentId).eq('workspace_id',ctx.workspaceId).maybeSingle();
    if(!doc)return NextResponse.json({error:'Statement not found.'},{status:404});
    result=await ctx.s.rpc('set_document_review_signoff',{p_document:body.documentId,p_lock:body.lock,p_reason:typeof body.reason==='string'?body.reason:null});
  }else{
    if(!body.from||!body.to||!validCalendarDate(body.from)||!validCalendarDate(body.to)||body.from>body.to||!ctx.ca&&(!body.accountId||!UUID.test(body.accountId))||ctx.ca&&!ctx.clientId)return NextResponse.json({error:'Select a client or account and a valid period.'},{status:400});
    result=await ctx.s.rpc('set_review_period',{p_workspace:ctx.workspaceId,p_client:ctx.clientId,p_account:ctx.ca?null:body.accountId,p_start:body.from,p_end:body.to,p_lock:body.lock,p_reason:typeof body.reason==='string'?body.reason:null});
  }
  if(result.error){
    const message=result.error.message;
    const error=message.includes('unresolved_review_items')?'Review every flagged name and category before signing off.':message.includes('reopen_reason_required')?'Explain why you are reopening this work (5–500 characters).':message.includes('already_locked')?'This period already has a lock. Reopen it before changing the dates.':message.includes('processing_in_progress')?'Wait for all statements in this scope to finish processing.':message.includes('not_completed')?'Complete processing before signing off.':message.includes('no_period_transactions')?'This period has no transactions to sign off.':message.includes('not_found')?'The locked period was not found.':'The review action could not be saved. Refresh and try again.';
    return NextResponse.json({error},{status:409});
  }
  return NextResponse.json({ok:true});
}
