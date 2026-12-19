// Preparation is idempotent for the same (workspace, upload request, source hash). A response can time
// out after the server commits, so before any retry the client asks the server where the upload stands
// (by upload_request_id) and reports that state, then retries the exact body once. The retry converges
// on the committed record: one document, one quota reservation, one upload session.
import {uploadRequest} from './upload-request';
import type {UploadPreparationState} from './upload-idempotency';

export type {UploadPreparationState};

export type PreparationOptions={
 url?:string;
 timeoutMs?:number;
 /** Looks up the committed state by upload_request_id. Called after a timeout, before any retry. */
 probe?:(signal?:AbortSignal)=>Promise<UploadPreparationState|null>;
 /** Reports the state the probe found so the page can say which stage the upload is in. */
 onState?:(state:UploadPreparationState)=>void;
 /** Pause before re-checking a preparation that had not committed yet. */
 pendingWaitMs?:number;
};

export async function prepareStatementUpload(body: string, onRetry: () => void,signal?:AbortSignal,options:PreparationOptions={}): Promise<Response> {
 const {url='/api/upload',timeoutMs=60000,probe,onState,pendingWaitMs=1500}=options;
 for(let attempt=0;attempt<2;attempt++){
  try{
   signal?.throwIfAborted();
   const response=await uploadRequest(url,{method:'POST',headers:{'Content-Type':'application/json'},body},signal,timeoutMs);
   if(attempt===0&&[502,503,504].includes(response.status)){await checkBeforeRetry(probe,onState,signal,pendingWaitMs);onRetry();continue;}
   return response;
  }catch(error){
   if(attempt===0&&!signal?.aborted&&isConnectionFailure(error)){await checkBeforeRetry(probe,onState,signal,pendingWaitMs);onRetry();continue;}
   throw error;
  }
 }
 throw new Error('Upload preparation could not finish. Retry with the same file to resume.');
}

async function checkBeforeRetry(probe:PreparationOptions['probe'],onState:PreparationOptions['onState'],signal:AbortSignal|undefined,waitMs:number){
 if(!probe)return;
 try{
  let state=await probe(signal);
  if(state)onState?.(state);
  // The server may still be committing a request whose response was lost: give it one short moment.
  if(state==='preparation_pending'&&waitMs>0){
   await new Promise<void>(resolve=>setTimeout(resolve,waitMs));
   signal?.throwIfAborted();
   state=await probe(signal);
   if(state)onState?.(state);
  }
 }catch(error){
  if(signal?.aborted)throw error;
  /* A failed status check never blocks the retry: the retry itself is idempotent. */
 }
}

/** Server-side state for an upload, by its idempotency key. */
export async function fetchUploadState(key:{workspaceId:string;uploadRequestId:string;sourceHash:string},signal?:AbortSignal):Promise<UploadPreparationState|null>{
 const query=new URLSearchParams(key);
 const response=await uploadRequest('/api/upload/status?'+query,{cache:'no-store'},signal,10000);
 if(!response.ok)return null;
 const payload=await response.json().catch(()=>null) as {state?:unknown}|null;
 return typeof payload?.state==='string'?payload.state as UploadPreparationState:null;
}

export function uploadStateLabel(state:UploadPreparationState):string{
 switch(state){
  case 'preparation_pending':return 'Preparing upload record…';
  case 'transfer_in_progress':return 'Upload record found · resuming file transfer…';
  case 'finalization_pending':return 'File received · finishing up…';
  case 'dispatched':return 'Already received · processing…';
  default:return 'Reconnecting…';
 }
}

function isConnectionFailure(error: unknown): boolean {
 return error instanceof Error&&['TimeoutError','AbortError','TypeError'].includes(error.name);
}

export function uploadFailureMessage(error: unknown, sourceUploaded: boolean): string {
 if(error instanceof Error&&error.name==='AbortError')return sourceUploaded
  ? 'Transfer stopped. The saved statement remains available; stopping does not delete it.'
  : 'Transfer stopped. Any saved upload record remains available; retry with the same file to resume.';
 if(isConnectionFailure(error))return sourceUploaded
  ? 'The file is saved, but processing confirmation was interrupted. Open the saved statement to check its status before retrying.'
  : 'The upload connection was interrupted. Retry with the same original file to resume; an existing upload record will be reused.';
 return error instanceof Error?error.message:'Connection interrupted. Retry with the same file to resume.';
}
