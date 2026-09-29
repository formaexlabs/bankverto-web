import {handleCallback} from "@vercel/queue";
import crypto from "node:crypto";
import {createAdminClient} from "@/lib/supabase/admin";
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

export const POST=handleCallback(async(message:{exportId?:string})=>{
 if(!message?.exportId||typeof message.exportId!=="string")throw new Error("invalid_export_message");
 const admin=createAdminClient();const workerId=crypto.randomUUID();
 const {data:claim,error:claimError}=await admin.rpc("claim_export_job",{p_export_id:message.exportId,p_worker_id:workerId});
 if(claimError)throw new Error("export_claim_failed");
 if(claim==="completed"||claim==="failed"||claim==="missing")return;
 if(claim!=="claimed")throw new Error("export_busy");

 try{
  const {data:job,error:jobError}=await admin.from("exports").select("id,workspace_id,format,row_count,attempts").eq("id",message.exportId).eq("worker_id",workerId).single();
  if(jobError||!job)throw new Error("export_job_missing");
  const {data:workspace}=await admin.from("workspaces").select("workspace_type").eq("id",job.workspace_id).single();
  const ca=workspace?.workspace_type==="ca";
  const headers=ca?[...exportHeaders,"Ledger account","Tax code"]:[...exportHeaders];
  const rows:unknown[][]=[];
  for(let offset=0;offset<Number(job.row_count||0);offset+=pageSize){
   const {data,error}=await admin.from("export_snapshot_rows").select("ordinal,payload").eq("export_id",job.id).order("ordinal",{ascending:true}).range(offset,Math.min(offset+pageSize-1,Number(job.row_count)-1));
   if(error)throw new Error("export_snapshot_read_failed");
   for(const item of data||[])rows.push(rowFromPayload((item.payload||{}) as Record<string,unknown>,ca));
  }
  if(rows.length!==Number(job.row_count||0))throw new Error("export_snapshot_incomplete");

  let bytes:Buffer;let contentType:string;let extension:string;
  if(job.format==="csv"){
   bytes=Buffer.from("\ufeff"+[headers,...rows].map(row=>row.map(csvCell).join(",")).join("\r\n"),"utf8");
   contentType="text/csv; charset=utf-8";extension="csv";
  }else if(job.format==="json"){
   bytes=Buffer.from(JSON.stringify({workspaceId:job.workspace_id,transactions:rows.map(row=>Object.fromEntries(headers.map((key,index)=>[key,row[index]??null])))}),"utf8");
   contentType="application/json";extension="json";
  }else if(job.format==="xlsx"){
   bytes=Buffer.from(await transactionWorkbook(headers,rows));
   contentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";extension="xlsx";
  }else throw new Error("invalid_export_format");

  const storagePath=`${job.workspace_id}/${job.id}/bankverto-${ca?"ca-ledger":"transactions"}.${extension}`;
  const {error:uploadError}=await admin.storage.from("bankverto-exports").upload(storagePath,bytes,{contentType,upsert:true,cacheControl:"60"});
  if(uploadError)throw new Error("export_storage_failed");
  const {data:updated,error:updateError}=await admin.from("exports").update({
   status:"completed",storage_path:storagePath,completed_at:new Date().toISOString(),worker_id:null,lease_until:null,error_code:null,
  }).eq("id",job.id).eq("worker_id",workerId).select("id").maybeSingle();
  if(updateError||!updated)throw new Error("export_lease_lost");
  await admin.from("export_snapshot_rows").delete().eq("export_id",job.id);
 }catch(error){
  const {data:latest}=await admin.from("exports").select("attempts,status").eq("id",message.exportId).maybeSingle();
  if(latest?.status!=="completed"){
   const terminal=Number(latest?.attempts||0)>=5;
   await admin.from("exports").update({
    status:terminal?"failed":"queued",error_code:terminal?"export_retry_limit":"export_generation_failed",worker_id:null,lease_until:null,
   }).eq("id",message.exportId).eq("worker_id",workerId);
  }
  if(Number(latest?.attempts||0)>=5)return;
  throw error;
 }
},{
 visibilityTimeoutSeconds:600,
 retry:(error)=>({afterSeconds:error instanceof Error&&error.message==="export_busy"?15:30}),
});

export const dynamic="force-dynamic";
