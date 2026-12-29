import 'server-only';
import {createHash, randomUUID} from 'node:crypto';
import {createServiceAdmin} from '../supabase/service-admin';
import {readStatementImage, readStatementPdf, renderPageDetailViews, renderPdfPagesByNumber} from './source-rendering';
import {isNativeStatementMime,isVisualStatementMime,isGenericTableMime,isStructuredFinancialMime} from '../statement-processing-formats';
import {hasStatementVisionConsent,hasStatementGridConsent} from './vision-consent';
import {createStatementWorkersAi, createStatementVision} from './workers-ai.mjs';
import {sealPageCheckpoint,openPageCheckpoint,isSafeContinuation,attachStatementHeader,restoreStatementHeader as restoreHeaderText} from './page-checkpoint.mjs';
import {pendingPageNumbers,carryoverSourcePage} from './page-slice.mjs';
import {assertPagePlan,assertPageCoverage,collectModelStatementLabels} from './page-checkpoint-coverage.mjs';
import type * as NativeReader from './native-import';
import {merchantEvidenceForAi} from '../transaction-intelligence.mjs';
import {PROCESSING_CONFIG} from './config';
import {extractPdfPagesWithUnpdf,isTier1NativePdfEnabled} from './pdf-tier1-extract';
import {ensureDefaultCategories,type WorkspaceCategory} from './category-resolver';
import {classifyStatementRowsTier1,type Tier1MemoryRow,type Tier1RuleRow} from './tier1-classifier';
import {reconcileAndAuditStatementRows} from './ledger-reconciliation';
import {reconcileStatementDeduplication} from './statement-reconciler';
import {extractDistinctBankReference} from '../universal-narration-parser';
import {runInlineTier2BatchedEnrichment} from './semantic-job';
import {refundDocumentPaygPages} from './payg-refund';
import {
  normalizeCurrencyCode,
  sanitizeSignedDecimalString,
  sanitizeTransactionInsertRow,
} from './transaction-schema-guard';

const maxUploadBytes = 50 * 1024 * 1024; // matches the upload routes
const maxPages = PROCESSING_CONFIG.maxPdfPages;

// 'continued' = the worker saved verified pages and deliberately handed the rest of the job to a
// fresh invocation (execution budget). 'deferred' = nothing was advanced (lease held elsewhere, not due yet).
export type CloudflareDispatchStatus = 'completed' | 'terminal' | 'deferred' | 'continued';

function hasValidDownloadedMagicBytes(mimeType: string, bytes: Uint8Array): boolean {
  const mime = String(mimeType || '').trim().toLowerCase();
  if (mime === 'application/pdf') {
    const limit = Math.min(bytes.length, 16);
    for (let i = 0; i <= limit - 5; i += 1) {
      if (bytes[i] === 0x25 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46 && bytes[i + 4] === 0x2d) {
        return true;
      }
    }
    return false;
  }
  if (mime === 'image/png') {
    return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  }
  if (mime === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === 'image/webp') {
    return bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  }
  return true;
}

function formatColumnLayoutHintText(columnLayout: unknown): string {
  if (!Array.isArray(columnLayout) || columnLayout.length < 3) return '';
  const cleaned = columnLayout
    .slice(0, 16)
    .map((h) => (typeof h === 'string' ? h.trim().replace(/\s+/g, ' ').slice(0, 60) : ''))
    .filter(Boolean);
  if (cleaned.length < 3) return '';
  return `Page 1 Column Header Layout (left-to-right column order ONLY; no transaction rows): ${JSON.stringify(cleaned)}`;
}

class InputRequired extends Error {
  constructor(readonly code: 'password_required' | 'invalid_password') {super(code);}
}

// Send vocabulary terms only. Raw narration, counterparties, references and amounts stay in Bankverto.
const descriptorWords = new Set([
  'atm', 'bank', 'bill', 'card', 'cash', 'charge', 'charged', 'charges', 'cheque', 'credit', 'debit', 'deposit',
  'dividend', 'fee', 'interest', 'investment', 'loan', 'maturity', 'neft', 'direct', 'paid', 'payroll',
  'principal', 'proceeds', 'purchase', 'received', 'recovery', 'redemption', 'refund', 'repayment', 'reversal', 'salary', 'sent', 'tax',
  'transfer', 'upi', 'withdrawal', 'zelle', 'ach', 'nach', 'ecs', 'emi', 'sip', 'mutual', 'fund', 'gst', 'tds', 'statutory', 'subscription', 'clearing', 'reimbursement', 'brokerage', 'insurance', 'premium', 'settlement',
]);
const narrationLabels: Record<string, readonly [flow: NarrationRow['direction'], label: string, ...required: string[]]> = {
  interest_credit: ['credit', 'Bank interest credited','interest','credit'], interest_debit: ['debit', 'Bank interest charged','interest','charged'],
  principal_redemption: ['credit', 'Principal redemption received','principal','redemption'],
  deposit_maturity: ['credit', 'Deposit proceeds received','deposit','maturity'],
  investment_redemption: ['credit', 'Investment redemption proceeds received','investment','redemption'],
  dividend_reinvestment: ['debit', 'Dividend reinvestment','dividend','investment'],
  investment_purchase: ['debit', 'Investment purchase','investment','purchase'], dividend: ['credit', 'Dividend received','dividend'],
  loan_proceeds: ['credit', 'Loan proceeds received','loan','proceeds'], loan_payment: ['debit', 'Loan repayment','loan','repayment'],
  tax_payment: ['debit', 'Tax payment','tax','paid'], tax_recovery: ['debit', 'Tax recovery','tax','recovery'],
  tax_refund: ['credit', 'Tax refund received','tax','refund'],
  bank_fee: ['debit', 'Bank fee charged','bank','fee'], bank_fee_refund: ['credit', 'Bank fee refunded','fee','refund'],
  refund: ['credit', 'Refund received','refund'],
  reversal_credit: ['credit', 'Payment reversal credited','reversal'], reversal_debit: ['debit', 'Payment reversal debited','reversal'],
  payroll_credit: ['credit', 'Payroll received','payroll'], payroll_debit: ['debit', 'Payroll paid','payroll'],
  bill_payment: ['debit', 'Bill payment','bill','paid'], direct_debit: ['debit', 'Direct debit payment','direct','debit'],
  card_purchase: ['debit', 'Card purchase','card','purchase'],
  cash_withdrawal: ['debit', 'Cash withdrawal','withdrawal'], cash_deposit: ['credit', 'Cash deposit','cash','deposit'],
  cheque_deposit: ['credit', 'Cheque deposit','cheque','deposit'],
  transfer_in: ['credit', 'Bank transfer received','transfer'], transfer_out: ['debit', 'Bank transfer sent','transfer'],
  upi_in: ['credit', 'UPI payment received','upi'], upi_out: ['debit', 'UPI payment sent','upi'],
  zelle_in: ['credit', 'Zelle payment received','zelle'], zelle_out: ['debit', 'Zelle payment sent','zelle'],
};
type NarrationRow = {description: string; direction: 'debit' | 'credit'};
type LedgerRow = NarrationRow & {date: string; amount: string; balance: string | null; page: number; pageRow: number; currency: string | null};

type CandidateLedgerRow = Omit<LedgerRow,'date'|'description'|'amount'|'direction'> & {date:string|null;description:string|null;amount:string|null;direction:'debit'|'credit'|null};

