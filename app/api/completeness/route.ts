import {NextResponse} from 'next/server';
import {workflowContext,UUID} from '@/lib/workflow-context';
import {coverageReport,financialYearStart,type StatementCoverage} from '@/lib/fy-statement-coverage';
import {statementBalanceEvidence} from '@/lib/statement-evidence';
import {validCalendarDate} from '@/lib/transaction-filters';

export async function GET(request:Request){
  const ctx=await workflowContext(request);if('error' in ctx)return ctx.error;
  const params=new URL(request.url).searchParams;
  const year=Number(params.get('year')||financialYearStart());const accountId=params.get('accountId');
  if(!Number.isInteger(year)||year<2000||year>2100||accountId&&!UUID.test(accountId))return NextResponse.json({error:'Choose a valid financial year and account.'},{status:400});
  if(ctx.ca&&!ctx.clientId)return NextResponse.json({error:'Choose one client to check their statement coverage.'},{status:400});
  let query=ctx.s.from('documents').select('id,original_filename,source_sha256,financial_account_id,review_account_label,review_period_start,review_period_end,statement_metadata,client_documents'+(ctx.ca?'!inner':'')+'(client_id)').eq('workspace_id',ctx.workspaceId).eq('status','completed').limit(2001);
  if(ctx.ca)query=query.eq('client_documents.client_id',ctx.clientId);
  if(accountId)query=query.eq('financial_account_id',accountId);
  const {data,error}=await query;
  if(error)return NextResponse.json({error:'Coverage could not load. Retry shortly.'},{status:503});
  if((data||[]).length>2000)return NextResponse.json({error:'More than 2,000 statements match. Choose one account to narrow the check.'},{status:413});
  type Document={id:string;original_filename:string;source_sha256:string|null;financial_account_id:string|null;review_account_label:string|null;review_period_start:string|null;review_period_end:string|null;statement_metadata:Record<string,unknown>|null};
  const documents=(data||[]) as unknown as Document[];
  const statements:StatementCoverage[]=documents.map(d=>{
    const meta=statementBalanceEvidence(d.statement_metadata||{});
    const start=d.review_period_start||meta.period_start,end=d.review_period_end||meta.period_end;
    const decimal=(value:unknown)=>typeof value==='string'&&/^-?\d+(?:\.\d+)?$/.test(value)?value:null;
    return {id:d.id,filename:d.original_filename,accountKey:ctx.ca?d.review_account_label?.trim().toLowerCase()||null:d.financial_account_id||null,currency:String(meta.currency||'XXX'),sha256:d.source_sha256,start:typeof start==='string'&&validCalendarDate(start)?start:null,end:typeof end==='string'&&validCalendarDate(end)?end:null,labelled:!!d.review_period_start||meta.period_source==='statement_label',opening:decimal(meta.opening_balance),closing:decimal(meta.closing_balance),balanceVerified:meta.net_change_check==='matched'||meta.mathematically_complete===true};
  });
  const locks=await ctx.s.from('review_periods').select('id,period_start,period_end,financial_account_id,client_id,signed_at').eq('workspace_id',ctx.workspaceId).is('reopened_at',null);
  if(locks.error)return NextResponse.json({error:'Review locks could not load. Retry shortly.'},{status:503});
  return NextResponse.json({report:coverageReport(statements,year),locks:(locks.data||[]).filter(l=>ctx.ca?l.client_id===ctx.clientId:!accountId||l.financial_account_id===accountId),canManage:ctx.manager},{headers:{'Cache-Control':'private, no-store'}});
}
