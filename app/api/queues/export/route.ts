import {handleCallback} from "@vercel/queue";
import crypto from "node:crypto";
import {createClient as storageClient} from "@supabase/supabase-js";
import {exportWorkerOperation} from "@/lib/export-worker-bridge";
import {csvCell,exportHeaders} from "@/lib/exports";
import {transactionWorkbook} from "@/lib/excel";

const pageSize=5000;

function rowFromPayload(r:Record<string,unknown>,ca:boolean):unknown[]{
 return [
  r.statement_sequence,r.transaction_date,r.transaction_time,r.value_date,r.merchant_raw,r.bank_reference,
  r.merchant_name,r.merchant_name_source,r.merchant_name_confidence,r.merchant_name_incomplete,
  r.transaction_label,r.transaction_type,r.payment_rail,r.identity_type,r.amount,r.currency,r.direction,
  r.running_balance,r.category_name??"Uncategorized",r.confidence,r.review_required,r.source_page,r.source_row,
  ...(ca?[r.ledger_account,r.tax_code]:[]),
 ];
}

export const POST: (request:Request)=>Promise<Response> = handleCallback(async(message:{exportId?:string})=>{
 if(!message?.exportId||typeof message.exportId!=="string")throw new Error("invalid_export_message");
 const workerId=crypto.randomUUID();
 const claim=await exportWorkerOperation(message.exportId,workerId,'claim');
 if(['completed','failed','missing'].includes(claim.status))return;
 if(claim.status!=='claimed')throw new Error("export_busy");
 const job=claim.job,ca=claim.ca===true;
 if(!job||!['csv','json','xlsx'].includes(job.format)||!Number.isInteger(job.row_count)||job.row_count<0||job.row_count>100000)throw new Error("export_job_missing");
 try{
  const headers=ca?[...exportHeaders,"Ledger account","Tax code"]:[...exportHeaders];
  const rows:unknown[][]=[];
  for(let offset=0;offset<Number(job.row_count||0);offset+=pageSize){
   const {rows:items}=await exportWorkerOperation(job.id,workerId,'read',offset);
   if(!Array.isArray(items)||items.length!==Math.min(pageSize,job.row_count-offset))throw new Error("export_snapshot_incomplete");
   for(const item of items)rows.push(rowFromPayload((item.payload||{}) as Record<string,unknown>,ca));
  }
  if(rows.length!==Number(job.row_count||0))throw new Error("export_snapshot_incomplete");

  let bytes:Buffer;let contentType:string;
  if(job.format==="csv"){
   bytes=Buffer.from("\ufeff"+[headers,...rows].map(row=>row.map(csvCell).join(",")).join("\r\n"),"utf8");
   contentType="text/csv; charset=utf-8";
  }else if(job.format==="json"){
   bytes=Buffer.from(JSON.stringify({workspaceId:job.workspace_id,transactions:rows.map(row=>Object.fromEntries(headers.map((key,index)=>[key,row[index]??null])))}),"utf8");
   contentType="application/json";
  }else if(job.format==="xlsx"){
   bytes=Buffer.from(await transactionWorkbook(headers,rows));
   contentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }else throw new Error("invalid_export_format");

  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)throw new Error("export_storage_unavailable");
  const storage=storageClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {error:uploadError}=await storage.storage.from("bankverto-exports").uploadToSignedUrl(claim.storagePath,claim.uploadToken,bytes,{contentType,cacheControl:"60"});
  if(uploadError)throw new Error("export_storage_failed");
  await exportWorkerOperation(job.id,workerId,'complete');
 }catch(error){
  // A lost completion response must not undo a completed job. The bridge only
  // changes jobs that still have this worker's active lease.
  try{const result=await exportWorkerOperation(message.exportId,workerId,'fail');if(result.terminal)return}catch{}
  throw error;
 }
},{
 visibilityTimeoutSeconds:600,
 retry:(error)=>({afterSeconds:error instanceof Error&&error.message==="export_busy"?15:30}),
});

export const dynamic="force-dynamic";
