import {NextResponse} from 'next/server';
import {caInvoiceContext} from '@/lib/ca-invoice-context';
import {INVOICE_UUID,parseInvoiceCreate} from '@/lib/ca-invoice-validation';
import {INVOICE_PAGE_SIZE,legacyRegisterPage,parseInvoiceRegisterFilters} from '@/lib/ca-invoice-register-page';

export async function GET(request:Request){
 const ctx=await caInvoiceContext(request);
 if(!ctx)return NextResponse.json({error:'CA workspace manager access required.'},{status:403});
 const {s,workspaceId}=ctx;
 const filters=parseInvoiceRegisterFilters(new URL(request.url).searchParams);
 if('error' in filters)return NextResponse.json({error:filters.error},{status:400});
 const [paged,clientResult]=await Promise.all([
  s.rpc('get_ca_invoice_register_page',{
   p_workspace:workspaceId,p_client:filters.clientId,p_status:filters.status,p_from:filters.from,p_to:filters.to,
   p_search:filters.counterparty,p_limit:INVOICE_PAGE_SIZE,p_offset:(filters.page-1)*INVOICE_PAGE_SIZE,p_today:filters.today,
  }),
  s.from('ca_clients').select('id,name').eq('workspace_id',workspaceId).eq('status','active').order('name'),
 ]);
 let register=paged;
 if(paged.error&&['PGRST202','42883'].includes(String(paged.error.code))){
  // Paging migration not applied yet: serve the legacy snapshot, filtered in memory.
  const legacy=await s.rpc('get_ca_invoice_register_snapshot',{p_workspace:workspaceId,p_client:filters.clientId});
  register=legacy.error||!Array.isArray(legacy.data?.invoices)||!Array.isArray(legacy.data?.matches)?legacy:{...legacy,data:legacyRegisterPage(legacy.data,filters)};
 }
 if(register.error){
  const message=register.error.message||'';
  if(message.includes('invoice_invalid_filter'))return NextResponse.json({error:'Invalid invoice filter.'},{status:400});
  if(message.includes('invoice_client_unavailable'))return NextResponse.json({error:'Select an active client in this workspace.'},{status:403});
 }
 if(register.error||clientResult.error||!Array.isArray(register.data?.invoices)||!Array.isArray(register.data?.matches)||typeof register.data?.total!=='number'||!register.data?.summary)
  return NextResponse.json({error:'Invoice register is unavailable.'},{status:503});
 return NextResponse.json({...register.data,clients:clientResult.data||[],workspaceId,scope:'manager_confirmed_payment_allocations',page:filters.page,pageSize:INVOICE_PAGE_SIZE},
  {headers:{'Cache-Control':'private, no-store'}});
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
