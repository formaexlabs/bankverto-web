import {NextResponse} from 'next/server';
import {caInvoiceContext} from '@/lib/ca-invoice-context';
import {INVOICE_UUID,parseInvoiceCreate} from '@/lib/ca-invoice-validation';

export async function GET(request:Request){
 const ctx=await caInvoiceContext(request);
 if(!ctx)return NextResponse.json({error:'CA workspace manager access required.'},{status:403});
 const {s,workspaceId}=ctx;
 const clientId=new URL(request.url).searchParams.get("clientId");
 if(clientId&&!/^[0-9a-f-]{36}$/i.test(clientId))return NextResponse.json({error:"Invalid client."},{status:400});
 let invoices=s.from('ca_invoices').select('id,client_id,invoice_number,counterparty,invoice_date,due_date,amount,currency,direction,created_at').eq('workspace_id',workspaceId);
 if(clientId)invoices=invoices.eq("client_id",clientId);
 const [invoiceResult,clientResult,matchResult]=await Promise.all([
  invoices.order('created_at',{ascending:false}).limit(250),
  s.from('ca_clients').select('id,name').eq('workspace_id',workspaceId).eq('status','active').order('name'),
  s.from('ca_invoice_matches').select('invoice_id,transaction_id,matched_at,transactions(transaction_date,merchant_name,description,amount,currency,direction)')
   .eq('workspace_id',workspaceId).limit(250),
 ]);
 if(invoiceResult.error||clientResult.error||matchResult.error)return NextResponse.json({error:'Invoice register is unavailable.'},{status:503});
 return NextResponse.json({
  invoices:invoiceResult.data||[],clients:clientResult.data||[],matches:(matchResult.data||[]).filter(m=>!clientId||invoiceResult.data?.some(i=>i.id===m.invoice_id)),
  workspaceId,scope:'manual_exact_single_transaction',limit:250,
 });
}

export async function POST(request:Request){
 const ctx=await caInvoiceContext(request);
 if(!ctx)return NextResponse.json({error:'CA workspace manager access required.'},{status:403});
 const body=parseInvoiceCreate(await request.json().catch(()=>null));
 if(!body)return NextResponse.json({error:'Enter valid client, invoice, amount and date details.'},{status:400});
 const {data,error}=await ctx.s.rpc('create_ca_invoice',{
  p_workspace:ctx.workspaceId,p_client:body.clientId,p_number:body.invoiceNumber,
  p_counterparty:body.counterparty,p_date:body.invoiceDate,p_due:body.dueDate,
  p_amount:body.amount,p_currency:body.currency,p_direction:body.direction,
 });
 if(error){
  const message=error.message||'';
  if(message.includes('invoice_duplicate_number'))return NextResponse.json({error:'This invoice number already exists for the selected client and direction.'},{status:409});
  if(message.includes('invoice_register_limit'))return NextResponse.json({error:'This practice has reached the 250-invoice limit.'},{status:429});
  if(message.includes('invoice_client_unavailable'))return NextResponse.json({error:'Select an active client in this workspace.'},{status:403});
  if(message.includes('invoice_access_denied'))return NextResponse.json({error:'Workspace manager access required.'},{status:403});
  return NextResponse.json({error:'Could not create invoice. Check the details and retry.'},{status:400});
 }
 return NextResponse.json({invoiceId:data},{status:201});
}

export async function DELETE(request:Request){
 const ctx=await caInvoiceContext(request);
 if(!ctx)return NextResponse.json({error:'CA workspace manager access required.'},{status:403});
 const id=new URL(request.url).searchParams.get('invoiceId');
 if(!id||!INVOICE_UUID.test(id))return NextResponse.json({error:'Select a valid invoice.'},{status:400});
 const {error}=await ctx.s.rpc('delete_ca_invoice',{p_invoice:id});
 if(error)return NextResponse.json({error:error.message?.includes('invoice_match_must_be_removed_first')?
  'Remove the statement match before deleting this invoice.':'Invoice could not be deleted.'},{status:409});
 return NextResponse.json({deleted:true});
}
