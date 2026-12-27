import {NextResponse} from 'next/server';
import {caInvoiceContext} from '@/lib/ca-invoice-context';
import {INVOICE_UUID} from '@/lib/ca-invoice-validation';
export async function POST(request:Request){
 const ctx=await caInvoiceContext(request);
 if(!ctx)return NextResponse.json({error:'CA workspace manager access required.'},{status:403});
 const {data:billAllowed,error:billFeatureError}=await ctx.s.rpc('has_plan_feature',{
  p_user_id:ctx.user.id,
  p_workspace_id:ctx.workspaceId,
  p_feature_key:'ca_invoice_bill_allocations',
 });
 if(billFeatureError)return NextResponse.json({error:'Unable to verify plan access right now. Please try again.',code:'feature_check_unavailable'},{status:503});
 if(billAllowed!==true)return NextResponse.json({error:'Invoice bill allocations require CA Firm or higher.',code:'plan_required'},{status:403});
 const data=await request.json().catch(()=>null);
 if(!data||typeof data!=='object'||Array.isArray(data))return NextResponse.json({error:'Invalid match request.'},{status:400});
 const invoiceId=data.invoiceId,transactionId=data.transactionId;
 const unmatch=data.action==='unmatch';
 if(!INVOICE_UUID.test(invoiceId||'')||!INVOICE_UUID.test(transactionId||'')||
  !['match','unmatch'].includes(data.action))return NextResponse.json({error:'Invalid invoice or transaction selection.'},{status:400});
 if(!unmatch&&(typeof data.amount!=='string'||!/^\d{1,16}(?:\.\d{1,4})?$/.test(data.amount)||!/[1-9]/.test(data.amount)))
  return NextResponse.json({error:'Enter a positive allocation amount with up to four decimal places.'},{status:400});
 const args={p_workspace:ctx.workspaceId,p_invoice:invoiceId,p_transaction:transactionId};
 const {data:updated,error}=await ctx.s.rpc(unmatch?'remove_ca_invoice_allocation':'confirm_ca_invoice_allocation',
  unmatch?args:{...args,p_amount:data.amount});
 if(error){
  const reason=error.message||'';
  const already=error.code==='23505'||reason.includes('already_matched');
  return NextResponse.json({error:reason.includes('invoice_match_mismatch')?
   'This transaction does not belong to the same client, currency and payment direction.':
   reason.includes('exceeds_available')?'Allocation exceeds the outstanding invoice or available payment amount. Refresh the register.':
   reason.includes('locked')?'Reopen the review period before changing invoice allocations.':
   already?'This invoice or statement transaction is already matched. Refresh the register.':
   'Could not update the invoice match. Refresh and retry.'},{status:reason.includes('invoice_access_denied')?403:409});
 }
 if(updated!==true)return NextResponse.json({error:'The allocation no longer exists. Refresh the register.'},{status:409});
 return NextResponse.json({matched:!unmatch});
}
