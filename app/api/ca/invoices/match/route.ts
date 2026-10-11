import {NextResponse} from 'next/server';
import {caInvoiceContext} from '@/lib/ca-invoice-context';
import {INVOICE_UUID} from '@/lib/ca-invoice-validation';
export async function POST(request:Request){
 const ctx=await caInvoiceContext(request);
 if(!ctx)return NextResponse.json({error:'CA workspace manager access required.'},{status:403});
 const data=await request.json().catch(()=>null);
 if(!data||typeof data!=='object'||Array.isArray(data))return NextResponse.json({error:'Invalid match request.'},{status:400});
 const invoiceId=data.invoiceId,transactionId=data.transactionId;
 const unmatch=data.action==='unmatch';
 if(!INVOICE_UUID.test(invoiceId||'')||(!unmatch&&!INVOICE_UUID.test(transactionId||''))||
  !['match','unmatch'].includes(data.action))return NextResponse.json({error:'Invalid invoice or transaction selection.'},{status:400});
 const {error}=await ctx.s.rpc(unmatch?'remove_ca_invoice_match':'confirm_ca_invoice_match',
  unmatch?{p_invoice:invoiceId}:{p_invoice:invoiceId,p_transaction:transactionId});
 if(error){
  const reason=error.message||'';
  const already=reason.includes('already_matched');
  return NextResponse.json({error:reason.includes('invoice_match_mismatch')?
   'This transaction does not match the invoice amount, currency, direction, client and date window.':
   already?'This invoice or statement transaction is already matched. Refresh the register.':
   'Could not update the invoice match. Refresh and retry.'},{status:reason.includes('invoice_access_denied')?403:409});
 }
 return NextResponse.json({matched:!unmatch});
}
