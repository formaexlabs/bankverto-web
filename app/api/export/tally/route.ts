import {NextResponse} from 'next/server';
import {workflowContext,UUID} from '@/lib/workflow-context';
import {prepareValidatedTallyVouchers,serializeTallyExport} from '@/lib/exports/serialize';
import {type AccountingRow} from '@/lib/accounting';
import {attachInvoiceBillAllocations} from '../../../../lib/ca-invoice-bills';
import {missingTallyMasters,suggestInlineMasterGroup,tallyMasterXml} from '@/lib/tally-masters';
import {recordAudit} from '@/lib/audit';
import {transactionMeaning} from '@/lib/transaction-meaning';
import {sumDecimals} from '@/lib/decimal-format';

export async function POST(request:Request){
  const ctx=await workflowContext(request,true);if('error' in ctx)return ctx.error;
  if(!ctx.ca||!ctx.clientId)return NextResponse.json({error:'Select a practice and one client for this accounting export.'},{status:400});
  const body=await request.json().catch(()=>null) as {documentId?:string;bankLedger?:string;company?:string;enforceCompanyName?:boolean;includeInlineMasters?:boolean;includeExported?:boolean;download?:boolean;sync?:boolean;format?:string;suspenseLedger?:string;allowUnreviewed?:boolean;masterSelections?:unknown;confirmMasters?:boolean;financialYear?:string;fyAction?:'warn'|'filter'|'clamp';allowOutOfFy?:boolean;dateBasis?:'posting'|'value'}|null;
  if(!body?.documentId||!UUID.test(body.documentId)||(body.bankLedger!==undefined&&typeof body.bankLedger!=='string'))return NextResponse.json({error:'Choose a statement and bank ledger.'},{status:400});
  const company=typeof body.company==='string'?body.company.trim():'';
  const {data:allowed,error:permissionError}=await ctx.s.rpc('has_plan_feature',{p_user_id:ctx.user.id,p_workspace_id:ctx.workspaceId,p_feature_key:'tally_compatible_exports'});
  if(permissionError)return NextResponse.json({error:'Could not check accounting export access.'},{status:503});
  if(allowed!==true)return NextResponse.json({error:'Accounting exports require CA Solo or higher.',code:'plan_required'},{status:403});
  const {data:doc}=await ctx.s.from('documents').select('id,status,bank_account_id,statement_metadata,client_documents!inner(client_id)').eq('id',body.documentId).eq('workspace_id',ctx.workspaceId).eq('client_documents.client_id',ctx.clientId).maybeSingle();
  if(!doc||doc.status!=='completed')return NextResponse.json({error:'Choose a completed statement from the selected client.'},{status:400});
  if(body.suspenseLedger!==undefined&&typeof body.suspenseLedger!=='string')return NextResponse.json({error:'Invalid suspense ledger.'},{status:400});
  if(body.format!==undefined&&!['tally_xml','tally_xlsx'].includes(body.format))return NextResponse.json({error:'Invalid Tally format.'},{status:400});
  const mastersRequested=body.masterSelections!==undefined;
  if(mastersRequested&&(body.download===true||body.confirmMasters!==true||!Array.isArray(body.masterSelections)||!body.masterSelections.length||body.masterSelections.length>100))
    return NextResponse.json({error:'Confirm separate ledger-master generation; choose 1–100 exact names and groups.'},{status:400});
  const profile=await ctx.s.from('ca_tally_profiles').select('company,bank_ledger,suspense_ledger,ledgers,enforce_company_name').eq('workspace_id',ctx.workspaceId).eq('client_id',ctx.clientId).maybeSingle();
  if(profile.error)return NextResponse.json({error:'Could not verify client ledger settings.'},{status:503});
  let boundBankLedger='';
  if(doc.bank_account_id){
    const {data:bankAcc}=await ctx.s.from('ca_client_bank_accounts').select('tally_ledger_name').eq('id',doc.bank_account_id).eq('workspace_id',ctx.workspaceId).maybeSingle();
    if(typeof bankAcc?.tally_ledger_name==='string')boundBankLedger=bankAcc.tally_ledger_name.trim();
  }
  if(!boundBankLedger&&typeof (doc.statement_metadata as Record<string,unknown>|null)?.bound_tally_ledger==='string'){
    boundBankLedger=String((doc.statement_metadata as Record<string,unknown>).bound_tally_ledger).trim();
  }
  const resolvedBankLedger=(typeof body.bankLedger==='string'?body.bankLedger.trim():'')||boundBankLedger||(profile.data?.bank_ledger?.trim()||'');
  if(!resolvedBankLedger){
    return NextResponse.json({error:'Bank ledger name is missing. Complete Tally Setup (Primary Bank Ledger) for this client before exporting.',code:'bank_ledger_required'},{status:400});
  }
  const resolvedSuspenseLedger=(typeof body.suspenseLedger==='string'?body.suspenseLedger.trim():'')||(profile.data?.suspense_ledger?.trim()||'Suspense A/c');
  const dateBasis=body.dateBasis==='value'?'value':'posting';
  const fyAction=body.fyAction==='filter'||body.fyAction==='clamp'?body.fyAction:'warn';
  const profileEnforce=Boolean((profile.data as {enforce_company_name?:boolean}|null)?.enforce_company_name);
  const requestedEnforce=typeof body.enforceCompanyName==='boolean'?body.enforceCompanyName:profileEnforce;
  const hasNonDefaultQueueOptions=
    dateBasis==='value'||
    body.includeInlineMasters===true||
    body.includeExported===true||
    fyAction==='filter'||
    fyAction==='clamp'||
    requestedEnforce!==profileEnforce||
    body.allowOutOfFy===true;
  const fyRequested=typeof body.financialYear==='string'&&Boolean(body.financialYear.trim());
  const needsFyWarnCheck=body.download===true&&body.sync!==true&&!hasNonDefaultQueueOptions&&fyRequested&&fyAction==='warn'&&body.allowOutOfFy!==true;
  if(body.download===true&&body.sync!==true&&!hasNonDefaultQueueOptions&&!needsFyWarnCheck){
    const format=body.format==='tally_xlsx'?'tally_xlsx':'tally_xml';
    const queued=await ctx.s.rpc('prepare_tally_statement_export',{p_workspace:ctx.workspaceId,p_client:ctx.clientId,p_document:doc.id,p_format:format,
      p_company:company,p_bank:resolvedBankLedger,p_suspense:resolvedSuspenseLedger,p_allow_unreviewed:body.allowUnreviewed===true});
    if(queued.error||typeof queued.data!=='string'){
      const code=queued.error?.message||'';
      return NextResponse.json({error:'The export could not be queued. Refresh the preview and retry.'},{status:code.includes('api_rate_limited')?429:code.includes('export_access_denied')?403:code.includes('export_row_limit')?413:503});
    }
    const exportId=queued.data;
    try{
      const {send}=await import('@vercel/queue');
      await send('bankverto-exports',{exportId},{idempotencyKey:'export:'+exportId});
    }catch{
      await ctx.s.rpc('fail_transaction_export_dispatch',{p_export_id:exportId});
      return NextResponse.json({error:'The export could not be scheduled. Please retry.',exportId},{status:503});
    }
    return NextResponse.json({exportId,status:'queued'},{status:202,headers:{'Cache-Control':'private, no-store'}});
  }
  const rate=await ctx.s.rpc('consume_api_quota',{p_bucket:'export'});
  if(rate.error||rate.data!==true)return NextResponse.json({error:'Export capacity is unavailable. Please retry.'},{status:rate.error?503:429});
  const result=await ctx.s.rpc('export_tally_statement_snapshot',{p_document_id:doc.id,p_client_id:ctx.clientId});
  if(result.error)return NextResponse.json({error:result.error.message.includes('export_row_limit')?'This statement exceeds the export row limit.':'Could not read this statement for export.'},{status:result.error.message.includes('export_row_limit')?413:503});
  const chartLedgers=Array.isArray(profile.data?.ledgers)?profile.data.ledgers as {name:string;group?:string|null}[]:[];
  if(requestedEnforce&&profile.data?.company&&company!==profile.data.company)return NextResponse.json({error:'Use the exact company saved for this client.'},{status:400});
  const rawRows=(result.data||[]) as AccountingRow[];
  if(!rawRows.length)return NextResponse.json({error:'No transactions match this statement and date range.'},{status:400});
  if(needsFyWarnCheck){
    try{
      const fyPreview=prepareValidatedTallyVouchers({
        rows:rawRows,
        bankLedger:resolvedBankLedger,
        suspenseLedger:resolvedSuspenseLedger,
        company,
        enforceCompanyName:requestedEnforce,
        allowUnreviewed:body.allowUnreviewed===true,
        ledgers:chartLedgers,
        dateBasis,
        financialYear:body.financialYear,
        fyAction:'warn',
      });
      if(fyPreview.fyWarning&&fyPreview.fyWarning.outOfFyCount>0){
        return NextResponse.json({error:`${fyPreview.fyWarning.outOfFyCount} statement row(s) fall outside ${fyPreview.fyWarning.financialYear} (${fyPreview.fyWarning.start} to ${fyPreview.fyWarning.end}). Filter or clamp dates to the active FY before exporting.`,fyWarning:fyPreview.fyWarning},{status:409});
      }
    }catch(reason){
      return NextResponse.json({error:reason instanceof Error?reason.message:'Could not validate Financial Year boundaries.'},{status:400});
    }
    const format=body.format==='tally_xlsx'?'tally_xlsx':'tally_xml';
    const queued=await ctx.s.rpc('prepare_tally_statement_export',{p_workspace:ctx.workspaceId,p_client:ctx.clientId,p_document:doc.id,p_format:format,
      p_company:company,p_bank:resolvedBankLedger,p_suspense:resolvedSuspenseLedger,p_allow_unreviewed:body.allowUnreviewed===true});
    if(queued.error||typeof queued.data!=='string'){
      const code=queued.error?.message||'';
      return NextResponse.json({error:'The export could not be queued. Refresh the preview and retry.'},{status:code.includes('api_rate_limited')?429:code.includes('export_access_denied')?403:code.includes('export_row_limit')?413:503});
    }
    const exportId=queued.data;
    try{
      const {send}=await import('@vercel/queue');
      await send('bankverto-exports',{exportId},{idempotencyKey:'export:'+exportId});
    }catch{
      await ctx.s.rpc('fail_transaction_export_dispatch',{p_export_id:exportId});
      return NextResponse.json({error:'The export could not be scheduled. Please retry.',exportId},{status:503});
    }
    return NextResponse.json({exportId,status:'queued'},{status:202,headers:{'Cache-Control':'private, no-store'}});
  }
  if(body.download===true&&rawRows.length>5000){
    return NextResponse.json({error:'This statement exceeds the 5,000-row direct download limit for custom export options. Filter by Financial Year or reset to default queue options.',code:'sync_export_row_limit'},{status:422});
  }
  const attachedRows=await attachInvoiceBillAllocations(ctx.s,ctx.workspaceId,rawRows).catch(()=>rawRows);
  try{
    const preview=prepareValidatedTallyVouchers({
      rows:attachedRows,
      bankLedger:resolvedBankLedger,
      suspenseLedger:resolvedSuspenseLedger,
      company,
      enforceCompanyName:requestedEnforce,
      allowUnreviewed:body.allowUnreviewed===true,
      includeExported:body.includeExported===true,
      ledgers:chartLedgers,
      dateBasis,
      financialYear:typeof body.financialYear==='string'?body.financialYear:undefined,
      fyAction,
    });
    const rows=preview.rows;
    const fyWarning=preview.fyWarning;
    if(fyWarning&&!rows.length){
      return NextResponse.json({error:`No transactions fall within ${fyWarning.financialYear} (${fyWarning.start} to ${fyWarning.end}).`,fyWarning},{status:400});
    }
    const saved=profile.data;
    const bankMatchesProfile=Boolean(saved&&(saved.bank_ledger===resolvedBankLedger||boundBankLedger===resolvedBankLedger));
    const exactProfile=Boolean(saved&&bankMatchesProfile&&saved.suspense_ledger===resolvedSuspenseLedger&&(!requestedEnforce||(saved.company&&saved.company===company)));
    const masterOptions=exactProfile?missingTallyMasters(preview.allVouchers,saved!.ledgers,resolvedBankLedger,resolvedSuspenseLedger):{names:[],groups:[]};
    if(mastersRequested){
      if(!exactProfile||!masterOptions.groups.length)return NextResponse.json({error:'Import and save the client’s exact Chart of Accounts and parent groups before preparing masters.'},{status:409});
      const xml=tallyMasterXml(saved!.company||company,body.masterSelections,masterOptions,{enforceCompanyName:body.enforceCompanyName!==false});
      await recordAudit(ctx.s,{workspaceId:ctx.workspaceId,action:'tally_ledger_masters_exported',entityType:'document',entityId:doc.id,metadata:{client_id:ctx.clientId,count:(body.masterSelections as unknown[]).length}});
      return new NextResponse(xml,{headers:{'Content-Type':'application/xml; charset=utf-8','Content-Disposition':'attachment; filename="bankverto-tally-ledger-masters.xml"','Cache-Control':'private, no-store'}});
    }

    const rowHintByLedger=new Map<string,{direction?:string;categoryKind?:string|null;ledgerKind?:string|null}>();
    for(const r of rows){
      if(r.is_contra_secondary)continue;
      const ledgerName=(r.ledger_account||r.invoice_counterparty||'').trim().toLowerCase();
      if(ledgerName&&!rowHintByLedger.has(ledgerName)){
        rowHintByLedger.set(ledgerName,{direction:r.direction,categoryKind:r.category_kind??null,ledgerKind:r.ledger_kind??null});
      }
    }
    const unmappedRows=rows.filter(r=>!r.is_contra_secondary&&(!r.ledger_account?.trim()||r.ledger_account.trim().toLowerCase()===resolvedSuspenseLedger.toLowerCase()));
    const ledgerVoucherCount=new Map<string,number>();
    if(masterOptions.names.length){
      const missingNameSet=new Set(masterOptions.names);
      for(const v of preview.allVouchers){
        const seenInVoucher=new Set<string>();
        for(const e of v.entries){
          if(missingNameSet.has(e.ledger)&&!seenInVoucher.has(e.ledger)){
            seenInVoucher.add(e.ledger);
            ledgerVoucherCount.set(e.ledger,(ledgerVoucherCount.get(e.ledger)??0)+1);
          }
        }
      }
    }
    const unmappedCounterparties=new Map<string,{name:string;source:'missing_coa'|'unmapped_counterparty';suggestedGroup:string;count:number}>();
    for(const name of masterOptions.names){
      const hint=rowHintByLedger.get(name.toLowerCase());
      unmappedCounterparties.set(`coa:${name.toLowerCase()}`,{name,source:'missing_coa',suggestedGroup:suggestInlineMasterGroup({direction:hint?.direction,categoryKind:hint?.categoryKind,ledgerKind:hint?.ledgerKind}),count:ledgerVoucherCount.get(name)||1});
    }
    for(const r of unmappedRows){
      const label=(transactionMeaning(r,'ca').counterparty||r.merchant_name||r.merchant_raw||'Unmapped entry').trim();
      const key=`unmapped:${label.toLowerCase()}`;
      const existing=unmappedCounterparties.get(key);
      if(existing)existing.count++;
      else unmappedCounterparties.set(key,{name:label,source:'unmapped_counterparty',suggestedGroup:suggestInlineMasterGroup({direction:r.direction,categoryKind:r.category_kind??null,ledgerKind:r.ledger_kind??null}),count:1});
    }
    const unmappedLedgers=[...unmappedCounterparties.values()].slice(0,100);

    const chartGroupByName=new Map(chartLedgers.map(l=>[l.name.trim().toLowerCase(),l.group??null]));
    const inlineMasterCandidates=masterOptions.names.length
      ?masterOptions.names
      :[...new Set(preview.vouchers.flatMap(v=>v.entries.map(e=>e.ledger.trim())).filter(name=>{
        const lower=name.toLowerCase();
        return lower!==resolvedBankLedger.toLowerCase()&&lower!==resolvedSuspenseLedger.toLowerCase()&&lower!=='cash';
      }))].sort((a,b)=>a.localeCompare(b));
    const inlineMasterTotal=inlineMasterCandidates.length;
    const inlineMasterOverflow=body.includeInlineMasters===true&&inlineMasterTotal>100;
    const inlineMasterLedgers=body.includeInlineMasters===true&&inlineMasterTotal>0
      ?inlineMasterCandidates.slice(0,100).map(name=>{
        const hint=rowHintByLedger.get(name.toLowerCase());
        return {name,group:suggestInlineMasterGroup({coaGroup:chartGroupByName.get(name.toLowerCase())??null,direction:hint?.direction,categoryKind:hint?.categoryKind,ledgerKind:hint?.ledgerKind})};
      })
      :undefined;
    const validated=inlineMasterLedgers?.length
      ?prepareValidatedTallyVouchers({
        rows:attachedRows,
        bankLedger:resolvedBankLedger,
        suspenseLedger:resolvedSuspenseLedger,
        company,
        enforceCompanyName:requestedEnforce,
        allowUnreviewed:body.allowUnreviewed===true,
        includeExported:body.includeExported===true,
        ledgers:chartLedgers,
        dateBasis,
        financialYear:typeof body.financialYear==='string'?body.financialYear:undefined,
        fyAction,
        inlineMasterLedgers,
      })
      :preview;
    const requestedFormat=body.format==='tally_xlsx'?'tally_xlsx':'tally_xml';
    if(body.download===true&&(body.sync===true||hasNonDefaultQueueOptions)){
      if(inlineMasterOverflow){
        return NextResponse.json({error:`Inline Ledger Masters limit exceeded (${inlineMasterTotal} ledgers found). Export the standalone All Masters XML first, refresh Chart of Accounts, then export Vouchers.`,code:'inline_master_overflow'},{status:409});
      }
      if(fyWarning&&fyWarning.action==='warn'&&body.allowOutOfFy!==true){
        return NextResponse.json({error:`${fyWarning.outOfFyCount} statement row(s) fall outside ${fyWarning.financialYear} (${fyWarning.start} to ${fyWarning.end}). Filter or clamp dates to the active FY before exporting.`,fyWarning},{status:409});
      }
      if(validated.issues.length){
        return NextResponse.json({error:'Resolve voucher issues before downloading Tally XML.',issues:validated.issues.slice(0,30)},{status:409});
      }
      const {bytes,contentType}=await serializeTallyExport(requestedFormat,validated.vouchers,company,{enforceCompanyName:requestedEnforce,inlineMasterLedgers});
      const exportedSet=new Set<string>(validated.vouchers.map(v=>v.id));
      for(const r of rows){
        if(exportedSet.has(r.id)&&r.paired_transaction_id)exportedSet.add(r.paired_transaction_id);
      }
      const exportedIds=[...exportedSet];
      if(exportedIds.length){
        const now=new Date().toISOString();
        for(let i=0;i<exportedIds.length;i+=500){
          await ctx.s.from('transactions').update({review_status:'exported',exported_at:now}).eq('workspace_id',ctx.workspaceId).in('id',exportedIds.slice(i,i+500));
        }
      }
      await recordAudit(ctx.s,{workspaceId:ctx.workspaceId,action:'tally_xml_sync_exported',entityType:'document',entityId:doc.id,metadata:{client_id:ctx.clientId,count:exportedIds.length,format:requestedFormat}});
      const filename=requestedFormat==='tally_xlsx'?'bankverto-tally-vouchers.xlsx':'bankverto-tally-vouchers.xml';
      return new NextResponse(new Uint8Array(bytes),{headers:{'Content-Type':contentType,'Content-Disposition':`attachment; filename="${filename}"`,'Cache-Control':'private, no-store'}});
    }
    const debitAmounts:string[]=[],creditAmounts:string[]=[];
    const byType:{Payment:number;Receipt:number;Contra:number}={Payment:0,Receipt:0,Contra:0};
    for(const v of validated.vouchers){
      if(v.type==='Payment'||v.type==='Receipt'||v.type==='Contra')byType[v.type]++;
      for(const e of v.entries){
        const abs=e.amount.replace(/^-/,'');
        if(e.debit)debitAmounts.push(abs);
        else creditAmounts.push(abs);
      }
    }
    const summary={
      totalDebit:sumDecimals(debitAmounts.length?debitAmounts:['0']),
      totalCredit:sumDecimals(creditAmounts.length?creditAmounts:['0']),
      byType,
      missingMasterCount:masterOptions.names.length,
    };
    return NextResponse.json({count:rows.length,ready:validated.vouchers.length,issues:validated.issues.slice(0,30),issueCount:validated.issues.length,warnings:validated.warnings.slice(0,50),warningCount:validated.warnings.length,vouchers:validated.vouchers.slice(0,10),masterOptions,unmappedCount:unmappedRows.length,unmappedLedgers,fyWarning,inlineMasterCount:inlineMasterLedgers?.length??0,inlineMasterTotal,inlineMasterOverflow,summary},{headers:{'Cache-Control':'private, no-store'}});
  }catch(reason){return NextResponse.json({error:reason instanceof Error?reason.message:'Could not prepare accounting vouchers.'},{status:400});}
}


export async function GET(request:Request){
 const ctx=await workflowContext(request,true);if('error' in ctx)return ctx.error;
 if(!ctx.ca||!ctx.clientId)return NextResponse.json({error:'Select one client.'},{status:400});
 const feature=await ctx.s.rpc('has_plan_feature',{p_user_id:ctx.user.id,p_workspace_id:ctx.workspaceId,p_feature_key:'tally_compatible_exports'});
 if(feature.error||feature.data!==true)return NextResponse.json({error:'Accounting export access is unavailable.'},{status:feature.error?503:403});
 const result=await ctx.s.from('exports').select('id,format,status,row_count,error_code,created_at,expires_at').eq('requested_by',ctx.user.id)
  .eq('workspace_id',ctx.workspaceId).eq('client_id',ctx.clientId).in('format',['tally_xml','tally_xlsx']).gt('expires_at',new Date().toISOString())
  .order('created_at',{ascending:false}).limit(20);
 if(result.error)return NextResponse.json({error:'Export history unavailable.'},{status:503});
 return NextResponse.json({jobs:result.data||[]},{headers:{'Cache-Control':'private, no-store'}});
}
