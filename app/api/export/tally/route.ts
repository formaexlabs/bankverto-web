import {NextResponse} from 'next/server';
import {workflowContext,UUID} from '@/lib/workflow-context';
import {exportData} from '@/lib/exports/request';
import {prepareVouchers,tallyXml,type AccountingRow} from '@/lib/accounting';

export async function POST(request:Request){
  const ctx=await workflowContext(request,true);if('error' in ctx)return ctx.error;
  if(!ctx.ca||!ctx.clientId)return NextResponse.json({error:'Select a practice and one client for this accounting export.'},{status:400});
  const body=await request.json().catch(()=>null) as {documentId?:string;bankLedger?:string;company?:string;download?:boolean}|null;
  if(!body?.documentId||!UUID.test(body.documentId)||typeof body.bankLedger!=='string'||typeof body.company!=='string')return NextResponse.json({error:'Choose a statement, company and bank ledger.'},{status:400});
  const {data:allowed,error:permissionError}=await ctx.s.rpc('has_plan_feature',{p_user_id:ctx.user.id,p_workspace_id:ctx.workspaceId,p_feature_key:'ledger_mapping'});
  if(permissionError)return NextResponse.json({error:'Could not check accounting export access.'},{status:503});
  if(allowed!==true)return NextResponse.json({error:'Accounting exports require CA Solo or higher.',code:'plan_required'},{status:403});
  const {data:doc}=await ctx.s.from('documents').select('id,status,client_documents!inner(client_id)').eq('id',body.documentId).eq('workspace_id',ctx.workspaceId).eq('client_documents.client_id',ctx.clientId).maybeSingle();
  if(!doc||doc.status!=='completed')return NextResponse.json({error:'Choose a completed statement from the selected client.'},{status:400});
  const result=await exportData(request,'csv_export',true);
  if('error' in result)return NextResponse.json({error:result.error},{status:result.status});
  const rows=result.snapshot.filter(r=>r.document_id===doc.id) as unknown as AccountingRow[];
  if(!rows.length)return NextResponse.json({error:'No transactions match this statement and date range.'},{status:400});
  try{
    const preview=prepareVouchers(rows,body.bankLedger);
    const xml=tallyXml(preview.vouchers,body.company);
    if(!body.download)return NextResponse.json({count:rows.length,ready:preview.vouchers.length,issues:preview.issues.slice(0,30),issueCount:preview.issues.length,vouchers:preview.vouchers.slice(0,10)},{headers:{'Cache-Control':'private, no-store'}});
    if(preview.issues.length)return NextResponse.json({error:`Resolve ${preview.issues.length} transaction issues before exporting.`,issues:preview.issues.slice(0,30)},{status:409});
    return new NextResponse(xml,{headers:{'Content-Type':'application/xml; charset=utf-8','Content-Disposition':'attachment; filename="bankverto-tally-vouchers.xml"','Cache-Control':'private, no-store'}});
  }catch(reason){return NextResponse.json({error:reason instanceof Error?reason.message:'Could not prepare accounting vouchers.'},{status:400});}
}
