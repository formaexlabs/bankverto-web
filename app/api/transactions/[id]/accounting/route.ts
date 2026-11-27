import {NextResponse} from 'next/server';
import {workflowContext,UUID} from '@/lib/workflow-context';

async function context(request:Request,id:string){
  const ctx=await workflowContext(request,true);if('error' in ctx)return {error:ctx.error} as const;
  if(!UUID.test(id))return {error:NextResponse.json({error:'Invalid transaction.'},{status:400})} as const;
  const {data:sourceRow,error}=await ctx.s.from('transactions').select('id,document_id,workspace_id,transaction_date,amount::text,currency,direction,recurring,subscription,documents!inner(financial_account_id,client_documents(client_id))').eq('id',id).eq('workspace_id',ctx.workspaceId).maybeSingle();
  if(error||!sourceRow)return {error:NextResponse.json({error:'Transaction unavailable.'},{status:404})} as const;
  type Row={id:string;document_id:string;workspace_id:string;transaction_date:string;amount:string;currency:string;direction:string;recurring:boolean;subscription:boolean;documents:{financial_account_id:string|null;client_documents:{client_id:string}[]}};
  const row=sourceRow as unknown as Row;
  return {...ctx,row};
}
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;const ctx=await context(request,id);if('error' in ctx)return ctx.error;
  const kind=new URL(request.url).searchParams.get('kind')||'transfer';
  if(!['transfer','card_settlement','refund'].includes(kind))return NextResponse.json({error:'Invalid matching type.'},{status:400});
  const date=Date.parse(ctx.row.transaction_date+'T00:00:00Z');const refund=kind==='refund';
  const from=new Date(date-(refund&&ctx.row.direction==='debit'?0:refund?366:7)*86400000).toISOString().slice(0,10);
  const to=new Date(date+(refund&&ctx.row.direction==='credit'?0:refund?366:7)*86400000).toISOString().slice(0,10);
  const columns=ctx.ca?'id,document_id,transaction_date,merchant_name,merchant_raw,amount::text,currency,direction,documents!inner(original_filename,financial_account_id,client_documents!inner(client_id))':'id,document_id,transaction_date,merchant_name,merchant_raw,amount::text,currency,direction,documents!inner(original_filename,financial_account_id)';
  let query=ctx.s.from('transactions').select(columns).eq('workspace_id',ctx.workspaceId).eq('currency',ctx.row.currency).eq('direction',ctx.row.direction==='debit'?'credit':'debit').gte('transaction_date',from).lte('transaction_date',to).order('transaction_date').limit(41);
  if(ctx.ca){
    const clientId=ctx.clientId||ctx.row.documents?.client_documents?.[0]?.client_id;
    if(!clientId)return NextResponse.json({error:'Assign this statement to a client before matching.'},{status:400});
    query=query.eq('documents.client_documents.client_id',clientId);
  }
  if(refund)query=ctx.row.direction==='debit'?query.lte('amount',ctx.row.amount):query.gte('amount',ctx.row.amount);
  else query=query.eq('amount',ctx.row.amount).neq('document_id',ctx.row.document_id);
  const [{data:candidates,error},{data:links,error:linkError},{data:allocations,error:allocationError}]=await Promise.all([
    query,ctx.s.from('transaction_links').select('id,debit_id,credit_id,kind').eq('workspace_id',ctx.workspaceId).or(`debit_id.eq.${id},credit_id.eq.${id}`),
    ctx.s.from('transaction_allocations').select('label,amount::text,ledger_account').eq('transaction_id',id).order('position')
  ]);
  if(error||linkError||allocationError)return NextResponse.json({error:'Matching information could not load. Try again.'},{status:503});
  return NextResponse.json({recurring:ctx.row.recurring===true,subscription:ctx.row.subscription===true,canClassifyRecurring:!ctx.ca&&ctx.row.direction==='debit',candidates:(candidates||[]).slice(0,40),truncated:(candidates||[]).length>40,links:links||[],allocations:allocations||[]},{headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;const ctx=await context(request,id);if('error' in ctx)return ctx.error;
  const body=await request.json().catch(()=>null) as {allocations?:unknown;counterpartId?:string;kind?:string;removeLinkId?:string;recurring?:boolean;subscription?:boolean}|null;
  if(!body)return NextResponse.json({error:'Choose an accounting action.'},{status:400});
  let result;
  if(!ctx.ca&&typeof body.recurring==='boolean'&&typeof body.subscription==='boolean')result=await ctx.s.rpc('set_personal_transaction_recurring',{p_transaction:id,p_recurring:body.recurring,p_subscription:body.subscription});
  else if(Array.isArray(body.allocations))result=await ctx.s.rpc('set_transaction_allocations',{p_transaction:id,p_allocations:body.allocations});
  else if(body.removeLinkId&&UUID.test(body.removeLinkId)){
    const {data:link}=await ctx.s.from('transaction_links').select('id').eq('id',body.removeLinkId).eq('workspace_id',ctx.workspaceId).or(`debit_id.eq.${id},credit_id.eq.${id}`).maybeSingle();
    if(!link)return NextResponse.json({error:'Transaction link not found.'},{status:404});
    result=await ctx.s.rpc('remove_transaction_link',{p_link:link.id});
  }else if(body.counterpartId&&UUID.test(body.counterpartId)&&['transfer','card_settlement','refund'].includes(body.kind||''))result=await ctx.s.rpc('set_transaction_link',{p_debit:ctx.row.direction==='debit'?id:body.counterpartId,p_credit:ctx.row.direction==='credit'?id:body.counterpartId,p_kind:body.kind});
  else return NextResponse.json({error:'Choose a matching transaction or enter valid allocations.'},{status:400});
  if(result.error){const message=result.error.message;if(message.includes('ledger_mapping_plan_required'))return NextResponse.json({error:'Ledger mapping requires an eligible CA workspace plan.',code:'plan_required'},{status:403});return NextResponse.json({error:message.includes('locked')?'Reopen the statement or period before changing its accounting.':message.includes('total_mismatch')?'Split amounts must add up exactly to the bank transaction.':message.includes('invalid_allocations')?'Enter 2–30 positive allocations with a name for each.':message.includes('account_required')?'Assign both statements to different financial accounts first.':message.includes('card_account_required')?'One statement must belong to a credit-card account.':message.includes('client_mismatch')?'Both transactions must belong to the same client.':message.includes('duplicate')?'One of these transactions is already linked. Remove that link first.':'These transactions could not be linked. Check their amounts, dates, currency and accounts.'},{status:409});}
  return NextResponse.json({ok:true});
}
