import 'server-only';
import {createServiceAdmin} from '../supabase/service-admin';

type ExportFormat = 'csv'|'json'|'xlsx'|'tally_xml'|'tally_xlsx';
type ExportJob = {id:string;workspace_id:string;format:ExportFormat;row_count:number};
type Claim = {status:'completed'|'failed'|'missing'} |
  {status:'claimed';job:ExportJob;storagePath:string;uploadToken:string};
type Snapshot = {rows:Array<{ordinal:number;payload:unknown}>};
type Failure = {status:'queued'|'failed';terminal:boolean};
type Complete = {status:'completed'};
type ServiceDatabase = ReturnType<typeof createServiceAdmin>;

async function deleteSnapshot(db: ServiceDatabase, exportId: string) {
 const {error} = await db.from('export_snapshot_rows').delete().eq('export_id',exportId);
 if(error)throw Error('export_snapshot_cleanup_failed');
}

async function writeLeaseStatus(
 db:ServiceDatabase, exportId:string, workerId:string, values:Record<string,unknown>,
) {
 const {data,error} = await db.from('exports').update(values)
  .eq('id',exportId).eq('worker_id',workerId).eq('status','processing')
  .gt('lease_until',new Date().toISOString()).select('id').maybeSingle();
 if(error)throw Error('export_service_unavailable');
 if(!data)throw Error('export_busy');
}

export function exportWorkerOperation(exportId:string,workerId:string,operation:'claim'):Promise<Claim>;
export function exportWorkerOperation(exportId:string,workerId:string,operation:'read',offset:number):Promise<Snapshot>;
export function exportWorkerOperation(exportId:string,workerId:string,operation:'complete'):Promise<Complete>;
export function exportWorkerOperation(exportId:string,workerId:string,operation:'fail'|'reject'):Promise<Failure>;
export async function exportWorkerOperation(
 exportId:string,workerId:string,operation:'claim'|'read'|'complete'|'fail'|'reject',offset=0,
):Promise<Claim|Snapshot|Failure|Complete>{
 const db=createServiceAdmin(AbortSignal.timeout(30_000));
 if(operation==='claim'){
  const {data:status,error}=await db.rpc('claim_export_job',{p_export_id:exportId,p_worker_id:workerId});
  if(error)throw Error('export_service_unavailable');
  // A previous delivery can reach a terminal state before snapshot deletion succeeds.
  if(status==='completed'||status==='failed'){
   await deleteSnapshot(db,exportId);
   return {status};
  }
  if(status==='missing')return {status};
  if(status!=='claimed')throw Error('export_busy');
 }

 const {data:record,error}=await db.from('exports').select('id,workspace_id,format,row_count,attempts')
  .eq('id',exportId).eq('worker_id',workerId).eq('status','processing')
  .gt('lease_until',new Date().toISOString()).maybeSingle();
 if(error)throw Error('export_service_unavailable');
 if(!record)throw Error('export_busy');
 const {id,workspace_id,format,row_count}=record;
 if(!['csv','json','xlsx','tally_xml','tally_xlsx'].includes(format)||
    !Number.isInteger(row_count)||row_count<0||row_count>100_000)throw Error('export_job_missing');
 const job={id,workspace_id,format,row_count} satisfies ExportJob;
 const storage=db.storage.from('bankverto-exports');
 const storagePath=`${workspace_id}/${id}/bankverto-export.${format}`;

 async function fail(rejected=false):Promise<Failure>{
  const terminal=rejected||Number(record?.attempts??0)>=5;
  const status=terminal?'failed':'queued';
  await writeLeaseStatus(db,id,workerId,{status,
   error_code:rejected?'tally_review_required':terminal?'export_retry_limit':'export_generation_failed',worker_id:null,lease_until:null});
  if(terminal)await deleteSnapshot(db,id);
  return {status,terminal};
 }

 if(operation==='claim'){
  try{
   const removed=await storage.remove([storagePath]);
   if(removed.error)throw Error('export_storage_unavailable');
   const signed=await storage.createSignedUploadUrl(storagePath);
   if(signed.error||!signed.data?.token)throw Error('export_storage_unavailable');
   return {status:'claimed',job,storagePath,uploadToken:signed.data.token};
  }catch(error){
   await fail().catch(()=>{});
   throw error;
  }
 }
 if(operation==='fail'||operation==='reject')return fail(operation==='reject');
 if(operation==='read'){
  const pageSize=5000;
  if(!Number.isInteger(offset)||offset<0||offset%pageSize||offset>=row_count)throw Error('invalid_snapshot_offset');
  const rows:Snapshot['rows']=[];
  const end=Math.min(offset+pageSize,row_count);
  for(let start=offset;start<end;start+=1000){
   const last=Math.min(start+1000,end);
   const {data,error}=await db.from('export_snapshot_rows').select('ordinal,payload')
    .eq('export_id',id).order('ordinal').range(start,last-1);
   if(error)throw Error('export_service_unavailable');
   if(data.length!==last-start||data.some((row,index)=>Number(row.ordinal)!==start+index+1)){
    throw Error('export_snapshot_incomplete');
   }
   rows.push(...data);
  }
  return {rows};
 }

 const file=await storage.exists(storagePath);
 if(file.error||!file.data)throw Error('export_storage_unavailable');
 await writeLeaseStatus(db,id,workerId,{status:'completed',storage_path:storagePath,
  completed_at:new Date().toISOString(),worker_id:null,lease_until:null,error_code:null});
 await deleteSnapshot(db,id);
 return {status:'completed'};
}

export async function markTransactionsExported(
 db: ServiceDatabase,
 workspaceId: string,
 transactionIds: string[],
): Promise<void> {
 if (!transactionIds.length) return;
 const now = new Date().toISOString();
 for (let i = 0; i < transactionIds.length; i += 500) {
  const batch = transactionIds.slice(i, i + 500);
  await db
   .from('transactions')
   .update({ review_status: 'exported', exported_at: now })
   .eq('workspace_id', workspaceId)
   .in('id', batch);
 }
}
