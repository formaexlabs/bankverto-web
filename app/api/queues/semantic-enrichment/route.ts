import {handleCallback,send} from '@vercel/queue';
import {processUnifiedSemanticDelivery,semanticTopic} from '@/lib/processing/semantic-job';
export const dynamic='force-dynamic';
export const maxDuration=300;
export const POST:(request:Request)=>Promise<Response>=handleCallback(async(message:unknown,metadata)=>{
  if(!message||typeof message!=='object'||Array.isArray(message)||!('documentId' in message)||
     Object.keys(message).length!==1||typeof message.documentId!=='string'||
     !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(message.documentId))
    throw Error('invalid_semantic_message');
  const result=await processUnifiedSemanticDelivery(message.documentId);
  if(result==='continue'){
    await send(semanticTopic,{documentId:message.documentId},{idempotencyKey:'semantic:continue:'+metadata.messageId});
  }
  console.info('statement_enrichment_delivery',{outcome:result});
},{
  visibilityTimeoutSeconds:300,
  retry:(error,metadata)=>error instanceof Error&&error.message==='invalid_semantic_message'||metadata.deliveryCount>=3
    ?{acknowledge:true}:{afterSeconds:60}
});
