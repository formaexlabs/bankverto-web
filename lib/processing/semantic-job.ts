import 'server-only';
import {send} from '@vercel/queue';
import {createServiceAdmin} from '../supabase/service-admin';
import {hasStatementVisionConsent} from './vision-consent';
import {UNIFIED_SEMANTIC_NOTICE_VERSION,unifiedSemanticScopeConfigured} from '../legal-policy';
import {createStatementWorkersAi} from './workers-ai.mjs';
import {runSemanticBatches} from './semantic-batches.mjs';

export const semanticTopic='bankverto-semantic-enrichment';
export function unifiedSemanticEnabled(){
  // The separate scope gate requires a new, approved notice version. The existing
  // extraction notice alone cannot authorize expanded narration disclosure.
  return unifiedSemanticScopeConfigured(process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT,process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION);
}
export async function hasUnifiedSemanticConsent(db:ReturnType<typeof createServiceAdmin>,documentId:string,uploaderId:string){
  if(!unifiedSemanticEnabled())return false;
  const consent=await db.from('document_processing_consents').select('document_id').eq('document_id',documentId).eq('user_id',uploaderId).eq('notice_version',UNIFIED_SEMANTIC_NOTICE_VERSION).maybeSingle();
  if(consent.error)throw Error('semantic_notice_lookup_failed');
  return Boolean(consent.data);
}
async function hasSemanticConsent(db:ReturnType<typeof createServiceAdmin>,documentId:string){
  const version=process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION;
  if(version!==UNIFIED_SEMANTIC_NOTICE_VERSION)return false;
  const doc=await db.from('documents').select('uploaded_by,status').eq('id',documentId).maybeSingle();
  if(doc.error)throw Error('semantic_document_lookup_failed');
  if(!doc.data?.uploaded_by||doc.data.status!=='completed')return false;
  if(!await hasStatementVisionConsent(db,documentId,doc.data.uploaded_by))return false;
  return hasUnifiedSemanticConsent(db,documentId,doc.data.uploaded_by);
}
export async function enqueueUnifiedSemantics(documentId:string){
  if(!unifiedSemanticEnabled())return false;
  const db=createServiceAdmin(AbortSignal.timeout(10_000));
  if(!await hasSemanticConsent(db,documentId))return false;
  await send(semanticTopic,{documentId},{idempotencyKey:'semantic:initial:'+documentId});
  return true;
}
export async function processUnifiedSemanticDelivery(documentId:string){
  if(!unifiedSemanticEnabled())return 'disabled' as const;
  const budget=AbortSignal.timeout(45_000);
  const db=createServiceAdmin(budget);
  const provider=createStatementWorkersAi();
  return runSemanticBatches({
    signal:budget,
    consent:()=>hasSemanticConsent(db,documentId),
    claim:async()=>{
      const r=await db.rpc('claim_statement_semantic_batch',{p_document_id:documentId});
      if(r.error)throw Error('semantic_claim_failed');
      return r.data;
    },
    classify:rows=>provider.classifyTransactions(rows,budget),
    save:async(payload,proposals)=>{
      const r=await db.rpc('save_statement_semantic_batch',{p_document_id:documentId,p_source_sha256:payload.source_sha256,p_batch_id:payload.batch_id,p_proposals:proposals});
      if(r.error)throw Error('semantic_save_failed');
      return r.data;
    },
    diagnostic:event=>console.info('statement_enrichment_diagnostic',event),
  });
}
