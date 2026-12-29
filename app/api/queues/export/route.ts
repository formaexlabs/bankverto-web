import {handleCallback} from "@vercel/queue";
import crypto from "node:crypto";
import {createClient as storageClient} from "@supabase/supabase-js";
import {exportWorkerOperation,markTransactionsExported} from "@/lib/exports/worker";
import {createServiceAdmin} from "@/lib/supabase/service-admin";
import {resolveExportDateBasis,type ExportDateBasis} from "@/lib/exports/rows";
import {prepareValidatedTallyVouchers,serializeStandardExport,serializeTallyExport,type StandardExportFormat,type TallyExportFormat} from "@/lib/exports/serialize";
import {type AccountingRow} from "@/lib/accounting";

const pageSize=5000;

export const POST: (request:Request)=>Promise<Response> = handleCallback(async(message:{exportId?:string})=>{
 if(!message?.exportId||typeof message.exportId!=="string")throw new Error("invalid_export_message");
 const workerId=crypto.randomUUID();
 const claim=await exportWorkerOperation(message.exportId,workerId,'claim');
 if(['completed','failed','missing'].includes(claim.status))return;
 if(claim.status!=='claimed')throw new Error("export_busy");
 const job=claim.job;
 if(!job||!['csv','json','xlsx','tally_xml','tally_xlsx'].includes(job.format)||!Number.isInteger(job.row_count)||job.row_count<0||job.row_count>100000)throw new Error("export_job_missing");
 try{
  const tally=job.format==='tally_xml'||job.format==='tally_xlsx';
  const snapshot:Record<string,unknown>[]=[];
  const tallyRows:AccountingRow[]=[];
  let standardDateBasis:ExportDateBasis='posting';
  let standardLens:'personal'|'ca'='personal';
  let tallyOptions:{company:string;enforceCompanyName?:boolean;includeExported?:boolean;bankLedger:string;suspenseLedger:string;allowUnreviewed:boolean;ledgers:{name:string;group?:string|null}[];dateBasis?:ExportDateBasis;financialYear?:string;fyAction?:'warn'|'filter'|'clamp';allowOutOfFy?:boolean;inlineMasterLedgers?:{name:string;group:string}[]}|undefined;
  for(let offset=0;offset<Number(job.row_count||0);offset+=pageSize){
   const {rows:items}=await exportWorkerOperation(job.id,workerId,'read',offset);
   if(!Array.isArray(items)||items.length!==Math.min(pageSize,job.row_count-offset))throw new Error("export_snapshot_incomplete");
   for(const item of items){
    if(tally){
      const payload=item.payload as {row?:AccountingRow;options?:typeof tallyOptions}|null;
      if(!payload?.row)throw Error('export_snapshot_incomplete');
      if(item.ordinal===1)tallyOptions=payload.options;
      tallyRows.push(payload.row);
    }else {
      const payload=(item.payload||{}) as Record<string,unknown>;
      if(item.ordinal===1){
        standardDateBasis=resolveExportDateBasis(typeof payload.dateBasis==='string'?payload.dateBasis:undefined);
        if(payload.lens==='ca')standardLens='ca';
      }
      snapshot.push(payload);
    }
   }
  }
  if((tally?tallyRows.length:snapshot.length)!==Number(job.row_count||0))throw new Error("export_snapshot_incomplete");

  let bytes:Buffer;let contentType:string;
  if(tally){
   if(!tallyOptions||!tallyRows.length||tallyRows.length>25000||!Array.isArray(tallyOptions.ledgers))throw Error('export_snapshot_incomplete');
   const prepared=prepareValidatedTallyVouchers({
    rows:tallyRows,
    bankLedger:tallyOptions.bankLedger,
    suspenseLedger:tallyOptions.suspenseLedger,
    company:tallyOptions.company,
    enforceCompanyName:tallyOptions.enforceCompanyName,
    allowUnreviewed:tallyOptions.allowUnreviewed,
    includeExported:tallyOptions.includeExported,
    ledgers:tallyOptions.ledgers,
    dateBasis:resolveExportDateBasis(tallyOptions.dateBasis),
    financialYear:tallyOptions.financialYear,
    fyAction:tallyOptions.fyAction,
    inlineMasterLedgers:tallyOptions.inlineMasterLedgers,
   });
   if((prepared.fyWarning&&prepared.fyWarning.action==='warn'&&tallyOptions.allowOutOfFy!==true)||prepared.issues.length||!prepared.vouchers.length){
    await exportWorkerOperation(job.id,workerId,'reject');return;
   }
   ({bytes,contentType}=await serializeTallyExport(job.format as TallyExportFormat,prepared.vouchers,tallyOptions.company,{
    enforceCompanyName:tallyOptions.enforceCompanyName,
    inlineMasterLedgers:tallyOptions.inlineMasterLedgers,
   }));
  }else if(job.format==='csv'||job.format==='json'||job.format==='xlsx'){
   ({bytes,contentType}=await serializeStandardExport({
    format:job.format as StandardExportFormat,
    workspaceId:job.workspace_id,
    snapshot,
    lens:standardLens,
    dateBasis:standardDateBasis,
   }));
  }else throw new Error("invalid_export_format");

  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)throw new Error("export_storage_unavailable");
  const storage=storageClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {error:uploadError}=await storage.storage.from("bankverto-exports").uploadToSignedUrl(claim.storagePath,claim.uploadToken,bytes,{contentType,cacheControl:"60"});
  if(uploadError)throw new Error("export_storage_failed");
  await exportWorkerOperation(job.id,workerId,'complete');
  if(tally){
   const exportedSet=new Set<string>();
   for(const r of tallyRows){
    if(!r.is_contra_secondary&&(tallyOptions?.includeExported||!r.exported_at)){
     exportedSet.add(r.id);
     if(r.paired_transaction_id)exportedSet.add(r.paired_transaction_id);
    }
   }
   await markTransactionsExported(createServiceAdmin(AbortSignal.timeout(10_000)),job.workspace_id,[...exportedSet]).catch(()=>{});
  }
 }catch(error){
  // A lost completion response must not undo a completed job. The worker only
  // changes jobs that still have this worker's active lease.
  try{const result=await exportWorkerOperation(message.exportId,workerId,'fail');if(result.terminal)return}catch(failErr){
   console.error("export_worker_fail_transition_failed",{
    stage:"queue_export_fail",
    exportId:message.exportId,
    workerId,
    jobFormat:job.format,
    error:failErr instanceof Error?failErr.message.slice(0,160):"unknown_error",
   });
  }
  throw error;
 }
},{
 visibilityTimeoutSeconds:600,
 retry:(error)=>({afterSeconds:error instanceof Error&&error.message==="export_busy"?15:30}),
});

export const dynamic="force-dynamic";
