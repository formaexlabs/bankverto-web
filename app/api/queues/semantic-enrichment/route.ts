import {handleCallback} from '@vercel/queue';
import {processUnifiedSemanticDelivery} from '@/lib/processing/semantic-job';
export const dynamic='force-dynamic';
// The delivery budgets up to 260s of batches; a 60s cap killed it mid-run.
export const maxDuration=300;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const POST:(request:Request)=>Promise<Response>=handleCallback(async(message:unknown)=>{
  if(!message||typeof message!=='object'||Array.isArray(message)||!('documentId' in message)||!('dispatchId' in message)||
     Object.keys(message).length!==2||typeof message.documentId!=='string'||typeof message.dispatchId!=='string'||
     !uuid.test(message.documentId)||!uuid.test(message.dispatchId))throw Error('invalid_semantic_message');
  const result=await processUnifiedSemanticDelivery(message.documentId,message.dispatchId);
  console.info('statement_enrichment_delivery',{outcome:result});
},{
  visibilityTimeoutSeconds:300,
  retry:(error,metadata)=>error instanceof Error&&error.message==='invalid_semantic_message'||metadata.deliveryCount>=3
    ?{acknowledge:true}:{afterSeconds:60}
});
