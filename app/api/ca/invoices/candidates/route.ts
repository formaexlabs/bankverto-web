import {NextResponse} from 'next/server';
import {caInvoiceContext} from '@/lib/ca-invoice-context';
import {INVOICE_UUID} from '@/lib/ca-invoice-validation';
export async function GET(request:Request){
 const ctx=await caInvoiceContext(request);
 if(!ctx)return NextResponse.json({error:'CA workspace manager access required.'},{status:403});
 const invoiceId=new URL(request.url).searchParams.get('invoiceId');
 if(!invoiceId||!INVOICE_UUID.test(invoiceId))return NextResponse.json({error:'Select a valid invoice.'},{status:400});
 const offset=new URL(request.url).searchParams.get('offset')||'0';
 if(!/^(0|[1-9][0-9]{0,3}|10000)$/.test(offset))return NextResponse.json({error:'Invalid page.'},{status:400});
 const {data,error}=await ctx.s.rpc('get_ca_invoice_payment_candidates',{p_workspace:ctx.workspaceId,p_invoice:invoiceId,p_offset:Number(offset)});
 if(error)return NextResponse.json({error:'Cannot load matching statement transactions.'},{status:error.message?.includes('invoice_access_denied')?403:503});
 return NextResponse.json({candidates:data||[],method:'available_payment_allocations',hasMore:data?.length===50});
}
