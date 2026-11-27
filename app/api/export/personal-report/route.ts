import {NextResponse} from 'next/server';
import {personalWorkspaceContext} from '@/lib/personal-workspace-context';
import {filterRangeError} from '@/lib/transaction-filters';
import {loadPersonalReport,personalReportSheets} from '@/lib/personal-report';
import {personalReportWorkbook} from '@/lib/exports/workbook';

const headers={'Cache-Control':'private, no-store'};
const error=(message:string,status:number)=>NextResponse.json({error:message},{status,headers});
export async function GET(request:Request){
 const ctx=await personalWorkspaceContext();
 if('error' in ctx)return ctx.error;
 const url=new URL(request.url),from=url.searchParams.get('from')||'',to=url.searchParams.get('to')||'',currency=url.searchParams.get('currency');
 if(filterRangeError({from,to,min:'',max:''})||currency!==null&&!/^[A-Z]{3}$/.test(currency))return error('Invalid report scope.',400);
 // Report and Excel are separate entitlements. Never accept a client workspace ID.
 const checks=await Promise.all(['advanced_reports','xlsx_export'].map(feature=>ctx.s.rpc('has_plan_feature',{p_user_id:ctx.user.id,p_workspace_id:ctx.workspaceId,p_feature_key:feature})));
 if(checks.some(x=>x.error))return error('Could not check report access.',503);
 if(checks.some(x=>x.data!==true))return error('Your plan does not include this report export.',403);
 const rate=await ctx.s.rpc('consume_api_quota',{p_bucket:'export'});
 if(rate.error)return error('Could not verify export capacity.',503);
 if(rate.data!==true)return error('Too many export requests. Try again later.',429);
 try{
  const report=await loadPersonalReport(ctx.s,ctx.user.id,ctx.workspaceId,{from,to,currency});
  if(!report)return error('The financial report could not be verified.',503);
  const buffer=await personalReportWorkbook(personalReportSheets(report));
  return new NextResponse(new Uint8Array(buffer),{headers:{...headers,'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="bankverto-financial-report.xlsx"'}});
 }catch{return error('The financial report could not be prepared. Please retry.',503);}
}
