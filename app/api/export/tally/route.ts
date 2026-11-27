import {NextResponse} from 'next/server';
import {workflowContext,UUID} from '@/lib/workflow-context';
import {recordAudit} from '@/lib/audit';
import {tallyWorkbook} from '@/lib/exports/tally-xlsx';
import {prepareVouchers,tallyXml,type AccountingRow} from '@/lib/accounting';

export async function POST(request:Request){
  const ctx=await workflowContext(request,true);if('error' in ctx)return ctx.error;
  if(!ctx.ca||!ctx.clientId)return NextResponse.json({error:'Select a practice and one client for this accounting export.'},{status:400});
  const body=await request.json().catch(()=>null) as {documentId?:string;bankLedger?:string;company?:string;download?:boolean;format?:string;suspenseLedger?:string;allowUnreviewed?:boolean}|null;
  if(!body?.documentId||!UUID.test(body.documentId)||typeof body.bankLedger!=='string'||typeof body.company!=='string')return NextResponse.json({error:'Choose a statement, company and bank ledger.'},{status:400});
  const {data:allowed,error:permissionError}=await ctx.s.rpc('has_plan_feature',{p_user_id:ctx.user.id,p_workspace_id:ctx.workspaceId,p_feature_key:'tally_compatible_exports'});
  if(permissionError)return NextResponse.json({error:'Could not check accounting export access.'},{status:503});
  if(allowed!==true)return NextResponse.json({error:'Accounting exports require CA Solo or higher.',code:'plan_required'},{status:403});
  const {data:doc}=await ctx.s.from('documents').select('id,status,client_documents!inner(client_id)').eq('id',body.documentId).eq('workspace_id',ctx.workspaceId).eq('client_documents.client_id',ctx.clientId).maybeSingle();
  if(!doc||doc.status!=='completed')return NextResponse.json({error:'Choose a completed statement from the selected client.'},{status:400});
  if(body.format!==undefined&&!['tally_xml','tally_xlsx'].includes(body.format))return NextResponse.json({error:'Invalid Tally format.'},{status:400});
  const rate=await ctx.s.rpc('consume_api_quota',{p_bucket:'export'});
  if(rate.error||rate.data!==true)return NextResponse.json({error:'Export capacity is unavailable. Please retry.'},{status:rate.error?503:429});
  const result=await ctx.s.rpc('export_tally_statement_snapshot',{p_document_id:doc.id,p_client_id:ctx.clientId});
  if(result.error)return NextResponse.json({error:result.error.message.includes('export_row_limit')?'This statement exceeds the export row limit.':'Could not read this statement for export.'},{status:result.error.message.includes('export_row_limit')?413:503});
  const profile=await ctx.s.from('ca_tally_profiles').select('company,ledgers').eq('workspace_id',ctx.workspaceId).eq('client_id',ctx.clientId).maybeSingle();
  if(profile.error)return NextResponse.json({error:'Could not verify client ledger settings.'},{status:503});
  const ledgerNames=new Set<string>((Array.isArray(profile.data?.ledgers)?profile.data.ledgers:[]).map((ledger:{name:string})=>ledger.name));
  if(profile.data?.company&&body.company.trim()!==profile.data.company)return NextResponse.json({error:'Use the exact company saved for this client.'},{status:400});
  const rows=(result.data||[]) as AccountingRow[];
  if(!rows.length)return NextResponse.json({error:'No transactions match this statement and date range.'},{status:400});
  try{
    const preview=prepareVouchers(rows,body.bankLedger,{suspenseLedger:typeof body.suspenseLedger==='string'?body.suspenseLedger:undefined,allowUnreviewed:body.allowUnreviewed===true});
    if(ledgerNames.size){
      for(const row of preview.vouchers.filter(v=>v.entries.some(e=>!ledgerNames.has(e.ledger))))preview.issues.push({id:row.id,message:'A ledger is not in the client’s imported Chart of Accounts.'});
      preview.vouchers=preview.vouchers.filter(v=>v.entries.every(e=>ledgerNames.has(e.ledger)));
    }
    const xml=tallyXml(preview.vouchers,body.company);
    if(!body.download)return NextResponse.json({count:rows.length,ready:preview.vouchers.length,issues:preview.issues.slice(0,30),issueCount:preview.issues.length,vouchers:preview.vouchers.slice(0,10)},{headers:{'Cache-Control':'private, no-store'}});
    if(preview.issues.length)return NextResponse.json({error:`Resolve ${preview.issues.length} transaction issues before exporting.`,issues:preview.issues.slice(0,30)},{status:409});
    const format=body.format==='tally_xlsx'?'tally_xlsx':'tally_xml';
    if(format==='tally_xlsx'){
      const buffer=await tallyWorkbook(preview.vouchers);
      await recordAudit(ctx.s,{workspaceId:ctx.workspaceId,action:'statement.tally_exported',entityType:'document',entityId:doc.id,metadata:{format,count:rows.length}});
      return new NextResponse(new Uint8Array(buffer),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="bankverto-tally-vouchers.xlsx"','Cache-Control':'private, no-store'}});
    }
    await recordAudit(ctx.s,{workspaceId:ctx.workspaceId,action:'statement.tally_exported',entityType:'document',entityId:doc.id,metadata:{format,count:rows.length}});
    return new NextResponse(xml,{headers:{'Content-Type':'application/xml; charset=utf-8','Content-Disposition':'attachment; filename="bankverto-tally-vouchers.xml"','Cache-Control':'private, no-store'}});
  }catch(reason){return NextResponse.json({error:reason instanceof Error?reason.message:'Could not prepare accounting vouchers.'},{status:400});}
}
