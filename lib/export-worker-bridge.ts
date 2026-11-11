import 'server-only';
import {serviceBridgeConfiguration} from '@/lib/billing-readiness';

export async function exportWorkerOperation(exportId:string,workerId:string,operation:'claim'|'read'|'complete'|'fail',offset=0){
 const service=serviceBridgeConfiguration();
 if(!service)throw new Error('export_service_unavailable');
 const response=await fetch(service.base+'/v1/internal/exports',{method:'POST',headers:{...service.headers,'Content-Type':'application/json'},body:JSON.stringify({export_id:exportId,worker_id:workerId,operation,offset}),signal:AbortSignal.timeout(30000),redirect:'error',cache:'no-store'});
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result)throw new Error(response.status===409?'export_busy':'export_service_unavailable');
 return result;
}
