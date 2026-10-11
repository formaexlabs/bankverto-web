import {NextResponse} from 'next/server';
import {caInvoiceContext} from '@/lib/ca-invoice-context';
import {INVOICE_UUID} from '@/lib/ca-invoice-validation';
export async function GET(request:Request){
 const ctx=await caInvoiceContext(request);
 if(!ctx)return NextResponse.json({error:'CA workspace manager access required.'},{status:403});
 const invoiceId=new URL(request.url).searchParams.get('invoiceId');
 if(!invoiceId||!INVOICE_UUID.test(invoiceId))return NextResponse.json({error:'Select a valid invoice.'},{status:400});
 const {data,error}=await ctx.s.rpc('suggest_ca_invoice_matches',{p_invoice:invoiceId});
 if(error)return NextResponse.json({error:'Cannot load matching statement transactions.'},{status:error.message?.includes('invoice_access_denied')?403:503});
 return NextResponse.json({candidates:data||[],method:'exact_amount_currency_direction_client_date'});
}
