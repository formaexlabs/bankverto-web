import 'server-only';
import {send} from '@vercel/queue';
import {createServiceAdmin} from '../supabase/service-admin';
import {hasStatementVisionConsent,hasStatementGridConsent} from './vision-consent';
import {unifiedSemanticScopeConfigured} from '../legal-policy';
import {createStatementWorkersAi} from './workers-ai.mjs';
import {CANONICAL_CATEGORIES} from '../transaction-intelligence.mjs';
import {runSemanticBatches} from './semantic-batches.mjs';
import {classifyStatementRowsTier1} from './tier1-classifier';
import {classifyStage8WithRegistry} from './semantic-tier-pipeline.mjs';
import {reconcileStatementClassifications} from './statement-reconciler.mjs';
import {
  ensureDefaultCategories,
  resolveCategoryId,
  type WorkspaceCategory,
} from './category-resolver';
import {isolateCounterpartyAndLabel} from '../universal-narration-parser';
import {PROCESSING_CONFIG} from './config';
import {minimizeNarrationForAi} from '../semantic-enrichment.mjs';
import {sanitizeTransactionPatch} from './transaction-schema-guard';

export const semanticTopic='bankverto-semantic-enrichment';
export function unifiedSemanticEnabled(){
  return unifiedSemanticScopeConfigured();
}
export async function hasUnifiedSemanticConsent(db:ReturnType<typeof createServiceAdmin>,documentId:string,uploaderId:string){
  if(!unifiedSemanticEnabled())return false;
  if(!uploaderId)return false;
  const consent=await db.rpc('statement_semantic_consent_valid',{p_document_id:documentId});
  if(consent.error)throw Error('semantic_notice_lookup_failed');
  return consent.data===true;
}
async function hasSemanticConsent(db:ReturnType<typeof createServiceAdmin>,documentId:string){
  const doc=await db.from('documents').select('uploaded_by,status').eq('id',documentId).maybeSingle();
  if(doc.error)throw Error('semantic_document_lookup_failed');
  if(!doc.data?.uploaded_by||doc.data.status!=='completed')return false;
  const hasBaseConsent=await hasStatementVisionConsent(db,documentId,doc.data.uploaded_by)
    ||await hasStatementGridConsent(db,documentId,doc.data.uploaded_by);
  if(!hasBaseConsent)return false;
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
  // Release claims left by a worker that timed out so those rows are retried, not stuck.
  await db.rpc('recover_stale_semantic_dispatches',{p_document_id:documentId}).then(()=>undefined,()=>undefined);
  const d=await leaseDispatch(db,documentId);
  if(d&&d!=='interrupted')await publishDispatch(d);
  // Already dispatched, done or interrupted still belongs to this pipeline.
  return true;
}
export const MAX_CRON_AUTO_RESUMES = 4;
export const RATE_LIMIT_BASE_COOLDOWN_MS = 10 * 60_000;
export const RATE_LIMIT_MAX_COOLDOWN_MS = 60 * 60_000;

export type SemanticDispatchRecoveryRow = {
  document_id: string;
  resume_count?: number | null;
  last_error_code?: string | null;
  last_http_status?: number | null;
  last_error_detail?: string | null;
  last_interrupted_at?: string | null;
  lease_until?: string | null;
  updated_at?: string | null;
};

export function isCronSemanticRecoveryEligible(row: SemanticDispatchRecoveryRow, nowMs = Date.now()): boolean {
  const resumeCount = Number(row.resume_count ?? 0);
  if (resumeCount >= MAX_CRON_AUTO_RESUMES) return false;
  if (row.lease_until) {
    const leaseMs = Date.parse(row.lease_until);
    if (Number.isFinite(leaseMs) && leaseMs > nowMs) return false;
  }
  const isRateLimited = row.last_http_status === 429 || row.last_error_code === 'provider_rate_limited';
  if (isRateLimited) {
    const interruptedRaw = row.last_interrupted_at ?? row.updated_at;
    const interruptedMs = interruptedRaw ? Date.parse(interruptedRaw) : Number.NaN;
    if (!Number.isFinite(interruptedMs)) return false;
    const isDailyQuota = typeof row.last_error_detail === 'string' && row.last_error_detail.includes('reason:quota_daily');
    const cooldownMs = isDailyQuota
      ? RATE_LIMIT_MAX_COOLDOWN_MS
      : Math.min(RATE_LIMIT_MAX_COOLDOWN_MS, RATE_LIMIT_BASE_COOLDOWN_MS * (2 ** Math.min(Math.max(resumeCount, 0), 3)));
    if (nowMs - interruptedMs < cooldownMs) return false;
  }
  return true;
}

