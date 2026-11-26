import 'server-only';
import {send} from '@vercel/queue';
import {createServiceAdmin} from '../supabase/service-admin';
import {hasStatementVisionConsent} from './vision-consent';
import {UNIFIED_SEMANTIC_NOTICE_VERSION,unifiedSemanticScopeConfigured} from '../legal-policy';
import {createStatementWorkersAi} from './workers-ai.mjs';
import {createSemanticCache} from './semantic-cache';
import {CANONICAL_CATEGORIES} from '../transaction-intelligence.mjs';
import {runSemanticBatches} from './semantic-batches.mjs';

export const semanticTopic='bankverto-semantic-enrichment';
export function unifiedSemanticEnabled(){
  // The separate scope gate requires a new, approved notice version. The existing
  // extraction notice alone cannot authorize expanded narration disclosure.
  return unifiedSemanticScopeConfigured(process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT,process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION);
}
export async function hasUnifiedSemanticConsent(db:ReturnType<typeof createServiceAdmin>,documentId:string,uploaderId:string){
  if(!unifiedSemanticEnabled())return false;
  if(!uploaderId)return false;
  const consent=await db.rpc('statement_semantic_consent_valid',{p_document_id:documentId});
  if(consent.error)throw Error('semantic_notice_lookup_failed');
  return consent.data===true;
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
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Dispatch={status:'ready';documentId:string;dispatchId:string};
async function leaseDispatch(db:ReturnType<typeof createServiceAdmin>,documentId:string|null):Promise<Dispatch|'interrupted'|null>{
  const r=await db.rpc('lease_statement_semantic_dispatch',{p_document_id:documentId});
  if(r.error)throw Error('semantic_dispatch_claim_failed');
  if(r.data===null)return null;
  if(r.data?.status==='interrupted')return 'interrupted';
  const d=r.data as Dispatch;
  if(d?.status!=='ready'||!uuid.test(d.documentId)||!uuid.test(d.dispatchId)||documentId!==null&&documentId!==d.documentId)throw Error('semantic_dispatch_invalid');
  return d;
}
async function publishDispatch(d:Dispatch){
  await send(semanticTopic,{documentId:d.documentId,dispatchId:d.dispatchId},{idempotencyKey:'semantic:dispatch:'+d.dispatchId});
}
export async function enqueueUnifiedSemantics(documentId:string){
  if(!unifiedSemanticEnabled())return false;
  const db=createServiceAdmin(AbortSignal.timeout(10_000));
  if(!await hasSemanticConsent(db,documentId))return false;
  const d=await leaseDispatch(db,documentId);
  if(d&&d!=='interrupted')await publishDispatch(d);
  // Already dispatched, done or interrupted still belongs to this pipeline.
  return true;
}
export async function reconcileSemanticDispatches(){
  if(!unifiedSemanticEnabled())return {sent:0,interrupted:0,failed:0,disabled:true};
  const signal=AbortSignal.timeout(25_000);
  const db=createServiceAdmin(signal);
  await db.rpc('prune_statement_semantic_cache').then(()=>undefined,()=>undefined);
  let sent=0,interrupted=0,failed=0;
  for(let i=0;i<20&&!signal.aborted;i++){
    const d=await leaseDispatch(db,null);
    if(d===null)break;
    if(d==='interrupted'){interrupted++;continue;}
    try{await publishDispatch(d);sent++;}catch{failed++;}
  }
  return {sent,interrupted,failed,disabled:false};
}
export async function processUnifiedSemanticDelivery(documentId:string,dispatchId:string){
  if(!unifiedSemanticEnabled())return 'disabled' as const;
  const provider=createStatementWorkersAi();
  const control=createServiceAdmin(AbortSignal.timeout(10_000));
  const started=await control.rpc('start_statement_semantic_dispatch',{p_document_id:documentId,p_dispatch_id:dispatchId});
  if(started.error)throw Error('semantic_dispatch_start_failed');
  if(started.data!==true)return 'stale' as const;
  // Reserve a bounded primary/fallback/split inference window and time for dispatch finalization.
  // Reserve a complete
  // inference window before claiming a batch, and leave time for dispatch finalization.
  const deadline=Date.now()+260_000;
  const budget=AbortSignal.timeout(260_000);
  const db=createServiceAdmin(budget);
  // The catalogue actually available in Postgres is authoritative; preserve
  // stable protocol IDs for known categories and append any newly added names.
  let catalogue:ReadonlyArray<{id:number;name:string;kind:'expense'|'income'|'transfer'}>|undefined;
  async function systemCatalogue(){
    if(catalogue)return catalogue;
    const result=await db.from('categories').select('name,kind').is('workspace_id',null).order('name');
    if(result.error||!Array.isArray(result.data))throw Error('semantic_catalogue_unavailable');
    const entries=result.data.filter(c=>typeof c.name==='string'&&c.name!=='Other'&&['expense','income','transfer'].includes(c.kind));
    const byName=new Map(entries.map(c=>[c.name,c]));
    const known=CANONICAL_CATEGORIES.filter(c=>byName.has(c.name)).map(c=>({...c,kind:byName.get(c.name)!.kind as 'expense'|'income'|'transfer'}));
    const extra=[...byName.values()].filter(c=>!CANONICAL_CATEGORIES.some(k=>k.name===c.name)).map((c,i)=>({id:CANONICAL_CATEGORIES.length+i,name:c.name,kind:c.kind as 'expense'|'income'|'transfer'}));
    catalogue=[...known,...extra];
    if(!catalogue.length)throw Error('semantic_catalogue_unavailable');
    return catalogue;
  }
  const outcome=await runSemanticBatches({
    signal:budget,
    maxBatches:2,
    mayClaim:()=>deadline-Date.now()>125_000,
    consent:()=>hasSemanticConsent(db,documentId),
    claim:async()=>{
      await systemCatalogue();
      const r=await db.rpc('claim_statement_semantic_context_batch',{p_document_id:documentId,p_dispatch_id:dispatchId});
      if(r.error)throw Error('semantic_claim_failed');
      return r.data;
    },
    classify:async rows=>provider.classifyTransactions(rows,budget,{contextual:true,catalogue:await systemCatalogue(),authorize:()=>hasSemanticConsent(db,documentId),cache:createSemanticCache(db,documentId),diagnostic:event=>console.info('semantic_model_diagnostic',event)}),
    save:async(payload,proposals)=>{
      const r=await db.rpc('save_statement_semantic_batch',{p_document_id:documentId,p_dispatch_id:dispatchId,p_source_sha256:payload.source_sha256,p_batch_id:payload.batch_id,p_proposals:proposals});
      if(r.error)throw Error('semantic_save_failed');
      return r.data;
    },
    diagnostic:event=>console.info('statement_enrichment_diagnostic',event),
  }).catch(()=> 'interrupted' as const);
  // The batch budget may already have expired; use a fresh bounded control client.
  const finished=await createServiceAdmin(AbortSignal.timeout(10_000)).rpc('finish_statement_semantic_dispatch',{p_document_id:documentId,p_dispatch_id:dispatchId,p_outcome:outcome});
  if(finished.error)throw Error('semantic_dispatch_finish_failed');
  if(finished.data===true&&(outcome==='continue'||outcome==='complete'))await enqueueUnifiedSemantics(documentId);
  return outcome;
}