function narrationCandidates(rows: Array<{description:string|null;direction:'debit'|'credit'|null}>) {
  return rows.flatMap((row, index) => {
    if(!row.description||!row.direction)return [];
    const evidence = row.description.split(/(?:^|[\s/|;])(?:REF(?:ERENCE)?|TRANSACTION ID|TXN ID|UTR|RRN)\s*[:#=]/i, 1)[0];
    if (/\b(?:failed|cancelled|canceled|pending|rejected|requested|declined)\b/i.test(evidence)) return [];
    // Expand only explicit bank shorthand for the minimized enrichment input.
    // This is separate from extraction, and never changes the ledger narration.
    const semanticText=evidence.replace(/\bINT\.?\s*PD\b/gi,'interest credit')
      .replace(/\bINT\.?\s*COLL\b/gi,'interest charged')
      .replace(/\bCHRG\b/gi,'charge').replace(/\bWDL\b/gi,'withdrawal');
    const words = semanticText.toLowerCase().match(/[a-z]+/g) ?? [];
    const minimizedNarration = words.filter(word => descriptorWords.has(word)).slice(0, 16).join(' ');
    return minimizedNarration ? [{index, direction: row.direction, minimizedNarration}] : [];
  });
}

async function descriptionCues(
  rows: Array<Pick<CandidateLedgerRow, 'description' | 'direction'>>, provider: ReturnType<typeof createStatementWorkersAi>, signal: AbortSignal,
) {
  const labels = new Map<number, string>();
  const candidates = narrationCandidates(rows);
  const budget = AbortSignal.any([signal, AbortSignal.timeout(15_000)]);
  try {
    for (let i = 0; i < candidates.length; i += 40) {
      if (budget.aborted) break;
      const batch = candidates.slice(i,i + 40);
      const proposals = await provider.suggestDescriptionCues(
        batch.map(({direction, minimizedNarration}) => ({direction, minimizedNarration})), budget);
      for (const {index, cue} of proposals) {
        if (!Object.hasOwn(narrationLabels,cue)) continue;
        const [direction, , ...required] = narrationLabels[cue];
        const observed = batch[index].minimizedNarration.split(' ');
        if (direction === batch[index].direction && required.every(word => observed.includes(word))) {
          labels.set(batch[index].index, cue);
        }
      }
    }
  } catch {
    console.warn('statement_enrichment_diagnostic',{stage:'description',code:'description_provider_failed'});
    // Financial persistence can proceed if the description provider becomes unavailable.
  }
  return labels;
}

import {enqueueUnifiedSemantics} from './semantic-job';
import {autoBindDocumentBankAccount} from '../ca-bank-accounts';
import {autoLinkPersonalFinancialAccount} from '../personal-accounts';
import {scanAndFlagWorkspaceCrossAccountTransfers} from '../cross-account-transfers';

/**
 * Best-effort second pass, deliberately after the verified ledger is committed.
 * One call per batch of unknown commercial merchants only. No money or payee
 * identifiers leave this process; output never silently finalizes accounting.
 */
async function enrichUnknownMerchantCategories(
  db: ReturnType<typeof createServiceAdmin>, documentId:string, signal:AbortSignal,
  options:{skipEnqueue?:boolean} = {},
) {
  if(!options.skipEnqueue && await enqueueUnifiedSemantics(documentId))return true;
  if(signal.aborted)return false;
  await runInlineTier2BatchedEnrichment(db, documentId, signal).catch(() => undefined);
  const budget=AbortSignal.any([signal,AbortSignal.timeout(18_000)]);
  const provider=createStatementWorkersAi();
  let lastSequence=0;
  let acquired=false;
  for(let batchNumber=0;batchNumber<6 && !budget.aborted;batchNumber++){
    const fetched=await db.rpc('claim_statement_category_candidates',{
      p_document_id:documentId,p_after_sequence:lastSequence,
    });
    if(fetched.error){console.warn('statement_enrichment_diagnostic',{stage:'claim',code:'category_claim_failed'});return;}
    if(!fetched.data||!Array.isArray(fetched.data.rows))return;
    const claim=fetched.data as {source_sha256:string;rows:Array<{
      statement_sequence:number; direction:'credit'|'debit'; narration:string;
    }>};
    if(!/^[a-f0-9]{64}$/.test(claim.source_sha256)||!claim.rows.length)return;
    const last=claim.rows[claim.rows.length-1].statement_sequence;
    if(!Number.isInteger(last)||last<=lastSequence||last>10000)return;
    lastSequence=last;
    const eligible=claim.rows.flatMap(row=>{
      if(!Number.isInteger(row.statement_sequence)||!['debit','credit'].includes(row.direction))return [];
      const recognized=merchantEvidenceForAi(row.narration);
      return recognized?[{sequence:row.statement_sequence, original:row.narration,
        merchant:recognized.merchant,rail:recognized.rail,direction:row.direction}]:[];
    });
    if(!eligible.length)continue;
    if(!acquired){
      const started=await db.rpc('begin_statement_category_ai_attempt',{
        p_document_id:documentId,p_source_sha256:claim.source_sha256,
      });
      if(started.error||started.data!==true)return;
      acquired=true;
    }
    const proposals=await provider.suggestMerchantCategories(eligible,budget);
    if(!proposals.length)continue;
    const save=await db.rpc('save_statement_category_suggestions',{
      p_document_id:documentId,p_source_sha256:claim.source_sha256,
      p_proposals:proposals.map(p=>({sequence:eligible[p.index].sequence,
        category:p.category,evidence:p.evidence,...(p.title?{title:p.title}:{}),...(p.confidence!==undefined?{confidence:p.confidence}:{})})),
    });
    if(save.error)throw Error('category_proposal_save_failed');
  }
}

/** Resume enrichment after an existing statement's final review item is confirmed. */
export async function enrichReviewedStatement(documentId: string) {
  const deadline = AbortSignal.timeout(25_000);
  const db = createServiceAdmin(deadline);
  const provider = createStatementWorkersAi();
  // The uploader must have accepted the current processing notice before any
  // separately requested AI merchant classification, even for native files.
  try {
    const doc=await db.from('documents').select('uploaded_by').eq('id',documentId).maybeSingle();
    if(!doc.error&&doc.data?.uploaded_by&&
      await hasStatementVisionConsent(db,documentId,doc.data.uploaded_by)){
      if(await enrichUnknownMerchantCategories(db,documentId,deadline))return;
    }
  } catch { /* Optional AI categorization must not block review or exports. */ }
  const claimed = await db.rpc('claim_legacy_statement_description_enrichment',{p_document_id:documentId});
  if (claimed.error || !claimed.data || !Array.isArray(claimed.data.rows)) return;
  const claim = claimed.data;
  const rows = claim.rows.filter((row: LedgerRow) => typeof row.description === 'string' && ['credit','debit'].includes(row.direction));
  const cues = await descriptionCues(rows,provider,deadline);
  if (!cues.size) return;
  const result = await db.rpc('save_legacy_statement_transaction_descriptions',{
    p_job_id:claim.job_id,p_source_sha256:claim.source_sha256,
    p_labels:[...cues].map(([index,cue])=>({sequence:rows[index].statement_sequence,cue})),
  });
  if (result.error) throw Error('review_description_save_failed');
}

/** Jobs share the existing identity, retry accounting and fenced worker lease. */
export async function runCloudflarePdfJob(message: {jobId: string; dispatchToken: string; startedAt?: number}, tableReader?:typeof NativeReader, priority=false): Promise<CloudflareDispatchStatus> {
  const startedAt = typeof message.startedAt === 'number' && Number.isFinite(message.startedAt) ? message.startedAt : Date.now();
  // Time model: B (no new page attempt after) + T (one provider call) + checkpoint
  // write < D (job deadline) < M (function maxDuration, 300 s on Vercel Hobby/Fluid).
  const wallClockBudgetMs = PROCESSING_CONFIG.workerWallClockBudgetMs ?? 150_000;
  const visionCallCapMs = PROCESSING_CONFIG.visionCallCapMs ?? 45_000;
  const jobDeadlineMs = PROCESSING_CONFIG.jobDeadlineMs ?? 270_000;
  const maxPagesPerInvocation = PROCESSING_CONFIG.maxPagesPerInvocation ?? 1000;
  const deadline = AbortSignal.timeout(jobDeadlineMs);
  const db = createServiceAdmin(deadline);
  const validation = await db.rpc('validate_processing_dispatch', {p_job_id: message.jobId, p_token: message.dispatchToken});
  if (validation.error) throw new Error('dispatch_authorization_unavailable');
  if (validation.data !== true) return 'terminal';

  const worker = 'cloudflare-vision:' + randomUUID(); // Existing fenced RPC contract.
  const lease = {p_job_id: message.jobId, p_worker_id: worker};
  // Global gate: only a couple of statements are read at once. Paid (priority)
  // jobs may use every slot; standard jobs leave one free. A waiting job is
  // redelivered by the queue and starts as soon as a slot frees up.
  const maxActive = PROCESSING_CONFIG.maxActiveJobs;
  // The stored, server-resolved class orders the claim (standard 0, plus/practice 10, pro/firm 20, admin 30).
  // `priority` only names the delivery lane and is the class of a job that has none stored yet.
  let claim = await db.rpc('claim_processing_job_gated', {...lease, p_fallback_class: priority ? 10 : 0, p_max_active: maxActive, p_workspace_cap: PROCESSING_CONFIG.workspaceActiveCap ?? 1});
  if (claim.error && ['PGRST202', '42883'].includes(String(claim.error.code))) {
    // Code deployed before the scheduler migration: use the original two-lane gate.
    claim = await db.rpc('claim_processing_job_gated', {...lease, p_priority: priority, p_max_active: maxActive});
  }
  if (claim.error) throw new Error('processing_claim_unavailable');
  if (claim.data && typeof claim.data === 'object' && 'busy' in claim.data) return 'deferred';
  const job = Array.isArray(claim.data) ? claim.data[0] : claim.data;
  if (!job || !job.id) return 'deferred';
  if (job.status === 'completed') return 'completed';
  if (['failed', 'awaiting_input', 'cancelled'].includes(job.status)) return 'terminal';
  if (job.status !== 'processing' || job.worker_id !== worker) return 'deferred';

  async function update(status: string, stage: string, progress: number, errorCode: string | null, message: string | null, lastErrorDetail: Record<string, unknown> | null = null, telemetry: Record<string, unknown> = {}) {
    // A provider deadline must leave time to record the reason or stop for manual recovery.
    const finish = createServiceAdmin(AbortSignal.timeout(8000));
    const result = await finish.rpc('update_processing_job', {...lease, p_patch: {
      status, stage, progress, error_code: errorCode, error_message: message,
      ...(lastErrorDetail ? {last_error_detail: lastErrorDetail} : {}),
      ...telemetry,
    }});
    if (result.error) throw new Error('processing_status_unavailable');
    const changed = result.data === true;
    if (status === 'failed' && changed) {
      await refundDocumentPaygPages(finish, job.document_id);
    }
    return changed;
  }

  let latestDbErrorDetail: Record<string, unknown> | null = null;
  let latestDbErrorMessage: string | null = null;

  function formatPgError(err: { code?: string; message?: string; details?: string; hint?: string } | null | undefined): string {
    if (!err) return 'Unknown database error';
    const parts = [
      err.code ? `[${err.code}]` : null,
      err.message || null,
      err.details ? `Detail: ${err.details}` : null,
      err.hint ? `Hint: ${err.hint}` : null,
    ].filter(Boolean);
    return parts.join(' ').slice(0, 500) || 'Unknown database error';
  }

  function throwLedgerWriteFailure(stage: string, finalized: { data: unknown; error: { code?: string; message?: string; details?: string; hint?: string } | null }, expectedRows: number): never {
    const errMsg = finalized.error?.message ?? '';
    const formatted = formatPgError(finalized.error);
    console.error('statement_ledger_write_diagnostic', {
      jobId: job.id,
      stage,
      expectedRows,
      data: finalized.data ?? null,
      code: finalized.error?.code ?? null,
      message: errMsg || null,
      details: finalized.error?.details ?? null,
      hint: finalized.error?.hint ?? null,
    });
    latestDbErrorDetail = {
      stage,
      expectedRows,
      data: finalized.data ?? null,
      code: finalized.error?.code ?? null,
      message: errMsg || null,
      details: finalized.error?.details ?? null,
      hint: finalized.error?.hint ?? null,
    };
    latestDbErrorMessage = formatted;
    const knownCode = [
      'processing_lease_lost',
      'monthly_page_limit_reached',
      'ca_page_quota_reached',
      'page_checkpoint_incomplete',
      'source_checksum_mismatch',
      'ledger_row_count_mismatch',
    ].find((code) => errMsg.includes(code));
    throw new Error(knownCode ?? 'ledger_write_failed');
  }

  // Deterministic and workspace-rule naming, rails and categories. Pure rules and saved memory, no AI call,
  // so it is safe to run before a statement is marked completed. Any failure returns no labels, never an error.
  async function tier1ForRows(input: {description: string | null; direction: string | null; amount: unknown; date: string | null}[]) {
    let tier1Results: ReturnType<typeof classifyStatementRowsTier1> = [];
    let validCategoryIds = new Set<string>();
    try {
      const [wsRes, ensuredCats, memRes] = await Promise.all([
        db.from('workspaces').select('workspace_type').eq('id', job.workspace_id).maybeSingle(),
        ensureDefaultCategories(db, job.workspace_id).catch(() => [] as WorkspaceCategory[]),
        db.from('merchant_memory').select('id,merchant_key,canonical_name,category_id').eq('workspace_id', job.workspace_id).limit(1000),
      ]);
      validCategoryIds = new Set(ensuredCats.map((c) => c.id));
      const wsType: 'personal' | 'ca' = wsRes?.data?.workspace_type === 'ca' ? 'ca' : 'personal';
      let caRulesData: Tier1RuleRow[] = [];
      if (wsType === 'ca') {
        const rulesRes = await db
          .from('ca_rules')
          .select('id,name,pattern,merchant_name,category_id,enabled')
          .eq('workspace_id', job.workspace_id)
          .eq('enabled', true)
          .limit(500)
          .then((r: any) => r, () => ({data: []}));
        caRulesData = (rulesRes?.data ?? []) as Tier1RuleRow[];
      }
      tier1Results = classifyStatementRowsTier1({
        rows: input.map((r) => ({
          merchant_raw: r.description,
          description: r.description,
          direction: r.direction === 'credit' ? 'credit' : 'debit',
          amount: r.amount as never,
          transaction_date: r.date,
        })),
        workspaceType: wsType,
        categories: ensuredCats,
        merchantMemory: (memRes?.data ?? []) as Tier1MemoryRow[],
        caRules: caRulesData,
      });
    } catch {
      tier1Results = [];
    }
    return {tier1Results, validCategoryIds};
  }

  // Optional enrichment. It starts only after the ledger is written, counted and the job is
  // completed, so nothing here can fail, delay or undo a finished statement. Semantic work is
  // queued; account matching and cross-account scans are best-effort and time-boxed.
  async function afterLedgerCompleted(input: {filename: string|null; headerText?: string; narrations: string[]; currency: string|null}) {
    // Always attempt queue handoff first under a short independent timeout so late
    // finalization or slow account-matching helpers never defer categorization to daily cron.
    let semanticHandled = false;
    let enqueueTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      semanticHandled = await Promise.race([
        enqueueUnifiedSemantics(job.document_id),
        new Promise<never>((_, reject) => {
          enqueueTimer = setTimeout(() => reject(new Error('semantic_enqueue_timeout')), 10_000);
        }),
      ]);
    } catch {
      console.warn('statement_enrichment_diagnostic', {
        stage: 'semantic',
        code: 'semantic_enqueue_failed',
        documentId: job.document_id,
      });
    } finally {
      if (enqueueTimer) clearTimeout(enqueueTimer);
    }

    const remainingMs = Math.floor(jobDeadlineMs - (Date.now() - startedAt) - 15_000);
    if (!Number.isFinite(remainingMs) || remainingMs < 8_000) return; // Enqueue already ran above.
    let optional: AbortSignal;
    try { optional = AbortSignal.any([deadline, AbortSignal.timeout(remainingMs)]); } catch { return; }
    try {
      await autoBindDocumentBankAccount(db, job.workspace_id, job.document_id, {narrationSample: input.narrations.slice(0, 10)});
    } catch { /* Best-effort. */ }
    try {
      await autoLinkPersonalFinancialAccount(db, job.workspace_id, job.document_id, {
        filename: input.filename, ...(input.headerText ? {headerText: input.headerText} : {}),
        narrationSample: input.narrations.slice(0, 15), currency: input.currency,
      });
    } catch { /* Best-effort. */ }
    try {
      if (!optional.aborted) await scanAndFlagWorkspaceCrossAccountTransfers(db, job.workspace_id, job.document_id);
    } catch { /* Cross-account candidate scan is best-effort. */ }
    try {
      if (!semanticHandled && !optional.aborted) await enrichUnknownMerchantCategories(db, job.document_id, optional, {skipEnqueue: true});
    } catch { console.warn('statement_enrichment_diagnostic',{stage:'category',code:'category_enrichment_failed'}); }
  }

  let paidReadingStarted = job.progress >= 30;
  let visionPage: number | null = null;
  let sourceMimeType: string | null = null;
  let latestProgress = Math.max(job.progress, 5);
  try {
    const lookup = await db.from('documents').select('storage_path,source_sha256,byte_size,mime_type,source_deleted_at,uploaded_by,original_filename,statement_metadata')
      .eq('id', job.document_id).eq('workspace_id', job.workspace_id).maybeSingle();
    if (lookup.error) throw new Error('source_lookup_unavailable');
    const source = lookup.data;
    sourceMimeType = source?.mime_type ?? null;
    if (!source || (!isNativeStatementMime(source.mime_type) && !isVisualStatementMime(source.mime_type)) || source.source_deleted_at ||
        !source.storage_path || !source.source_sha256 || !Number.isSafeInteger(source.byte_size) ||
        source.byte_size < 1 || source.byte_size > maxUploadBytes) {
      return await update('failed', 'failed', 5, 'unsupported_document', 'The stored statement is unavailable or could not be verified.') ? 'terminal' : 'deferred';
    }

    const genericTable = isGenericTableMime(source.mime_type);
    const nativeSource = isStructuredFinancialMime(source.mime_type);
    if (nativeSource && paidReadingStarted) {
      return await update('failed','failed',job.progress,'processing_failed',
        'Processing stopped after reading started. Start processing to retry manually.') ? 'terminal' : 'deferred';
    }
    if (!nativeSource && !await (genericTable?hasStatementGridConsent:hasStatementVisionConsent)(db,job.document_id,source.uploaded_by)) {
      return await update('failed', 'failed', 5, 'processing_notice_required',
        'Statement processing acknowledgment is required. Start processing again from your saved statement.') ? 'terminal' : 'deferred';
    }
    const downloaded = await db.storage.from('bank-statements').download(source.storage_path);
    if (downloaded.error || !downloaded.data) throw new Error('source_download_unavailable');
    if (downloaded.data.size !== source.byte_size) throw new Error('source_checksum_mismatch');
    const bytes = Buffer.from(await downloaded.data.arrayBuffer());
    if (!hasValidDownloadedMagicBytes(source.mime_type, bytes)) {
      return await update('failed', 'failed', job.progress, 'invalid_file_format',
        'Uploaded file signature does not match its declared format.') ? 'terminal' : 'deferred';
    }

    let password: string | undefined;
    if (job.input_secret_ciphertext) {
      if (typeof job.input_secret_expires_at !== 'string' || !(Date.parse(job.input_secret_expires_at) > Date.now())) {
        throw new InputRequired('password_required');
      }
      const {readCloudflarePdfPassword} = await import('./retry-input');
      password = readCloudflarePdfPassword(job);
    }
    if (nativeSource) {
      if (createHash('sha256').update(bytes).digest('hex') !== source.source_sha256) throw Error('source_checksum_mismatch');
      const inputs = password?.startsWith('native-options:') ? JSON.parse(password.slice('native-options:'.length)) : {};
      if (!await update('processing','native_parsing',30,null,null)) return 'deferred';
      paidReadingStarted = true;
      const activeTableReader = tableReader ?? await import('./native-import');
      const native = await activeTableReader.parseNativeStatement(bytes, source.original_filename, source.mime_type, inputs, deadline);
      // Deterministic labels are written by the same transaction that completes the statement. Only the
      // optional AI enrichment that follows is asynchronous.
      const {tier1Results: nativeTier1, validCategoryIds: nativeCategoryIds} = await tier1ForRows(native.rows.map((r) => ({
        description: r.description, direction: r.direction, amount: (r as {amount?: unknown}).amount ?? null, date: r.transaction_date,
      })));
      const rowLabels = native.rows.map((r, index) => {
        const t1 = nativeTier1[index];
        if (!t1) return null;
        const categoryId = t1.categoryId && nativeCategoryIds.has(t1.categoryId) ? t1.categoryId : null;
        return {
          statement_sequence: r.statement_sequence,
          merchant_name: t1.merchantName ?? null,
          merchant_name_source: t1.merchantName ? (t1.categorySource === 'rule' ? 'workspace_rule' : 'deterministic') : null,
          transaction_label: t1.transactionLabel || null,
          payment_rail: t1.paymentRail ?? null,
          category_id: categoryId,
          category_source: categoryId ? t1.categorySource : null,
          category_confidence: categoryId ? t1.categoryConfidence : null,
          category_review_required: categoryId ? t1.categoryReviewRequired : null,
          category_rationale: categoryId ? t1.categoryRationale : null,
        };
      }).filter((label) => label !== null);
      const nativeArgs = {...lease,p_source_sha256:source.source_sha256,p_format:native.kind,p_rows:native.rows,p_balances:native.balances};
      let finalized = rowLabels.length
        ? await db.rpc('finalize_native_statement_with_labels',{...nativeArgs,p_row_labels:rowLabels})
        : null;
      // Until the labels migration is applied the function does not exist; the plain finalizer keeps native
      // statements working, and their labels then arrive with the asynchronous enrichment as before.
      const labelsRpcMissing = finalized?.error && (finalized.error.code === 'PGRST202' || finalized.error.code === '42883' ||
        /could not find the function|does not exist/i.test(String(finalized.error.message ?? '')));
      if (!finalized || labelsRpcMissing) finalized = await db.rpc('finalize_native_statement_with_balances',nativeArgs);
      if (finalized.error || finalized.data !== native.rows.length) {
        throwLedgerWriteFailure('finalize_native', finalized, native.rows.length);
      }
      await afterLedgerCompleted({
        filename: source.original_filename,
        narrations: native.rows.map((r) => r.description ?? '').filter(Boolean).slice(0, 15),
        currency: native.balances?.currency ?? null,
      });
      return 'completed';
    }

    if(!/^[0-9a-f]{64}$/i.test(process.env.BANKVERTO_PROCESSING_INPUT_KEY?.trim()??''))throw Error('checkpoint_setup_pending');
    const provider = createStatementVision();
    const transactionLimit = 50000;
    // Probe the new RPC contract before any paid reading. Missing migrations
    // must not consume AI capacity or silently select a weaker finalizer.
    {
      const ready=await db.rpc('cloudflare_statement_finalizer_ready');
      if(ready.error||ready.data!==true)throw Error('checkpoint_finalizer_setup_pending');
    }
    const manifest = {byteSize: source.byte_size, sha256: source.source_sha256};
    type Chunk = {id:string;chunk_index:number;page_start:number;page_end:number;status:string;attempts:number;checkpoint?:unknown;error_code?:string|null;started_at?:string|null};
    // Paginated: PostgREST returns at most 1000 rows per request, and a 1000-page
    // statement would otherwise sit exactly on that ceiling. Checkpoints (large
    // ciphertext) are only fetched when a page's saved result is actually needed.
    const chunkColumns = 'id,chunk_index,page_start,page_end,status,attempts,error_code,started_at';
    async function loadChunks(withCheckpoint=false): Promise<Chunk[]> {
      // Used once per job, at finalization, to verify every sealed page.
      const pageSize = withCheckpoint ? 100 : 500;
      const all: Chunk[] = [];
      for (let from = 0; ; from += pageSize) {
        const result = await db.from('processing_chunks')
          .select(withCheckpoint ? chunkColumns + ',checkpoint' : chunkColumns)
          .eq('job_id',job.id).eq('document_id',job.document_id).eq('workspace_id',job.workspace_id)
          .order('chunk_index').range(from, from + pageSize - 1);
        if (result.error || !Array.isArray(result.data)) throw Error('checkpoint_lookup_failed');
        all.push(...(result.data as unknown as Chunk[]));
        if (result.data.length < pageSize) break;
      }
      return all;
    }
    // Per-delivery read: three head counts and one small window of the next pending pages, so a
    // 100+ page statement never reads every page row on each queue delivery.
    const deliveryWindowPages = PROCESSING_CONFIG.deliveryWindowPages ?? 12;
    async function countChunks(status?: string, notStatus?: string): Promise<number> {
      let query = (db.from('processing_chunks').select('id',{count:'exact',head:true}) as any)
        .eq('job_id',job.id).eq('document_id',job.document_id).eq('workspace_id',job.workspace_id);
      if (status) query = query.eq('status',status);
      if (notStatus) query = query.neq('status',notStatus);
      const result = await query;
      if (result.error || typeof result.count !== 'number') throw Error('checkpoint_lookup_failed');
      return result.count as number;
    }
    async function loadWindow() {
      const [total, done, failed, pendingRows] = await Promise.all([
        countChunks(), countChunks('completed'), countChunks('failed'),
        (db.from('processing_chunks').select(chunkColumns) as any)
          .eq('job_id',job.id).eq('document_id',job.document_id).eq('workspace_id',job.workspace_id)
          .neq('status','completed').order('chunk_index').limit(deliveryWindowPages),
      ]);
      if (pendingRows.error || !Array.isArray(pendingRows.data)) throw Error('checkpoint_lookup_failed');
      return {total, done, failed, pending: pendingRows.data as Chunk[]};
    }
    async function readSavedChunk(pageNumber: number): Promise<Chunk | null> {
      const result = await (db.from('processing_chunks').select(chunkColumns + ',checkpoint') as any)
        .eq('job_id',job.id).eq('document_id',job.document_id).eq('workspace_id',job.workspace_id)
        .eq('page_start',pageNumber).maybeSingle();
      if (result.error) throw Error('checkpoint_lookup_failed');
      return (result.data as Chunk | null) ?? null;
    }
    async function ensureCheckpoint(chunk: Chunk) {
      if (chunk.checkpoint !== undefined) return chunk.checkpoint;
      const result = await db.from('processing_chunks').select('checkpoint').eq('id',chunk.id).eq('job_id',job.id).maybeSingle();
      if (result.error || !result.data) throw Error('checkpoint_lookup_failed');
      chunk.checkpoint = (result.data as {checkpoint:unknown}).checkpoint;
      return chunk.checkpoint;
    }
    let telemetryTotalPages: number | null = null;
    let win = await loadWindow();
    let chunks = win.pending;
    let totalChunks = win.total;
    let chunkByPage = new Map(chunks.map(c=>[c.page_start,c]));
    if (totalChunks) telemetryTotalPages = totalChunks;
    // isSafeContinuation only needs to know whether any page failed and whether a plan exists.
    const planSummary = totalChunks ? [{status: win.failed > 0 ? 'failed' : 'queued'}] : [];
    if (!isSafeContinuation(job,planSummary)) {
      return await update('failed','failed',job.progress,'processing_failed',
        'Processing stopped after reading started. Start processing to retry manually.') ? 'terminal' : 'deferred';
    }
    const windowPages = () => new Set(pendingPageNumbers(chunks));
    const rawPageRange = (source as { statement_metadata?: { page_range?: { start?: unknown; end?: unknown } } | null }).statement_metadata?.page_range;
    const pageRange = rawPageRange && Number.isSafeInteger(rawPageRange.start) && Number.isSafeInteger(rawPageRange.end) && Number(rawPageRange.start) >= 1 && Number(rawPageRange.end) >= Number(rawPageRange.start)
      ? { start: Number(rawPageRange.start), end: Number(rawPageRange.end) }
      : null;
    const pause = (ms:number) => new Promise<void>(resolve=>setTimeout(resolve,ms));
    // Postgres/PostgREST codes that retrying cannot fix: bad data, missing function, no permission.
    const terminalDbCodes = new Set(['22P02','23502','23505','42883','42501','PGRST202']);
    let persistChain: Promise<void> = Promise.resolve();
    function persistChunk(chunk:Chunk, patch:Record<string,unknown>, progress:number) {
      const run = async () => {
        // Network blips and 5xx responses from Supabase must never end a paid job:
        // retry briefly, then hand the page back to the queue (it is simply re-read).
        const backoffMs = [500,1500,4000];
        for (let attempt=0;;attempt++) {
          let failure: {code?:string;message?:string;details?:string}|null = null;
          try {
            const result = await createServiceAdmin(AbortSignal.timeout(20000)).rpc('update_processing_job',{
              ...lease,p_patch:{status:'processing',stage:'cloudflare_vision',progress,error_code:null,error_message:null,
                // Real telemetry. The database recounts saved pages from the chunks themselves.
                current_page:chunk.page_start,total_pages:telemetryTotalPages,
                blocked_reason:patch.status==='completed'?null:(typeof patch.error_code==='string'?patch.error_code.slice(0,80):null)},
              p_chunk_id:chunk.id,p_chunk_patch:patch,
            });
            if (!result.error && result.data === true) return;
            // false = this worker no longer holds the lease; another delivery owns the job.
            if (!result.error) throw Error('processing_lease_lost');
            failure = result.error;
          } catch (caught) {
            if (caught instanceof Error && caught.message==='processing_lease_lost') throw caught;
            failure = {code:'network',message:caught instanceof Error ? caught.message : String(caught)};
          }
          console.warn('statement_checkpoint_write_diagnostic',{jobId:job.id,chunk:chunk.id,attempt,code:failure.code,message:failure.message,details:failure.details});
          latestDbErrorDetail = {stage:'checkpoint_write',chunkId:chunk.id,code:failure.code??null,message:failure.message??null,details:failure.details??null};
          if (failure.code && terminalDbCodes.has(failure.code)) throw Error('checkpoint_schema_or_data_error');
          if (attempt>=backoffMs.length || deadline.aborted) throw Error('checkpoint_write_deferred');
          await pause(backoffMs[attempt]);
        }
      };
      // Serialize checkpoint writes within this worker so concurrent pages do not
      // contend on the processing_jobs row lock.
      const next = persistChain.then(run, run);
      persistChain = next.catch(() => undefined);
      return next;
    }
    let completedCount = win.done;
    async function yieldJob() {
      // Budget exhausted: return the job to the queue. Progress is not required;
      // the database bounds consecutive progress-free yields.
      const result=await createServiceAdmin(AbortSignal.timeout(8000)).rpc('yield_processing_job',lease);
      if(result.error){
        if(result.error.message?.includes('processing_lease_lost'))return 'deferred' as const;
        throw Error('checkpoint_continuation_failed');
      }
      return 'continued' as const;
    }
    const rows: CandidateLedgerRow[] = [];
    const currencies = new Set<string>();
    const broughtForwardLabels: string[] = [];
    const openingBalanceLabels: string[] = [], closingBalanceLabels: string[] = [];
    let pageCount = 0;
    let firstPage:Awaited<ReturnType<typeof provider.extractPage>>|undefined,lastPage:Awaited<ReturnType<typeof provider.extractPage>>|undefined;
    const pageEvidence: Array<{number:number;count:number;rowCount:number;coverage?:string;digest:string}> = [];
    // Large statements: pages are extracted by a small concurrent pool and every
    // finished page is durably checkpointed immediately. Rows are then assembled
    // strictly in page order from those results, so concurrency never changes
    // ledger order. Running out of execution budget hands the job back to the
    // queue (completed pages are never re-read) instead of failing it.
    const poolSize = PROCESSING_CONFIG.pagesPerMicroBatch;
    const transientProviderErrors = new Set(['provider_timeout','provider_unreachable','provider_failed','provider_rate_limited','provider_unavailable','provider_cancelled','invalid_output']);
    const recoverableReadErrors = ['output_truncated','unreadable_transaction_fields','page_row_count_disagreement','possible_missing_transaction_rows','page_coverage_unverified','region_ownership_unverified'];
    const hasBudget = () => !deadline.aborted && Date.now() - startedAt < wallClockBudgetMs;
    const heartbeatLease = async () => {
      try {
        const refreshed = await createServiceAdmin(AbortSignal.timeout(8000)).rpc('refresh_processing_job_lease', lease);
        if (!refreshed.error && refreshed.data === false) throw Error('processing_lease_lost');
      } catch (err) {
        if (err instanceof Error && err.message === 'processing_lease_lost') throw err;
      }
    };
    const uploadedBy = source.uploaded_by;
    const findPageBalanceBreak = (extracted: Awaited<ReturnType<typeof provider.extractPage>>): string | null => {
      const toCents = (val: string | null) => {
        if (!val || !/^-?\d+(?:\.\d{1,4})?$/.test(val)) return null;
        return Math.round(Number(val) * 100);
      };
      let prevBal: number | null = toCents(extracted.openingBalance ?? extracted.broughtForwardBalance ?? null);
      for (let i = 0; i < extracted.rows.length; i++) {
        const [, , signed, balance] = extracted.rows[i];
        const amt = toCents(signed);
        const bal = toCents(balance);
        if (prevBal !== null && amt !== null && bal !== null) {
          if (Math.abs((prevBal + amt) - bal) > 2) {
            return `Row ${i + 1}: expected ${(prevBal + amt) / 100}, read ${bal / 100}`;
          }
        }
        if (bal !== null) prevBal = bal;
      }
      return null;
    };
    const recordVisionNeurons = async (neurons: number) => {
      await createServiceAdmin(AbortSignal.timeout(4000))
        .rpc('record_cloudflare_ai_neurons', {p_slot: 'vision', p_neurons: neurons})
        .then(() => undefined, () => undefined);
    };
    class PageDeferred extends Error { constructor(){super('page_deferred');} }
    type PageWork = {page:any;chunk:Chunk;binding:Record<string,unknown>};
    let batch: PageWork[] = [];
    const nextProgress = (pages:number) => 30+Math.floor(29*completedCount/pages);

    async function extractWithRetry(work:PageWork) {
      const {page,chunk,binding} = work;
      if (!hasBudget()) throw new PageDeferred();
      if (!paidReadingStarted) {
        if (!await update('processing','cloudflare_vision',30,null,null)) throw new PageDeferred();
        paidReadingStarted = true;
      }
      visionPage = page.pageNumber;
      const staleCutoffIso = new Date(Date.now() - 30_000).toISOString();
      const claimStartedAt = new Date().toISOString();
      const chunkTable = createServiceAdmin(AbortSignal.timeout(10_000)).from('processing_chunks') as unknown as {
        update?: (patch: Record<string, unknown>) => {
          eq: (col: string, val: string) => {
            or: (filter: string) => {
              select: (cols: string) => Promise<{ data: Array<{ id: string }> | null; error: unknown }>;
            };
          };
        };
      };
      if (typeof chunkTable?.update === 'function') {
        const claimed = await chunkTable
          .update({
            status: 'processing',
            attempts: chunk.attempts + 1,
            progress: 0,
            started_at: claimStartedAt,
            completed_at: null,
            checkpoint: null,
            error_code: null,
            error_message: null,
          })
          .eq('id', chunk.id)
          .or(`status.in.(queued,failed,retrying),and(status.eq.processing,started_at.lt.${staleCutoffIso}),and(status.eq.processing,started_at.is.null)`)
          .select('id');
        if (claimed.error || !claimed.data || claimed.data.length === 0) {
          throw new PageDeferred();
        }
        chunk.status = 'processing';
        chunk.started_at = claimStartedAt;
      } else {
        await persistChunk(chunk,{status:'processing',attempts:chunk.attempts+1,progress:0,
          started_at:claimStartedAt,completed_at:null,checkpoint:null,error_code:null,error_message:null},nextProgress(page.pageCount));
      }
      const recoverTruncation = chunk.error_code==='output_truncated';
      const recoverBoundary = recoverableReadErrors.slice(1).includes(chunk.error_code??'');
      let lastTransient: unknown = null;
      try {
      for (let attempt=0; attempt<3; attempt++) {
        if (attempt>0) {
          const scale = Number(process.env.BANKVERTO_VISION_RETRY_BASE_MS) || PROCESSING_CONFIG.visionRetryBaseMs;
          const isBackoffPriority = lastTransient instanceof Error && (lastTransient.message==='provider_rate_limited' || lastTransient.message==='provider_unavailable' || lastTransient.message==='provider_failed');
          const base = isBackoffPriority ? scale*2 : scale;
          const backoffMs = Math.min(5_000, base * (2 ** (attempt - 1)) + Math.floor(Math.random()*400));
          await pause(backoffMs);
          if (!hasBudget()) break;
        }
        try {
          let extracted: Awaited<ReturnType<typeof provider.extractPage>>;
          const callSignal = AbortSignal.any([deadline, AbortSignal.timeout(visionCallCapMs)]);
          if ('grid' in page) {
            if (!await hasStatementGridConsent(db,job.document_id,uploadedBy)) throw Error('processing_notice_required');
            extracted = await provider.extractGrid(page.grid,callSignal,{recoverTruncation,pageNumber:page.pageNumber,pageCount:page.pageCount});
          } else {
            const detailImages = (recoverTruncation||recoverBoundary) ? await renderPageDetailViews(page.jpeg) : [];
            const activeColumnLayoutHint = page.pageNumber > 1 ? page1ColumnLayoutHint : '';
            const forceVisionOcr = 'textQuality' in page && page.textQuality === 'vision_required';
            const prevCarryover = page.pageNumber > 1 ? (carryoverByPage.get(page.pageNumber - 1) ?? null) : null;
            const carryoverContext = prevCarryover
              ? [
                  `Prior page (${prevCarryover.pageNumber}) closing/last running balance: ${prevCarryover.closingBalance ?? 'unknown'}`,
                  prevCarryover.columnLayoutHint ? `Detected column structure: ${prevCarryover.columnLayoutHint}` : '',
                  prevCarryover.trailingNarration ? `Trailing unclosed narration lines from prior page: ${prevCarryover.trailingNarration}` : '',
                  'Stitch any continuation narration at the top of this page or DR/CR suffix format accurately without duplicating prior-page rows.',
                ].filter(Boolean).join('\n')
              : '';
            extracted = await provider.extractPage(page.jpeg,callSignal,page.text,{recoverTruncation,detailImages,statementHeader:statementHeaderText,columnLayoutHint:activeColumnLayoutHint,pageCarryoverContext:carryoverContext,forceVisionOcr,pageNumber:page.pageNumber,pageCount:page.pageCount,onUsage:recordVisionNeurons});
            const discrepancy = findPageBalanceBreak(extracted);
            if (discrepancy && hasBudget()) {
              try {
                const refineSignal = AbortSignal.any([deadline, AbortSignal.timeout(visionCallCapMs)]);
                const refined = await provider.extractPage(page.jpeg,refineSignal,page.text,{recoverTruncation,detailImages,statementHeader:statementHeaderText,columnLayoutHint:activeColumnLayoutHint,pageCarryoverContext:carryoverContext,forceVisionOcr,pageNumber:page.pageNumber,pageCount:page.pageCount,enableThinking:true,discrepancyHint:discrepancy,onUsage:recordVisionNeurons});
                if (!findPageBalanceBreak(refined) || refined.rows.length >= extracted.rows.length) {
                  extracted = refined;
                }
              } catch { /* Keep first-pass extracted rows; CA review flags any remaining break. */ }
            }
          }
          // Page 1 carries the statement header text so continuation deliveries and finalize can restore it
          // from the sealed checkpoint instead of depending on page 1 being re-read.
          const checkpoint = sealPageCheckpoint(binding as any,
            page.pageNumber===1 ? attachStatementHeader(extracted,statementHeaderText) : extracted);
          completedCount++;
          try {
            await persistChunk(chunk,{status:'completed',attempts:chunk.attempts+1,progress:100,
              completed_at:new Date().toISOString(),checkpoint,error_code:null,error_message:null},nextProgress(page.pageCount));
          } catch (writeFailure) { completedCount--; throw writeFailure; }
          latestProgress = Math.max(latestProgress,nextProgress(page.pageCount));
          chunk.status = 'completed'; chunk.checkpoint = checkpoint;
          return extracted;
        } catch (error) {
          const rawMessage = error instanceof Error ? error.message : '';
          // The per-call cap firing while the job still has time is a slow provider
          // (retryable, recorded on the page), not the whole job running out of time.
          const message = rawMessage==='worker_deadline_exceeded' && !deadline.aborted ? 'provider_timeout' : rawMessage;
          if (message==='checkpoint_write_deferred' || message==='processing_lease_lost' || message==='checkpoint_schema_or_data_error') throw error;
          if (deadline.aborted || message==='worker_deadline_exceeded') break;
          if (transientProviderErrors.has(message)) { lastTransient = message===rawMessage ? error : new Error(message); continue; }
          if (recoverableReadErrors.includes(message)) {
            await persistChunk(chunk,{status:'failed',attempts:chunk.attempts+1,progress:0,
              checkpoint:null,error_code:message,error_message:message},nextProgress(page.pageCount)).catch(()=>undefined);
          }
          throw error;
        }
      }
      // Transient trouble or no time left: put the page back in the queue and record the last error if any.
      const transientMessage = lastTransient instanceof Error ? lastTransient.message : null;
      await persistChunk(chunk,{status:'queued',progress:0,checkpoint:null,completed_at:null,
        ...(transientMessage ? {error_code:transientMessage,error_message:transientMessage} : {})},nextProgress(page.pageCount)).catch(()=>undefined);
      if (transientMessage) {
        await update('processing','cloudflare_vision',nextProgress(page.pageCount),transientMessage,transientMessage).catch(()=>undefined);
      }
      throw new PageDeferred();
      } finally {
        if ('jpeg' in page) {
          (page as { jpeg?: Buffer | null }).jpeg = null;
        }
      }
    }

    function aggregate(page:any, extracted:Awaited<ReturnType<typeof provider.extractPage>>) {
      firstPage??=extracted;lastPage=extracted;
      if (page.pageNumber === 1) {
        const visionLayoutHint = formatColumnLayoutHintText((extracted as { columnLayout?: unknown }).columnLayout);
        if (visionLayoutHint) page1ColumnLayoutHint = visionLayoutHint;
      }
      if (extracted.currency) currencies.add(extracted.currency);
      if (extracted.openingBalance !== null) openingBalanceLabels.push(extracted.openingBalance);
      if(extracted.broughtForwardBalance!=null)broughtForwardLabels.push(extracted.broughtForwardBalance);
      if (extracted.closingBalance !== null) closingBalanceLabels.push(extracted.closingBalance);
      for (const [index, [date, description, signed, balance]] of extracted.rows.entries()) {
        rows.push({date, description:description?.trim()?description:null, amount:signed?.replace(/^-/, '')??null, direction:signed==null?null:signed.startsWith('-') ? 'debit' : 'credit',
          balance, page:page.pageNumber, pageRow:index + 1, currency:extracted.currency});
      }
      if (rows.length>transactionLimit) throw Error('transaction_limit_exceeded');
      pageEvidence.push({number:page.pageNumber,count:page.pageCount,rowCount:extracted.rows.length,coverage:extracted.coverage,
        digest:createHash('sha256').update(JSON.stringify(extracted)).digest('hex')});
      pageCount = page.pageCount;

      // Capture cross-page context carryover for the next page/micro-batch.
      const lastBalRow = [...extracted.rows].reverse().find((r) => r[3] !== null && r[3] !== undefined);
      const lastRunningBal = lastBalRow?.[3] ?? extracted.closingBalance ?? null;
      let trailingNarration = '';
      if ('text' in page && typeof page.text === 'string' && page.text.trim()) {
        const lines = page.text.split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean);
        const tailLines: string[] = [];
        for (let idx = lines.length - 1; idx >= 0 && tailLines.length < 3; idx--) {
          const line = lines[idx];
          if (/^(?:page\s+\d+|statement\s+summary|opening\s+balance|closing\s+balance|generated\s+on)/i.test(line)) continue;
          if (/\d{1,2}[-/.](?:\d{1,2}|[A-Za-z]{3})[-/.]\d{2,4}/.test(line) && /\d+\.\d{2}/.test(line)) break;
          tailLines.unshift(line);
        }
        trailingNarration = tailLines.join(' ').slice(0, 240);
      }
      const entry = {
        pageNumber: page.pageNumber,
        closingBalance: lastRunningBal,
        columnLayoutHint: page1ColumnLayoutHint,
        trailingNarration,
      };
      carryoverByPage.set(page.pageNumber, entry);
      priorPageCarryover = entry;
    }

    // Returns 'continued' or 'deferred' when the budget ran out, otherwise undefined.
    async function flush(): Promise<'continued'|'deferred'|undefined> {
      const work = batch; batch = [];
      if (!work.length) return undefined;
      const settled = await Promise.allSettled(work.map(async item =>
        item.chunk.status==='completed' ? openPageCheckpoint(item.binding as any,await ensureCheckpoint(item.chunk)) : await extractWithRetry(item)));
      await heartbeatLease();
      const rejected = settled.filter(result=>result.status==='rejected') as PromiseRejectedResult[];
      if (rejected.some(result=>result.reason?.message==='processing_lease_lost')) throw Error('processing_lease_lost');
      const hardFailure = rejected.find(result=>!(result.reason instanceof PageDeferred) && result.reason?.message!=='checkpoint_write_deferred');
      if (hardFailure) throw hardFailure.reason;
      if (settled.some(result=>result.status==='rejected')) return await yieldJob();
      settled.forEach((result,index)=>aggregate(work[index].page,(result as PromiseFulfilledResult<Awaited<ReturnType<typeof provider.extractPage>>>).value));
      work.length = 0;
      visionPage = null;
      return undefined;
    }

    let statementHeaderText = '';
    // Restores the header persisted on page 1's checkpoint. A non-empty header is never replaced by an empty one.
    const restoreStatementHeader = (saved: unknown) => { statementHeaderText = restoreHeaderText(statementHeaderText, saved); };
    let page1ColumnLayoutHint = '';
    const carryoverByPage = new Map<number, {
      pageNumber: number;
      closingBalance: string | null;
      columnLayoutHint: string;
      trailingNarration: string;
    }>();
    let priorPageCarryover: {
      pageNumber: number;
      closingBalance: string | null;
      columnLayoutHint: string;
      trailingNarration: string;
    } | null = null;
    let pagesPreparedOrExtracted = 0;
    // Pages before the first pending page are not re-read. The one saved page that feeds it supplies
    // the closing-balance carryover, and page 1 supplies the column layout, so a delivery reads two
    // checkpoints instead of every saved page.
    {
      const pendingNow = pendingPageNumbers(chunks);
      const sourcePage = carryoverSourcePage(pendingNow);
      const readSaved = async (pageNumber: number) => {
        const savedChunk = await readSavedChunk(pageNumber);
        if (!savedChunk || savedChunk.status !== 'completed') return null;
        const binding = {workspaceId:job.workspace_id,documentId:job.document_id,jobId:job.id,
          sha256:source.source_sha256,model:provider.model,page:pageNumber,pageCount:totalChunks};
        return openPageCheckpoint(binding, await ensureCheckpoint(savedChunk));
      };
      if (totalChunks) {
        const first = await readSaved(1);
        if (first) {
          restoreStatementHeader(first);
          const hint = formatColumnLayoutHintText((first as { columnLayout?: unknown }).columnLayout);
          if (hint) page1ColumnLayoutHint = hint;
        }
        if (sourcePage) {
          const saved = sourcePage === 1 ? first : await readSaved(sourcePage);
          if (saved) {
            let lastBalRow: unknown[] | undefined;
            for (let i = saved.rows.length - 1; i >= 0; i--) {
              if (saved.rows[i][3] !== null && saved.rows[i][3] !== undefined) {
                lastBalRow = saved.rows[i];
                break;
              }
            }
            const savedEntry = {pageNumber: sourcePage, closingBalance: (lastBalRow?.[3] as string | null) ?? saved.closingBalance ?? null,
              columnLayoutHint: page1ColumnLayoutHint, trailingNarration: ''};
            carryoverByPage.set(sourcePage, savedEntry);
            priorPageCarryover = savedEntry;
          }
        }
        // Heartbeat: this delivery owns the lease and is about to read pages.
        if (pendingNow.length) await createServiceAdmin(AbortSignal.timeout(8000)).rpc('update_processing_job',{...lease,p_patch:{
          status:'processing',stage:'cloudflare_vision',progress:Math.max(latestProgress,30),error_code:null,error_message:null,
          current_page:pendingNow[0],total_pages:totalChunks,blocked_reason:null}}).then(()=>undefined,()=>undefined);
      }
    }
    const allChunksCompletedAtStart = totalChunks > 0 && win.done === totalChunks;
    let tier2OnlyPages: Set<number> | null = null;
    if (allChunksCompletedAtStart) {
      pageCount = totalChunks;
    } else {
      // Tier 1: deterministic in-memory PDF text extraction via `unpdf` BEFORE rendering JPEGs or invoking AI.
      // Any page lacking usable text or failing format/balance validation is added to `tier2OnlyPages`
      // so it falls through safely to parallel Tier 2 vision/OCR — no rows are ever silently dropped.
      if (!genericTable && source.mime_type === 'application/pdf' && isTier1NativePdfEnabled()) {
        try {
          if (createHash('sha256').update(bytes).digest('hex') !== source.source_sha256) throw Error('source_checksum_mismatch');
          if (bytes.subarray(0, 5).toString('ascii') !== '%PDF-') throw Error('invalid_pdf_source');
          const pendingForTier1 = totalChunks ? windowPages() : null;
          const tier1 = await extractPdfPagesWithUnpdf({
            bytes,
            maxPages,
            password,
            pageRange,
            onlyPages: pendingForTier1,
            priorColumnMap: null,
            priorOpeningBalance: priorPageCarryover?.closingBalance ?? null,
          });
          if (tier1 && tier1.pageCount > 0) {
            if (tier1.page1Header && !statementHeaderText.trim()) {
              statementHeaderText = tier1.page1Header;
            }
            if (pageCount === 0 && pageEvidence.length === 0 && batch.length === 0) {
              if (!paidReadingStarted) {
                try {
                  const quotaCheck = await db.rpc('check_document_page_quota', {
                    p_document_id: job.document_id,
                    p_page_count: tier1.pageCount,
                  });
                  const quotaMsg = quotaCheck?.error?.message ?? '';
                  if (quotaMsg.includes('monthly_page_limit_reached') || quotaMsg.includes('ca_page_quota_reached')) {
                    throw new Error(quotaMsg.includes('ca_page_quota_reached') ? 'ca_page_quota_reached' : 'monthly_page_limit_reached');
                  }
                } catch (quotaErr) {
                  if (quotaErr instanceof Error && (quotaErr.message === 'monthly_page_limit_reached' || quotaErr.message === 'ca_page_quota_reached')) {
                    throw quotaErr;
                  }
                }
              }
              if (totalChunks === 0) {
                const prepared = await db.rpc('prepare_processing_chunks', {...lease, p_page_count: tier1.pageCount});
                if (prepared.error) throw Error('checkpoint_setup_pending');
                win = await loadWindow();
                chunks = win.pending; totalChunks = win.total;
                chunkByPage = new Map(chunks.map(c => [c.page_start, c]));
                telemetryTotalPages = totalChunks;
              }
              if (totalChunks !== tier1.pageCount ||
                  chunks.some(c => !c.id || c.page_start !== c.chunk_index + 1 || c.page_end !== c.page_start)) {
                throw Error('page_checkpoint_incomplete');
              }
              pageCount = tier1.pageCount;
            }
            const fallbackPages = new Set<number>();
            const sortedPageNums = [...tier1.pages.keys()].sort((a, b) => a - b);
            for (const pNum of sortedPageNums) {
              const chunk = chunkByPage.get(pNum);
              if (!chunk || chunk.status === 'completed') continue;
              const result = tier1.pages.get(pNum)!;
              if (result.tier2Required || !result.extracted) {
                fallbackPages.add(pNum);
                continue;
              }
              if (!hasBudget() || pagesPreparedOrExtracted >= maxPagesPerInvocation) {
                return await yieldJob();
              }
              const binding = {
                workspaceId: job.workspace_id,
                documentId: job.document_id,
                jobId: job.id,
                sha256: source.source_sha256,
                model: provider.model,
                page: pNum,
                pageCount: tier1.pageCount,
              };
              const checkpoint = sealPageCheckpoint(
                binding as any,
                pNum === 1 ? attachStatementHeader(result.extracted, statementHeaderText) : result.extracted,
              );
              completedCount++;
              try {
                await persistChunk(
                  chunk,
                  {
                    status: 'completed',
                    attempts: chunk.attempts + 1,
                    progress: 100,
                    completed_at: new Date().toISOString(),
                    checkpoint,
                    error_code: null,
                    error_message: null,
                  },
                  nextProgress(tier1.pageCount),
                );
              } catch (writeFailure) {
                completedCount--;
                throw writeFailure;
              }
              latestProgress = Math.max(latestProgress, nextProgress(tier1.pageCount));
              chunk.status = 'completed';
              chunk.checkpoint = checkpoint;
              pagesPreparedOrExtracted++;
              aggregate({pageNumber: pNum, pageCount: tier1.pageCount, text: result.rawText}, result.extracted as any);
            }
            tier2OnlyPages = fallbackPages;
            await heartbeatLease();
          }
        } catch (tier1Err) {
          // Rethrow password/quota/checksum/lease errors; fall back seamlessly to Tier 2 for anything else.
          if (tier1Err instanceof Error && (
            tier1Err.name === 'PasswordException' ||
            ['source_checksum_mismatch', 'invalid_pdf_source', 'monthly_page_limit_reached', 'ca_page_quota_reached',
             'checkpoint_setup_pending', 'page_checkpoint_incomplete', 'processing_lease_lost', 'checkpoint_schema_or_data_error',
             'checkpoint_write_deferred'].includes(tier1Err.message)
          )) {
            throw tier1Err;
          }
          console.warn('tier1_unpdf_fallback', {jobId: job.id, message: tier1Err instanceof Error ? tier1Err.message : String(tier1Err)});
          tier2OnlyPages = null;
        }
      }
      const skipTier2Render = tier2OnlyPages !== null && tier2OnlyPages.size === 0;
      if (!skipTier2Render) {
      const tier2TargetPages = tier2OnlyPages !== null ? tier2OnlyPages : (totalChunks ? windowPages() : null);
      const readPagesForTier2 = async () => {
        if (genericTable) {
          if (createHash('sha256').update(bytes).digest('hex') !== source.source_sha256) throw Error('source_checksum_mismatch');
          const activeTableReader = tableReader ?? await import('./native-import');
          const {gridPages} = await import('./grid-pages.mjs');
          return gridPages(await activeTableReader.decodeStatementGrid(bytes, source.original_filename, source.mime_type, deadline), maxPages);
        }
        if (source.mime_type === 'application/pdf') return readStatementPdf(bytes, manifest, maxPages, password, page => totalChunks > 0 && !windowPages().has(page), pageRange, tier2TargetPages);
        return [await readStatementImage(bytes, manifest, source.mime_type)];
      };
      for await (const page of await readPagesForTier2()) {
        if (page.pageNumber === 1 && 'text' in page && typeof page.text === 'string' && page.text.trim()) {
          // Keep only period/account metadata header lines; capture column-header layout separately without any transaction rows.
          const headerLines: string[] = [];
          for (const rawLine of page.text.split(/\r?\n/)) {
            const line = rawLine.trim();
            if (!line) continue;
            if (/\b(?:particulars|narration|description|withdrawal|deposit|debit|credit)\b.*\bbalance\b/i.test(line)) {
              if (!page1ColumnLayoutHint && !/\d+\.\d{2}/.test(line)) {
                const cols = line.split(/\s{2,}|\t|\|/).map((s) => s.trim()).filter(Boolean);
                if (cols.length >= 3) {
                  page1ColumnLayoutHint = formatColumnLayoutHintText(cols);
                }
              }
              break;
            }
            if (/^\d{1,2}[-/.](?:\d{1,2}|[A-Za-z]{3})[-/.]\d{2,4}\b/.test(line) && /\d+\.\d{2}/.test(line)) break;
            headerLines.push(line);
            if (headerLines.join('\n').length >= 800) break;
          }
          const extractedHeader = headerLines.join('\n').slice(0, 800);
          if (extractedHeader.trim()) statementHeaderText = extractedHeader;
        }
        if (pageCount === 0 && pageEvidence.length === 0 && batch.length === 0) {
          if (!paidReadingStarted) {
            try {
              const quotaCheck = await db.rpc('check_document_page_quota', {
                p_document_id: job.document_id,
                p_page_count: page.pageCount,
              });
              const quotaMsg = quotaCheck?.error?.message ?? '';
              if (quotaMsg.includes('monthly_page_limit_reached') || quotaMsg.includes('ca_page_quota_reached')) {
                throw new Error(quotaMsg.includes('ca_page_quota_reached') ? 'ca_page_quota_reached' : 'monthly_page_limit_reached');
              }
            } catch (quotaErr) {
              if (quotaErr instanceof Error && (quotaErr.message === 'monthly_page_limit_reached' || quotaErr.message === 'ca_page_quota_reached')) {
                throw quotaErr;
              }
            }
          }
          if (totalChunks === 0) {
            const prepared = await db.rpc('prepare_processing_chunks',{...lease,p_page_count:page.pageCount});
            if (prepared.error) throw Error('checkpoint_setup_pending');
            win = await loadWindow();
            chunks = win.pending; totalChunks = win.total;
            chunkByPage = new Map(chunks.map(c=>[c.page_start,c]));
            telemetryTotalPages = totalChunks;
          }
          // The window must belong to a plan of exactly this many pages; the full per-page
          // verification (assertPagePlan over every sealed checkpoint) runs once before finalizing.
          if (totalChunks !== page.pageCount ||
              chunks.some(c=>!c.id || c.page_start!==c.chunk_index+1 || c.page_end!==c.page_start)) {
            throw Error('page_checkpoint_incomplete');
          }
          const staleLockCutoff = Date.now() - 30_000;
          const isStaleProcessing = (c: Chunk) =>
            c.status === 'processing' && (!c.started_at || !Number.isFinite(Date.parse(c.started_at)) || Date.parse(c.started_at) < staleLockCutoff);
          for (const pending of chunks.filter(c=>isStaleProcessing(c)||c.status==='failed'||c.status==='retrying')) {
            await persistChunk(pending,{status:'queued',progress:0,checkpoint:null,completed_at:null},job.progress);
            pending.status='queued';
          }
          pageCount = page.pageCount;
        }
        if (page.pageCount !== pageCount) throw Error('page_checkpoint_incomplete');
        const chunk = chunkByPage.get(page.pageNumber);
        if (!chunk) {
          // Beyond this delivery's window of pending pages: stop here, the next delivery continues.
          if (totalChunks - win.done > chunks.length && page.pageNumber > (chunks.at(-1)?.page_start ?? 0)) {
            { const outcome = await flush(); if (outcome) return outcome; }
            break;
          }
          // A sealed page (page 1 is always yielded for its header text): the pre-loop read already
          // took its layout hint and carryover, so there is nothing to extract.
          continue;
        }
        const binding = {workspaceId:job.workspace_id,documentId:job.document_id,jobId:job.id,
          sha256:source.source_sha256,model:provider.model,page:page.pageNumber,pageCount:page.pageCount};
        if (chunk.status === 'completed') {
          const nextIsPending = page.pageNumber < page.pageCount && chunkByPage.has(page.pageNumber + 1);
          if (page.pageNumber === 1 || nextIsPending) {
            const saved = openPageCheckpoint(binding, await ensureCheckpoint(chunk));
            if (page.pageNumber === 1) {
              restoreStatementHeader(saved);
              const visionLayoutHint = formatColumnLayoutHintText((saved as { columnLayout?: unknown }).columnLayout);
              if (visionLayoutHint) page1ColumnLayoutHint = visionLayoutHint;
            }
            const lastBalRow = [...saved.rows].reverse().find((r: unknown[]) => r[3] !== null && r[3] !== undefined);
            priorPageCarryover = {
              pageNumber: page.pageNumber,
              closingBalance: (lastBalRow?.[3] as string | null) ?? saved.closingBalance ?? null,
              columnLayoutHint: page1ColumnLayoutHint,
              trailingNarration: '',
            };
          }
          continue;
        }
        if (batch.length === 0 && (!hasBudget() || pagesPreparedOrExtracted >= maxPagesPerInvocation)) {
          return await yieldJob();
        }
        batch.push({page,chunk,binding});
        pagesPreparedOrExtracted++;
        // Extract Page 1 before batching Pages 2..N so its column-header layout (without rows) guides continuation pages.
        if ((page.pageNumber === 1 && page.pageCount > 1) || batch.length >= poolSize || pagesPreparedOrExtracted >= maxPagesPerInvocation) {
          const outcome = await flush();
          if (outcome) return outcome;
          if ((!hasBudget() || pagesPreparedOrExtracted >= maxPagesPerInvocation) && page.pageNumber < page.pageCount) {
            return await yieldJob();
          }
        }
      }
      { const outcome = await flush(); if (outcome) return outcome; }
      }
    }
    // Cheap status check first: saved ciphertext is read in full only once, when every page is sealed.
    if ((await countChunks('completed')) < totalChunks) {
      return await yieldJob();
    }
    const durableChunks=await loadChunks(true);
    if (deadline.aborted) return await yieldJob();
    assertPagePlan(pageCount,durableChunks as Array<Chunk & {checkpoint:unknown}>,true);
    rows.length = 0;
    currencies.clear();
    openingBalanceLabels.length = 0;
    closingBalanceLabels.length = 0;
    broughtForwardLabels.length = 0;
    pageEvidence.length = 0;
    firstPage = undefined;
    lastPage = undefined;
    for(const chunk of durableChunks){
      const binding={workspaceId:job.workspace_id,documentId:job.document_id,jobId:job.id,
        sha256:source.source_sha256,model:provider.model,page:chunk.page_start,pageCount};
      const saved=openPageCheckpoint(binding,chunk.checkpoint);
      firstPage??=saved;lastPage=saved;
      if (chunk.page_start === 1) restoreStatementHeader(saved);
      if (chunk.page_start === 1 && !page1ColumnLayoutHint) {
        const visionLayoutHint = formatColumnLayoutHintText((saved as { columnLayout?: unknown }).columnLayout);
        if (visionLayoutHint) page1ColumnLayoutHint = visionLayoutHint;
      }
      if (saved.currency) currencies.add(saved.currency);
      if (saved.openingBalance !== null) openingBalanceLabels.push(saved.openingBalance);
      if (saved.broughtForwardBalance != null) broughtForwardLabels.push(saved.broughtForwardBalance);
      if (saved.closingBalance !== null) closingBalanceLabels.push(saved.closingBalance);
      for (const [index, [date, description, signed, balance]] of saved.rows.entries()) {
        rows.push({
          date,
          description: description?.trim() ? description : null,
          amount: signed?.replace(/^-/, '') ?? null,
          direction: signed == null ? null : signed.startsWith('-') ? 'debit' : 'credit',
          balance,
          page: chunk.page_start,
          pageRow: index + 1,
          currency: saved.currency,
        });
      }
      if (rows.length > transactionLimit) throw Error('transaction_limit_exceeded');
      pageEvidence.push({
        number: chunk.page_start,
        count: pageCount,
        rowCount: saved.rows.length,
        coverage: saved.coverage,
        digest: createHash('sha256').update(JSON.stringify(saved)).digest('hex'),
      });
    }
    rows.sort((a, b) => (a.page - b.page) || (a.pageRow - b.pageRow));
    assertPageCoverage(pageCount,pageEvidence,rows);
    // The atomic ledger write is ~1 RPC per 500 rows. Start it only when it fits
    // before the deadline; otherwise hand over so the next delivery has a full window.
    // Capped so a very large statement can still start on a fresh invocation.
    const finalizeReserveMs = Math.min(jobDeadlineMs - 40_000, (PROCESSING_CONFIG.finalizeBaseReserveMs ?? 25_000)
      + Math.ceil(rows.length / 500) * (PROCESSING_CONFIG.finalizeReservePer500RowsMs ?? 5_000));
    if (jobDeadlineMs - (Date.now() - startedAt) < finalizeReserveMs) return await yieldJob();
    // Optional model work (summary, description cues) must leave the ledger write its reserve:
    // summary may take one provider timeout (60 s) and description cues 15 s.
    const optionalWorkCutoffMs = jobDeadlineMs - finalizeReserveMs - 75_000;
    if (!rows.length) throw Error('no_transactions_detected', {cause:pageCount});
    let currency = currencies.size === 1 && (!genericTable || rows.every(row=>row.currency!==null)) ? [...currencies][0] : null;
    // Store the model's source balance labels, even for a non-reconciling
    // ledger. Reconciliation happens only on read after the statement is saved.
    let summaryOrder:'asc'|'desc'|null=null;
    let statementLabels: Omit<
      ReturnType<typeof collectModelStatementLabels>,
      'opening_balance_check' | 'closing_balance_check' | 'net_change_check'
    > & {
      opening_balance_check?: 'matched' | 'ambiguous' | 'unavailable' | 'unverifiable' | 'mismatch';
      closing_balance_check?: 'matched' | 'ambiguous' | 'unavailable' | 'unverifiable' | 'mismatch';
      net_change_check?: 'matched' | 'unavailable' | 'mismatch';
    } = collectModelStatementLabels(openingBalanceLabels,closingBalanceLabels,broughtForwardLabels);
    // Existing atomic SQL finalizer has a verified upper bound; fail explicitly rather than truncate.
    if (rows.length>transactionLimit) throw Error('transaction_limit_exceeded');
    // Optional, bounded model summary. Never put a new provider failure on the
    // critical path: retain the original page labels on timeout or malformed output.
    if(!genericTable&&firstPage&&lastPage&&typeof provider.resolveStatementSummary==='function'&&Date.now()-startedAt<optionalWorkCutoffMs){
      try{
        const summary=await provider.resolveStatementSummary({pageCount,firstPage,lastPage,firstRows:rows.slice(0,5),lastRows:rows.slice(-5)},deadline);
        // Preserve explicit model labels on abstention; never overwrite ledger rows.
        if(summary.openingBalance!==null)statementLabels={...statementLabels,opening_balance:summary.openingBalance,opening_balance_source:'statement_summary_model',opening_balance_check:'unverifiable'};
        if(summary.closingBalance!==null)statementLabels={...statementLabels,closing_balance:summary.closingBalance,closing_balance_source:'statement_summary_model',closing_balance_check:'unverifiable'};
        if(currencies.size===0&&summary.currency)currency=summary.currency;
        summaryOrder=summary.order;
      }catch{/* Optional summary failure cannot reject the extracted transactions. */}
    }
    // Merchant descriptions and category suggestions are optional AI. They run after the ledger is
    // written and the job is completed (afterLedgerCompleted), never on the finalize path.
    const labels = new Map<number, string>();
    // O(N) reconciliation-guided deduplication, anti-bleed scrubbing & balance verification
    const reconciliationInput = rows.map((row) => ({
      ...row,
      page_number: row.page,
      transaction_date: row.date,
      running_balance: row.balance,
    }));
    let dedupedResult = reconcileStatementDeduplication({
      rows: reconciliationInput,
      headerText: statementHeaderText,
      openingBalance: statementLabels.opening_balance ?? null,
      closingBalance: statementLabels.closing_balance ?? null,
    });
    let reconciledResult = reconcileAndAuditStatementRows({
      rows: dedupedResult.rows,
      headerText: statementHeaderText,
      openingBalance: statementLabels.opening_balance ?? null,
      closingBalance: statementLabels.closing_balance ?? null,
    });

    // Targeted Single-Page Vision Escalation: when math reconciliation isolates a balance mismatch
    // to specific pages, re-extract ONLY those mismatching pages with higher-accuracy vision/OCR
    // within the existing 38s chunk wall-clock budget.
    if (
      !genericTable &&
      source.mime_type === 'application/pdf' &&
      !reconciledResult.audit.reconciled &&
      reconciledResult.audit.rowBalanceMismatches.length > 0 &&
      hasBudget()
    ) {
      const mismatchSeqs = new Set(reconciledResult.audit.rowBalanceMismatches);
      const mismatchPages = [
        ...new Set(
          dedupedResult.rows
            .map((r, idx) => ({
              seq: (r as {statement_sequence?: number}).statement_sequence ?? idx + 1,
              page: Number(r.page ?? r.page_number ?? 1),
            }))
            .filter((item) => mismatchSeqs.has(item.seq))
            .map((item) => item.page)
            .filter((p) => Number.isSafeInteger(p) && p >= 1 && p <= pageCount),
        ),
      ].slice(0, 3);

      if (mismatchPages.length > 0) {
        try {
          const renderedMap = await renderPdfPagesByNumber(bytes, manifest, mismatchPages, password);
          for (const targetPage of mismatchPages) {
            if (!hasBudget()) break;
            const rendered = renderedMap.get(targetPage);
            const targetChunk = durableChunks[targetPage - 1];
            if (!rendered || !targetChunk) continue;
            try {
              const detailImages = await renderPageDetailViews(rendered.jpeg);
              const escalateSignal = AbortSignal.any([deadline, AbortSignal.timeout(20_000)]);
              const escalated = await provider.extractPage(rendered.jpeg, escalateSignal, '', {
                detailImages,
                statementHeader: statementHeaderText,
                columnLayoutHint: targetPage > 1 ? page1ColumnLayoutHint : '',
                pageNumber: targetPage,
                pageCount,
                enableThinking: true,
                forceVisionOcr: true,
                discrepancyHint:
                  'Math reconciliation detected a running-balance mismatch on this page. Re-read every digit, sign, and DR/CR marker directly from the page image.',
                onUsage: recordVisionNeurons,
              });
              const candidateRows = [
                ...rows.filter((r) => r.page !== targetPage),
                ...escalated.rows.map(([date, description, signed, balance], index) => ({
                  date,
                  description: description?.trim() ? description : null,
                  amount: signed?.replace(/^-/, '') ?? null,
                  direction: (signed == null ? null : signed.startsWith('-') ? 'debit' : 'credit') as 'debit' | 'credit' | null,
                  balance,
                  page: targetPage,
                  pageRow: index + 1,
                  currency: escalated.currency,
                })),
              ].sort((a, b) => (a.page - b.page) || (a.pageRow - b.pageRow));

              const nextDeduped = reconcileStatementDeduplication({
                rows: candidateRows.map((row) => ({
                  ...row,
                  page_number: row.page,
                  transaction_date: row.date,
                  running_balance: row.balance,
                })),
                headerText: statementHeaderText,
                openingBalance: statementLabels.opening_balance ?? null,
                closingBalance: statementLabels.closing_balance ?? null,
              });
              const nextReconciled = reconcileAndAuditStatementRows({
                rows: nextDeduped.rows,
                headerText: statementHeaderText,
                openingBalance: statementLabels.opening_balance ?? null,
                closingBalance: statementLabels.closing_balance ?? null,
              });

              const improved =
                nextReconciled.audit.reconciled ||
                nextReconciled.audit.rowBalanceMismatches.length < reconciledResult.audit.rowBalanceMismatches.length;

              if (improved && nextReconciled.rows.length > 0) {
                rows.length = 0;
                rows.push(...candidateRows);
                dedupedResult = nextDeduped;
                reconciledResult = nextReconciled;
                const binding = {
                  workspaceId: job.workspace_id,
                  documentId: job.document_id,
                  jobId: job.id,
                  sha256: source.source_sha256,
                  model: provider.model,
                  page: targetPage,
                  pageCount,
                };
                const escalatedCheckpoint = sealPageCheckpoint(binding as any,
                  targetPage === 1 ? attachStatementHeader(escalated, statementHeaderText) : escalated);
                await persistChunk(
                  targetChunk,
                  {
                    status: 'completed',
                    progress: 100,
                    completed_at: new Date().toISOString(),
                    checkpoint: escalatedCheckpoint,
                    error_code: null,
                    error_message: null,
                  },
                  Math.max(latestProgress, 60),
                ).catch(() => undefined);
                if (reconciledResult.audit.reconciled) break;
              }
            } catch {
              /* Keep existing page extraction if targeted escalation fails or times out. */
            }
          }
        } catch {
          /* Keep existing extraction if PDF re-render fails. */
        }
      }
    }
    if (!reconciledResult.rows.length) throw Error('no_transactions_detected', {cause: pageCount});
    const perPageRowCounter = new Map<number, number>();
    const finalizedSourceRows = reconciledResult.rows.map((r) => {
      const pg = Number(r.page ?? r.page_number ?? 1);
      const nextPageRow = (perPageRowCounter.get(pg) ?? 0) + 1;
      perPageRowCounter.set(pg, nextPageRow);
      const desc = (r.description ?? null) as string | null;
      return {
        date: (r.transaction_date ?? null) as string | null,
        description: desc,
        amount: (r.amount ?? null) as string | null,
        direction: (r.direction === 'credit' || r.direction === 'debit' ? r.direction : null) as 'debit' | 'credit' | null,
        balance: (r.running_balance ?? null) as string | null,
        bank_reference: extractDistinctBankReference(desc, (r as { bank_reference?: string | null }).bank_reference ?? null),
        page: pg,
        pageRow: nextPageRow,
        currency: r.currency ?? currency,
        review_required: typeof (r as { review_required?: unknown }).review_required === 'boolean' ? Boolean((r as { review_required?: unknown }).review_required) : undefined,
      };
    }).sort((a, b) => (a.page - b.page) || (a.pageRow - b.pageRow));
    if (reconciledResult.audit.reconciled) {
      statementLabels = {
        ...statementLabels,
        opening_balance_check: 'matched',
        closing_balance_check: 'matched',
        net_change_check: 'matched',
        mathematically_complete: true,
        suppress_review_items: true,
        missing_balance_delta: null,
      } as typeof statementLabels & {
        mathematically_complete: boolean;
        suppress_review_items: boolean;
        missing_balance_delta: string | null;
      };
    } else if (reconciledResult.audit.missingBalanceDelta) {
      statementLabels = {
        ...statementLabels,
        missing_balance_delta: reconciledResult.audit.missingBalanceDelta,
      } as typeof statementLabels & { missing_balance_delta: string };
    }

    // Tier 1 synchronous deterministic naming, directional labeling & categorization
    const {tier1Results, validCategoryIds} = await tier1ForRows(finalizedSourceRows.map((r) => ({
      description: r.description, direction: r.direction, amount: r.amount, date: r.date,
    })));

    const safeCurrency = normalizeCurrencyCode(currency);
    const safeOpeningBalance = sanitizeSignedDecimalString(statementLabels.opening_balance);
    const safeClosingBalance = sanitizeSignedDecimalString(statementLabels.closing_balance);
    const safeFinancialLabels = {
      ...statementLabels,
      opening_balance: safeOpeningBalance,
      closing_balance: safeClosingBalance,
      ...(safeOpeningBalance === null ? { opening_balance_source: null } : {}),
      ...(safeClosingBalance === null ? { closing_balance_source: null } : {}),
    };

    const pRowsPayload = finalizedSourceRows.map((row, index) => {
      const t1 = tier1Results[index];
      const fallbackLabel = labels.get(index) ?? null;
      const statementSeq = index + 1;
      const rowFingerprint = createHash('sha256')
        .update(
          `${source.source_sha256}:${row.page}:${row.pageRow}`,
        )
        .digest('hex')
        .slice(0, 32);
      return sanitizeTransactionInsertRow(
        {
          date: row.date,
          description: row.description,
          amount: row.amount,
          direction: row.direction,
          balance: row.balance,
          bank_reference: row.bank_reference || extractDistinctBankReference(row.description) || null,
          statement_sequence: statementSeq,
          row_fingerprint: rowFingerprint,
          page: row.page,
          pageRow: row.pageRow,
          currency: row.currency,
          label: t1?.transactionLabel || fallbackLabel || null,
          merchant_name: t1?.merchantName ?? null,
          merchant_name_source: t1 ? (t1.categorySource === 'rule' ? 'workspace_rule' : 'deterministic') : null,
          payment_rail: t1?.paymentRail ?? null,
          category_id: t1?.categoryId ?? null,
          category_source: t1?.categorySource ?? null,
          category_confidence: t1?.categoryConfidence ?? null,
          category_review_required: t1?.categoryReviewRequired,
          category_rationale: t1?.categoryRationale ?? null,
          review_required: row.review_required,
        },
        { validCategoryIds },
      );
    });

    // One transaction saves every row, checks the saved count and completes the job together, so a
    // statement is never shown as completed with a partial ledger. The function carries its own
    // statement_timeout (120s); the default client gives up after 30s, so allow 125s.
    const finalized = await createServiceAdmin(deadline, 125_000).rpc('finalize_cloudflare_statement_checkpoints', {
      ...lease, p_source_sha256: source.source_sha256, p_page_count: pageCount,
      p_rows: pRowsPayload,
      p_financial: {
        currency: safeCurrency, source_unit:genericTable?'grid_chunk':'page', verification:'model_extracted', model:provider.model.replace(/^@/, ''),
        ...safeFinancialLabels,
        ...(summaryOrder?{statement_order:summaryOrder}:{}),
      },
    });
    if (finalized.error || typeof finalized.data !== 'number' || finalized.data < 0) {
      throwLedgerWriteFailure('finalize_cloudflare', finalized, pRowsPayload.length);
    }
    // From here the ledger is verified and the job is completed. Optional AI cannot change that.
    await afterLedgerCompleted({
      filename: source.original_filename, headerText: statementHeaderText, currency: safeCurrency,
      narrations: finalizedSourceRows.slice(0, 15).map((r) => r.description ?? '').filter(Boolean),
    });
    return 'completed';
  } catch (failure) {
    const error = failure instanceof Error ? failure : null;
    if (error instanceof InputRequired || error?.name === 'PasswordException' ||
        error?.message === 'processing_password_needs_resubmission') {
      const passwordCode = error instanceof InputRequired ? error.code :
        error && 'code' in error && error.code === 2 ? 'invalid_password' : 'password_required';
      const changed = await update('awaiting_input', 'awaiting_input', 5, passwordCode, 'Enter the correct PDF password to continue.');
      return changed ? 'terminal' : 'deferred';
    }
    // Another delivery now owns the job: do not touch it, the queue will sort it out.
    if (error?.message === 'processing_lease_lost') return 'deferred';
    // The page was read but could not be saved after retries: requeue, never fail a paid job.
    if (error?.message === 'checkpoint_write_deferred') {
      try {
        const requeued = await createServiceAdmin(AbortSignal.timeout(8000)).rpc('yield_processing_job',lease);
        return requeued.error ? 'deferred' : 'continued';
      } catch { return 'deferred'; }
    }
    if (error?.message === 'source_checksum_mismatch' || error?.message === 'invalid_pdf_source') {
      const code = error.message === 'invalid_pdf_source' ? 'invalid_pdf_source' : 'source_checksum_mismatch';
      const changed = await update('failed', 'failed', 5, code,
        code === 'invalid_pdf_source'
          ? 'This file is not a valid PDF statement. Upload a new copy.'
          : 'The stored source could not be verified. Upload a new copy.');
      return changed ? 'terminal' : 'deferred';
    }
    if (!paidReadingStarted && job.attempts < 5 &&
        ['source_lookup_unavailable', 'source_download_unavailable','statement_notice_lookup_unavailable'].includes(error?.message ?? '')) {
      await update('queued', 'retrying', 5, 'processing_retry', 'The source is temporarily unavailable. Processing will retry.');
      return 'deferred';
    }

    const nativeReview = error?.message && [
      'ambiguous_amount_format','ambiguous_date_locale','ambiguous_date_order','inconsistent_date_order',
      'amount_direction_requires_review','local_currency_review_required','contradictory_amount_currency',
      'transaction_limit_exceeded','native_transaction_requires_review','native_statement_needs_review',
    ].includes(error.message) ? error.message : null;
    const missingRows = error?.message === 'possible_missing_transaction_rows';
    const completenessReview = ['region_ownership_unverified','page_checkpoint_incomplete','page_coverage_unverified','page_row_count_disagreement'].includes(error?.message ?? '');
    const unreadable = error?.message === 'unreadable_transaction_fields';
    const empty = error?.message === 'no_transactions_detected';
    const rateLimited = error?.message === 'provider_rate_limited';
    const diagnostics = new Map([
      ['output_truncated', 'The extraction response ended before the page was fully read.'],
      ['invalid_output', 'The extraction service returned an unreadable response.'],
      ['provider_timeout', 'The extraction service exceeded its response deadline. Your statement is saved for manual retry.'],
      ['worker_deadline_exceeded', 'Processing reached its execution deadline. Your statement is saved for manual retry.'],
      ['provider_cancelled', 'The extraction request was interrupted. Your statement is saved for manual retry.'],
      ['provider_unreachable', 'The extraction service could not be reached. Your statement is saved for manual retry.'],
      ['provider_access_denied', 'The extraction service rejected the request.'],
      ['provider_failed', 'The extraction service returned an error.'],
      ['provider_unavailable', 'The extraction service is temporarily unavailable.'],
      ['provider_setup_pending', 'The extraction service is temporarily unavailable.'],
      ['checkpoint_lookup_failed', 'Saved processing progress could not be read. No paid page was replayed.'],
      ['checkpoint_integrity_failed', 'Saved processing progress could not be verified. Contact support before retrying.'],
      ['checkpoint_finalizer_setup_pending', 'The upgraded ledger writer is not available. No paid extraction was started.'],
      ['checkpoint_setup_pending', 'Page recovery storage is temporarily unavailable.'],
      ['checkpoint_write_failed', 'The last page could not be confirmed as saved. Manual recovery is required.'],
      ['checkpoint_schema_or_data_error', 'The database rejected a page save. Contact support; your statement and saved pages are safe.'],
      ['checkpoint_continuation_failed', 'Processing could not safely continue. Your completed pages remain saved.'],
      ['page_checkpoint_incomplete', 'Not every source page has a verified checkpoint. No incomplete ledger was finalized.'],
      ['page_row_count_disagreement', 'An independent page count conflicts with the extracted rows. Review is required.'],
      ['region_ownership_unverified', 'Overlapping page regions disagree about transaction ownership. Review is required.'],
      ['page_coverage_unverified', 'The reader could not independently establish that an empty page contains no transactions. Review is required.'],
      ['ledger_write_failed', 'Processing could not confirm that the ledger was saved.'],
      ['ledger_row_count_mismatch', 'Saved transactions did not match the extracted pages, so the statement was not completed. Retry to rebuild it from saved pages.'],
      ['monthly_page_limit_reached', 'Your monthly page allowance is reached. Upgrade your plan to finish saving this statement.'],
      ['ca_page_quota_reached', 'Your CA workspace page allowance is reached. Upgrade or add PAYG pages to finish saving this statement.'],
      ['statement_pdf_image_unreadable', 'A PDF page contains an embedded image that could not be safely decoded. Review the original statement before retrying.'],
    ]);
    const diagnostic = diagnostics.get(error?.message ?? '');
    if (diagnostic) {
      console.warn('statement_processing_diagnostic', {
        code: error?.message,
        page: visionPage,
        reason: error?.message === 'invalid_output' ? error.cause : undefined,
      });
    } else {
      console.error('statement_processing_unmapped_error', {
        jobId: job.id,
        mimeType: sourceMimeType,
        page: visionPage,
        message: error?.message ?? String(failure),
        stack: error?.stack,
      });
    }
    const changed = await update('failed', missingRows || unreadable || completenessReview || nativeReview || error?.message === 'statement_pdf_image_unreadable' ? 'review_required' : 'failed', paidReadingStarted ? Math.max(latestProgress,30) : 5,
      nativeReview ?? (missingRows ? 'possible_missing_transaction_rows' : unreadable ? 'unreadable_transaction_fields' : empty ? 'no_transactions_detected' : rateLimited ? 'ai_provider_http_429' : diagnostic ? error?.message ?? 'processing_failed' : 'processing_failed'),
      missingRows ? 'A page appears to contain transactions, but extraction found no rows on that page. Review the statement before relying on these results.' :
      unreadable ? 'The model could not read a required transaction field.' :
        empty ? `Gemma 4 returned no transaction rows after reading ${typeof error?.cause === 'number' ? error.cause : 'all'} page(s).` :
        rateLimited ? 'Gemma 4 is temporarily rate limited. Your statement is saved for manual retry.' :
        nativeReview ? 'Review the source format or confirm its interpretation before retrying.' :
          error?.message === 'ledger_write_failed' && latestDbErrorMessage
            ? latestDbErrorMessage
            : diagnostic ?? 'Processing stopped. Start processing to retry manually.',
      latestDbErrorDetail ?? (diagnostic ? {code: error?.message ?? 'processing_failed', page: visionPage} : null));
    return changed ? 'terminal' : 'deferred';
  }
}
