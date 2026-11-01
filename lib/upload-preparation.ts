// Preparation is idempotent for the same document ID and file checksum. A
// response can time out after the server commits, so retry the exact body once.
import {uploadRequest} from './upload-request';
export async function prepareStatementUpload(body: string, onRetry: () => void,signal?:AbortSignal): Promise<Response> {
 for(let attempt=0;attempt<2;attempt++){
  try{
   signal?.throwIfAborted();
   const response=await uploadRequest('/api/upload',{method:'POST',headers:{'Content-Type':'application/json'},body},signal,60000);
   if(attempt===0&&[502,503,504].includes(response.status)){onRetry();continue;}
   return response;
  }catch(error){
   if(attempt===0&&!signal?.aborted&&isConnectionFailure(error)){onRetry();continue;}
   throw error;
  }
 }
 throw new Error('Upload preparation could not finish. Retry with the same file to resume.');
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

