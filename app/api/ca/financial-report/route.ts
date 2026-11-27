import {NextResponse} from 'next/server';
import {workflowContext} from '@/lib/workflow-context';
import {getCAFinancialReport,reportPeriod} from '@/lib/ca-financial-report';
import {csvCell} from '@/lib/exports/rows';
export async function GET(request:Request){
 const ctx=await workflowContext(request,true);if('error' in ctx)return ctx.error;
 if(!ctx.ca)return NextResponse.json({error:'Select a CA practice.'},{status:400});
 const permission=await ctx.s.rpc('has_plan_feature',{p_user_id:ctx.user.id,p_workspace_id:ctx.workspaceId,p_feature_key:'advanced_reports'});
 if(permission.error||permission.data!==true)return NextResponse.json({error:'Advanced reports access required.'},{status:permission.error?503:403});
 const params=new URL(request.url).searchParams,period=reportPeriod(params.get('from'),params.get('to'));
 if(!period)return NextResponse.json({error:'Select a valid report period of up to five years.'},{status:400});
 const quota=await ctx.s.rpc('consume_api_quota',{p_bucket:'export'});
 if(quota.error||quota.data!==true)return NextResponse.json({error:'Export capacity unavailable.'},{status:quota.error?503:429});
 const report=await getCAFinancialReport(ctx.s,ctx.workspaceId,ctx.clientId,period);
 if(!report)return NextResponse.json({error:'Report unavailable. Check client access and retry.'},{status:503});
 const rows:unknown[][]=[['Report section','Period start','Period end','Month / aging band','Currency','Direction','Amount in','Amount out','Net cash movement','Outstanding invoice amount','Transactions / invoices','Transactions needing review'],
  ...report.cashFlow.map(r=>['Bank cash movement',period.from,period.to,r.month,r.currency,'',r.inflow,r.outflow,r.net,'',r.transactionCount,r.reviewCount]),
  ...report.invoiceAging.map(r=>['Invoice aging as of period end',period.from,period.to,r.bucket,r.currency,r.direction,'','','',r.amount,r.invoiceCount,''])];
 return new NextResponse('\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="bankverto-ca-financial-report.csv"','Cache-Control':'private, no-store'}});
}
