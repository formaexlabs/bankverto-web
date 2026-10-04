import 'server-only';

export async function exportWorkerOperation(exportId:string,workerId:string,operation:'claim'|'read'|'complete'|'fail',offset=0){
 const url=process.env.PROCESSING_API_URL?.replace(/\/$/,''),secret=process.env.PROCESSING_SHARED_SECRET;
 if(!url||!secret)throw new Error('export_service_unavailable');
 const response=await fetch(url+'/v1/internal/exports',{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({export_id:exportId,worker_id:workerId,operation,offset}),signal:AbortSignal.timeout(30000),cache:'no-store'});
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result)throw new Error(response.status===409?'export_busy':'export_service_unavailable');
 return result;
}