export async function reconcileSemanticDispatches(){
  if(!unifiedSemanticEnabled())return {sent:0,interrupted:0,failed:0,disabled:true};
  const signal=AbortSignal.timeout(25_000);
  const db=createServiceAdmin(signal);
  await db.rpc('prune_statement_semantic_cache').then(()=>undefined,()=>undefined);
  // Recover at most 1 eligible interrupted document per cron sweep so we never
  // blast multiple rate-limited statements at Cloudflare concurrently, and never
  // bypass the resume_count cap or 429 cooldown window.
  const nowMs=Date.now();
  const interruptedRes=await db
    .from('statement_semantic_dispatch')
    .select('document_id,resume_count,last_error_code,last_http_status,last_error_detail,last_interrupted_at,lease_until,updated_at')
    .eq('state','interrupted')
    .order('updated_at',{ascending:true})
    .limit(20);
  if(!interruptedRes.error&&Array.isArray(interruptedRes.data)){
    const candidate=(interruptedRes.data as SemanticDispatchRecoveryRow[]).find(row=>isCronSemanticRecoveryEligible(row,nowMs));
    if(candidate){
      const recovered=await db
        .rpc('recover_stale_semantic_dispatches',{p_document_id:candidate.document_id})
        .then(r=>(r.error?0:Number(r.data??0)),()=>0);
      if(recovered>0){
        const expectedCount=Number(candidate.resume_count??0);
        await db
          .from('statement_semantic_dispatch')
          .update({resume_count:expectedCount+1})
          .eq('document_id',candidate.document_id)
          .eq('state','pending')
          .eq('resume_count',expectedCount)
          .then(()=>undefined,()=>undefined);
      }
    }
  }
  let sent=0,interrupted=0,failed=0;
  for(let i=0;i<5&&sent<1&&!signal.aborted;i++){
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
  await control.rpc('recover_stale_semantic_dispatches',{p_document_id:documentId}).then(()=>undefined,()=>undefined);
  // Reserve a bounded primary/fallback/split inference window and time for dispatch finalization.
  // Reserve a complete
  // inference window before claiming a batch, and leave time for dispatch finalization.
  const deadline=Date.now()+260_000;
  const budget=AbortSignal.timeout(260_000);
  const db=createServiceAdmin(budget);
  const initialDoc = await db.from('documents').select('id,workspace_id,status').eq('id', documentId).maybeSingle();
  if (!initialDoc.data || initialDoc.data.status !== 'completed') {
    await createServiceAdmin(AbortSignal.timeout(10_000))
      .rpc('finish_statement_semantic_dispatch',{p_document_id:documentId,p_dispatch_id:dispatchId,p_outcome:'stale'})
      .then(()=>undefined,()=>undefined);
    return 'stale' as const;
  }
  // The catalogue actually available in Postgres is authoritative; preserve
  // stable protocol IDs for known categories and append any newly added names.
  let docWorkspaceId: string | null = initialDoc.data.workspace_id ?? null;
  let catalogue:ReadonlyArray<{id:number;name:string;kind:'expense'|'income'|'transfer'}>|undefined;
  async function systemCatalogue(){
    if(catalogue)return catalogue;
    if (!docWorkspaceId) {
      const docRow = await db.from('documents').select('workspace_id').eq('id', documentId).maybeSingle();
      docWorkspaceId = docRow.data?.workspace_id ?? null;
    }
    const ensured = await ensureDefaultCategories(db, docWorkspaceId);
    const entries = ensured.filter(c=>typeof c.name==='string'&&['expense','income','transfer'].includes(c.kind ?? ''));
    const byName=new Map<string, WorkspaceCategory>();
    for (const c of entries) {
      const prev = byName.get(c.name);
      if (!prev || c.workspace_id) byName.set(c.name, c);
    }
    const known=CANONICAL_CATEGORIES.filter(c=>byName.has(c.name)).map(c=>({...c,kind:(byName.get(c.name)!.kind || c.kind) as 'expense'|'income'|'transfer'}));
    const extra=[...byName.values()].filter(c=>!CANONICAL_CATEGORIES.some(k=>k.name===c.name)).map((c,i)=>({id:CANONICAL_CATEGORIES.length+i,name:c.name,kind:(c.kind || 'transfer') as 'expense'|'income'|'transfer'}));
    catalogue=[...known,...extra];
    if(!catalogue.length)throw Error('semantic_catalogue_unavailable');
    return catalogue;
  }
  type SemanticFailure = {
    errorCode?: string | null;
    errorStage?: string | null;
    httpStatus?: number | null;
    model?: string | null;
    errorDetail?: string | null;
  };
  const recordSemanticNeurons=async(neurons:number)=>{
    await createServiceAdmin(AbortSignal.timeout(4000))
      .rpc('record_cloudflare_ai_neurons',{p_slot:'semantic',p_neurons:neurons})
      .then(()=>undefined,()=>undefined);
  };
  const failureState: { current: SemanticFailure | null } = { current: null };
  const outcome=await runSemanticBatches({
    signal:budget,
    maxBatches:12,
    maxConcurrency:4,
    mayClaim:()=>deadline-Date.now()>75_000,
    consent:()=>hasSemanticConsent(db,documentId),
    claim:async()=>{
      await systemCatalogue();
      const r=await db.rpc('claim_statement_semantic_context_batch',{p_document_id:documentId,p_dispatch_id:dispatchId});
      if(r.error)throw Error('semantic_claim_failed');
      return r.data;
    },
    classify:async rows=>{
      const cat=await systemCatalogue();
      const firstRow=rows[0] as {workspaceType?:string}|undefined;
      const wsType=firstRow?.workspaceType==='ca'?'ca':'personal';
      const tier1Categories=cat.map(c=>({id:String(c.id),name:c.name,kind:c.kind}));
      return classifyStage8WithRegistry({
        rows,
        catalogue:cat,
        workspaceType:wsType,
        country:'IN',
        registryDb:createServiceAdmin(AbortSignal.timeout(5_000)),
        registryTimeoutMs:5_000,
        tier1Classify:(inputRows,wt)=>classifyStatementRowsTier1({
          rows:inputRows.map(r=>({
            description:r.rawNarration,
            direction:r.direction,
            amount:r.amount??null,
            payment_rail:r.paymentRail??null,
          })),
          workspaceType:wt,
          categories:tier1Categories,
        }),
        llmClassify:async remainingRows=>provider.classifyTransactions(remainingRows,budget,{contextual:true,catalogue:cat,authorize:()=>hasSemanticConsent(db,documentId),diagnostic:event=>console.info('semantic_model_diagnostic',event),onUsage:recordSemanticNeurons}),
        diagnostic:event=>console.info('semantic_tier_pipeline',event),
      });
    },
    save:async(payload,proposals)=>{
      const r=await db.rpc('save_statement_semantic_batch',{p_document_id:documentId,p_dispatch_id:dispatchId,p_source_sha256:payload.source_sha256,p_batch_id:payload.batch_id,p_proposals:proposals});
      if(r.error){
        const err=Object.assign(Error('semantic_save_failed'),{
          code:typeof r.error.code==='string'&&/^[a-z0-9_:-]{1,64}$/i.test(r.error.code)?r.error.code:'semantic_save_failed',
          subStage:'save',
        });
        throw err;
      }
      // One AI answer per counterparty: copy it to every other row of that counterparty.
      const spread=await db.rpc('propagate_semantic_group_categories',{p_document_id:documentId,p_dispatch_id:dispatchId});
      if(spread.error)console.warn('semantic_propagation_failed');
      return r.data;
    },
    diagnostic:event=>{
      if(event&&typeof event==='object'&&(event as {outcome?:unknown}).outcome==='claimed_batch_interrupted'){
        const e=event as {errorCode?:unknown;subStage?:unknown;httpStatus?:unknown;model?:unknown;errorDetail?:unknown};
        failureState.current={
          errorCode:typeof e.errorCode==='string'?e.errorCode:null,
          errorStage:typeof e.subStage==='string'?e.subStage:null,
          httpStatus:typeof e.httpStatus==='number'&&Number.isInteger(e.httpStatus)?e.httpStatus:null,
          model:typeof e.model==='string'?e.model:null,
          errorDetail:typeof e.errorDetail==='string'?e.errorDetail:null,
        };
      }
      console.info('statement_enrichment_diagnostic',event);
    },
  }).catch((err)=> {
    if(!failureState.current){
      const code=err instanceof Error&&/^[a-z0-9_:-]{1,64}$/i.test(err.message)?err.message:'semantic_delivery_error';
      failureState.current={errorCode:code,errorStage:'dispatch',httpStatus:null,model:null,errorDetail:null};
    }
    return 'interrupted' as const;
  });
  // The batch budget may already have expired; use a fresh bounded control client.
  const controlFinish=createServiceAdmin(AbortSignal.timeout(10_000));
  const lastFailure=failureState.current;
  let finished=await controlFinish.rpc('finish_statement_semantic_dispatch_with_telemetry',{
    p_document_id:documentId,
    p_dispatch_id:dispatchId,
    p_outcome:outcome,
    p_error_code:outcome==='interrupted'?lastFailure?.errorCode??null:null,
    p_error_stage:outcome==='interrupted'?lastFailure?.errorStage??null:null,
    p_http_status:outcome==='interrupted'?lastFailure?.httpStatus??null:null,
    p_model:outcome==='interrupted'?lastFailure?.model??null:null,
    p_error_detail:outcome==='interrupted'?lastFailure?.errorDetail??null:null,
  });
  if(finished.error&&(finished.error.code==='PGRST202'||String(finished.error.message||'').includes('finish_statement_semantic_dispatch_with_telemetry'))){
    finished=await controlFinish.rpc('finish_statement_semantic_dispatch',{p_document_id:documentId,p_dispatch_id:dispatchId,p_outcome:outcome});
  }
  if(finished.error)throw Error('semantic_dispatch_finish_failed');
  if (outcome === 'complete') {
    await assignRemainingFallbackCategories(db, documentId).catch(() => undefined);
    // Statement-level reconciliation pass: persists aligned category_id / merchant_name / transaction_label
    // on non-user-curated rows while keeping reconciliation & ca_review_reason strictly internal.
    const [categoriesForRec, recRes] = await Promise.all([
      ensureDefaultCategories(db, docWorkspaceId),
      db
        .from('transactions')
        .select('id,merchant_raw,description,direction,amount,bank_reference,merchant_name,merchant_name_source,transaction_label,payment_rail,category_id,category_source,category_confidence,reviewed_at')
        .eq('document_id', documentId)
        .eq('workspace_id', docWorkspaceId ?? '')
        .limit(2000),
    ]);
    if (!recRes.error && Array.isArray(recRes.data) && recRes.data.length > 0) {
      const catById = new Map(categoriesForRec.map((c) => [c.id, c.name]));
      const validCatIds = new Set(categoriesForRec.map((c) => c.id));
      const inputRows = recRes.data.map((r) => ({
        id: r.id,
        direction: (r.direction === 'credit' ? 'credit' : 'debit') as 'credit' | 'debit',
        amount: r.amount,
        rawNarration: r.merchant_raw ?? r.description ?? '',
        bank_reference: r.bank_reference,
        counterparty: r.merchant_name,
        title: r.transaction_label,
        category: r.category_id ? catById.get(r.category_id) ?? null : null,
        paymentRail: r.payment_rail,
        confidence: r.category_confidence,
      }));
      const {rows: reconciled, telemetry} = reconcileStatementClassifications(inputRows);
      let persistedUpdates = 0;
      for (let i = 0; i < reconciled.length; i++) {
        const orig = recRes.data[i];
        if (orig.reviewed_at) continue;
        if (['manual', 'user', 'workspace_rule', 'merchant_memory'].includes(String(orig.category_source ?? ''))) continue;
        const rec = reconciled[i];
        const patch: Record<string, unknown> = {};
        if (rec.title && rec.title !== orig.transaction_label) {
          patch.transaction_label = rec.title;
        }
        if (rec.paymentRail && rec.paymentRail !== orig.payment_rail) {
          patch.payment_rail = rec.paymentRail;
        }
        if (
          rec.counterparty &&
          rec.counterparty !== orig.merchant_name &&
          !['manual', 'merchant_memory', 'workspace_rule'].includes(String(orig.merchant_name_source ?? ''))
        ) {
          patch.merchant_name = rec.counterparty;
        }
        const origCatName = orig.category_id ? catById.get(orig.category_id) ?? null : null;
        if (rec.category && rec.category !== origCatName) {
          const resolvedCat = resolveCategoryId(rec.category, inputRows[i].direction, categoriesForRec);
          if (resolvedCat) patch.category_id = resolvedCat.id;
        }
        if (Object.keys(patch).length > 0) {
          const safePatch = sanitizeTransactionPatch(patch, {validCategoryIds: validCatIds});
          const {error} = await db.from('transactions').update(safePatch).eq('id', orig.id).is('reviewed_at', null);
          if (!error) persistedUpdates++;
        }
      }
      console.info('statement_reconciler_telemetry', {...telemetry, persisted_updates: persistedUpdates});
    }
  }
  if(finished.data===true&&(outcome==='continue'||outcome==='complete'))await enqueueUnifiedSemantics(documentId);
  return outcome;
}

export async function assignRemainingFallbackCategories(
  db: ReturnType<typeof createServiceAdmin>,
  documentId: string,
): Promise<number> {
  const docRes = await db
    .from('documents')
    .select('id,workspace_id,status')
    .eq('id', documentId)
    .maybeSingle();
  const doc = docRes.data;
  if (!doc || doc.status !== 'completed') return 0;

  const [wsRes, categories, txRes] = await Promise.all([
    db.from('workspaces').select('workspace_type').eq('id', doc.workspace_id).maybeSingle(),
    ensureDefaultCategories(db, doc.workspace_id),
    db
      .from('transactions')
      .select('id,merchant_raw,description,direction,merchant_name,merchant_name_source,transaction_label,payment_rail')
      .eq('document_id', documentId)
      .eq('workspace_id', doc.workspace_id)
      .is('category_id', null)
      .or('reviewed_at.is.null,and(category_source.is.null,review_status.eq.unreviewed)')
      .or('category_source.is.null,category_source.not.in.(manual,user,workspace_rule,merchant_memory)')
      .limit(2000),
  ]);

  const rows = txRes.data ?? [];
  if (!rows.length || !categories.length) return 0;
  const workspaceType = wsRes.data?.workspace_type === 'ca' ? 'ca' : 'personal';

  const validCategoryIds = new Set(categories.map((c) => c.id));
  let updated = 0;
  for (const row of rows) {
    const dir = row.direction === 'credit' ? 'credit' : 'debit';
    const raw = String(row.merchant_raw ?? row.description ?? '').trim();
    const isolated = isolateCounterpartyAndLabel(raw, dir);
    const isP2p = isolated.looksLikePerson || ['upi', 'imps', 'neft', 'rtgs'].includes(isolated.rail);

    let targetName: string;
    let rationale: string;
    let needsReview = false;
    if (isP2p) {
      if (workspaceType === 'ca') {
        targetName = 'Suspense / Party Ledger';
        rationale = 'Individual counterparty transfer queued for CA party confirmation';
        needsReview = true;
      } else {
        targetName = 'Personal Transfer';
        rationale = 'Person-to-person transfer';
      }
    } else if (workspaceType === 'ca') {
      targetName = dir === 'credit' ? 'Business & Client Receipts' : 'Business Purchases';
      rationale = 'Default CA trade classification pending review';
      needsReview = true;
    } else {
      targetName = dir === 'credit' ? 'Income' : 'Other';
      rationale = 'General fallback category';
    }

    const cat =
      resolveCategoryId(targetName, dir, categories) ??
      resolveCategoryId('Transfers', dir, categories) ??
      resolveCategoryId(dir === 'credit' ? 'Income' : 'Other', dir, categories);
    if (!cat) continue;

    const patch: Record<string, unknown> = {
      category_id: cat.id,
      category_source: 'deterministic',
      category_confidence: isP2p ? 0.68 : 0.55,
      category_review_required: needsReview,
      category_rationale: rationale,
    };
    if (!row.transaction_label && isolated.transactionLabel) {
      patch.transaction_label = isolated.transactionLabel;
    }
    if (
      !row.merchant_name &&
      isolated.counterparty &&
      !['manual', 'merchant_memory', 'workspace_rule'].includes(String(row.merchant_name_source ?? ''))
    ) {
      patch.merchant_name = isolated.counterparty;
      patch.merchant_name_source = 'deterministic';
    }
    if (!row.payment_rail && isolated.rail) {
      patch.payment_rail = isolated.rail;
    }

    const safePatch = sanitizeTransactionPatch(patch, {validCategoryIds});
    const {error} = await db
      .from('transactions')
      .update(safePatch)
      .eq('id', row.id)
      .is('category_id', null)
      .or('reviewed_at.is.null,and(category_source.is.null,review_status.eq.unreviewed)');
    if (!error) updated++;
  }
  return updated;
}

export async function runInlineTier2BatchedEnrichment(
  db: ReturnType<typeof createServiceAdmin>,
  documentId: string,
  deadline: AbortSignal,
  provider = createStatementWorkersAi(),
): Promise<{classified: number; fallbackAssigned: number}> {
  const docRes = await db
    .from('documents')
    .select('id,workspace_id,uploaded_by,status')
    .eq('id', documentId)
    .maybeSingle();
  const doc = docRes.data;
  if (!doc || doc.status !== 'completed') return {classified: 0, fallbackAssigned: 0};

  const [wsRes, categories, uncatRes] = await Promise.all([
    db.from('workspaces').select('workspace_type').eq('id', doc.workspace_id).maybeSingle(),
    ensureDefaultCategories(db, doc.workspace_id),
    db
      .from('transactions')
      .select('id,statement_sequence,merchant_raw,description,direction,amount,currency,transaction_date,merchant_name,merchant_name_source,transaction_label,payment_rail')
      .eq('document_id', documentId)
      .eq('workspace_id', doc.workspace_id)
      .is('category_id', null)
      .is('reviewed_at', null)
      .or('category_source.is.null,category_source.not.in.(manual,user,workspace_rule,merchant_memory)')
      .order('statement_sequence', {ascending: true})
      .limit(1000),
  ]);

  const uncatRows = uncatRes.data ?? [];
  if (!uncatRows.length) return {classified: 0, fallbackAssigned: 0};

  const workspaceType = wsRes.data?.workspace_type === 'ca' ? 'ca' : 'personal';
  const canUseAi =
    !deadline.aborted &&
    Boolean(doc.uploaded_by) &&
    ((await hasStatementVisionConsent(db, documentId, doc.uploaded_by).catch(() => false)) ||
      (await hasStatementGridConsent(db, documentId, doc.uploaded_by).catch(() => false)));

  const validCategoryIds = new Set(categories.map((c) => c.id));
  let classified = 0;

  if (canUseAi && categories.length > 0) {
    // Build canonical + workspace catalogue tuples compatible with workers-ai.mjs
    const byName = new Map<string, WorkspaceCategory>();
    for (const c of categories) {
      const prev = byName.get(c.name);
      if (!prev || c.workspace_id) byName.set(c.name, c);
    }
    const known = CANONICAL_CATEGORIES.filter((c) => byName.has(c.name)).map((c) => ({
      ...c,
      kind: (byName.get(c.name)!.kind || c.kind) as 'expense' | 'income' | 'transfer',
    }));
    const extra = [...byName.values()]
      .filter((c) => !CANONICAL_CATEGORIES.some((k) => k.name === c.name) && c.name !== 'Other')
      .map((c, i) => ({
        id: CANONICAL_CATEGORIES.length + i,
        name: c.name,
        kind: (c.kind || 'transfer') as 'expense' | 'income' | 'transfer',
      }));
    const catalogue = [...known, ...extra];

    // Group uncategorized rows by normalized counterparty + direction (25-50 unique counterparties per batch)
    const buckets = new Map<string, typeof uncatRows>();
    const amountFreq = new Map<string, number>();
    for (const row of uncatRows) {
      const dir = row.direction === 'credit' ? 'credit' : 'debit';
      const raw = String(row.merchant_raw ?? row.description ?? '').trim();
      const iso = isolateCounterpartyAndLabel(raw, dir);
      const rk = `${dir}|${iso.normalizedKey || raw.toLowerCase().slice(0, 32)}|${Number(row.amount ?? 0).toFixed(2)}`;
      amountFreq.set(rk, (amountFreq.get(rk) ?? 0) + 1);
      const bucketKey = `${dir}|${iso.normalizedKey || raw.toLowerCase().slice(0, 48)}`;
      if (!buckets.has(bucketKey)) buckets.set(bucketKey, []);
      buckets.get(bucketKey)!.push(row);
    }

    const representatives = [...buckets.values()].map((group) => {
      const rep = group[0];
      const dir = rep.direction === 'credit' ? 'credit' : 'debit';
      const raw = String(rep.merchant_raw ?? rep.description ?? '').trim();
      const iso = isolateCounterpartyAndLabel(raw, dir);
      const rk = `${dir}|${iso.normalizedKey || raw.toLowerCase().slice(0, 32)}|${Number(rep.amount ?? 0).toFixed(2)}`;
      const count = amountFreq.get(rk) ?? 1;
      const minimized = minimizeNarrationForAi(raw) ?? raw.slice(0, 120);
      return {
        group,
        aiInput: {
          direction: dir as 'debit' | 'credit',
          rawNarration: minimized,
          isolatedCounterparty: iso.counterparty ?? rep.merchant_name ?? null,
          paymentRail: iso.rail ?? rep.payment_rail ?? null,
          amount: rep.amount ?? null,
          currency: rep.currency ?? null,
          recurrenceSignal: count >= 2 ? `recurring (${count}x)` : null,
          workspaceType,
          enriched: true,
        },
      };
    });

    const batchSize = Math.min(Math.max(PROCESSING_CONFIG.semanticPatternsPerBatch, 25), 50);
    for (let i = 0; i < representatives.length && !deadline.aborted; i += batchSize) {
      const slice = representatives.slice(i, i + batchSize);
      try {
        const proposals = await provider.classifyTransactions(
          slice.map((s) => s.aiInput),
          deadline,
          {
            contextual: true,
            workspaceType,
            catalogue,
            authorize: async () => !deadline.aborted,
          },
        );
        for (const p of proposals) {
          const item = slice[p.index];
          if (!item) continue;
          for (const row of item.group) {
            const dir = row.direction === 'credit' ? 'credit' : 'debit';
            const resolved =
              resolveCategoryId(p.categorySlug || p.category, dir, categories) ??
              (p.ca?.tallyPrimaryGroup ? resolveCategoryId(p.ca.tallyPrimaryGroup, dir, categories) : null);
            if (!resolved) continue;

            const isCa = workspaceType === 'ca';
            const iso = isolateCounterpartyAndLabel(String(row.merchant_raw ?? row.description ?? ''), dir);
            const cleanMerchant =
              p.counterparty && !['manual', 'merchant_memory', 'workspace_rule'].includes(String(row.merchant_name_source ?? ''))
                ? p.counterparty
                : row.merchant_name ?? iso.counterparty ?? null;

            const patch: Record<string, unknown> = {
              category_id: resolved.id,
              category_source: 'ai',
              category_confidence: p.confidence,
              category_review_required: isCa
                ? Boolean(p.needsReview || p.isP2p || (p.confidence ?? 0) < 0.85)
                : Boolean(p.needsReview && (p.confidence ?? 0) < 0.7),
              category_rationale: p.purposeContext || p.reviewReason || 'Batched AI contextual classification',
              ai_provider: 'cloudflare_workers_ai',
              ai_model: p.model ?? null,
            };
            if (cleanMerchant && !row.merchant_name) {
              patch.merchant_name = cleanMerchant;
              patch.merchant_name_source = 'ai';
            }
            if (!row.transaction_label && (p.title || iso.transactionLabel)) {
              patch.transaction_label = p.title || iso.transactionLabel;
            }
            if (!row.payment_rail && (p.paymentRail || iso.rail)) {
              patch.payment_rail = p.paymentRail || iso.rail;
            }
            const safePatch = sanitizeTransactionPatch(patch, {validCategoryIds});
            const {error} = await db
              .from('transactions')
              .update(safePatch)
              .eq('id', row.id)
              .is('category_id', null)
              .is('reviewed_at', null);
            if (!error) classified++;
          }
        }
      } catch {
        // Fall through cleanly to deterministic P2P/fallback + queued recovery
        break;
      }
    }
  }

  const fallbackAssigned = await assignRemainingFallbackCategories(db, documentId).catch(() => 0);
  return {classified, fallbackAssigned};
}
