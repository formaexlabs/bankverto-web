import { createHash } from 'node:crypto';
import {processingReadiness} from '@/lib/processing-readiness';
import {isStructuredFinancialMime,isGenericTableMime,isVisualStatementMime} from '@/lib/statement-processing-formats';
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isRecoverableAIProviderError,isLegacyLayoutProviderError } from "@/lib/processing-errors";
import { processingTopic } from "@/lib/processing-priority";
import {STATEMENT_CURRENCIES} from '@/lib/statement-currencies';
import {STATEMENT_LANGUAGES} from '@/lib/statement-languages';
import {readBoundedRequestBody, RequestBodyTooLarge} from '@/lib/request-body';

const PROCESSING_REQUEST_MAX_BYTES = 4096;

export async function POST(req: Request) {
  const startedAt = Date.now();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body;
  try {
    const raw = await readBoundedRequestBody(req, PROCESSING_REQUEST_MAX_BYTES);
    body = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(raw));
  } catch (error) {
    if (error instanceof RequestBodyTooLarge) {
      return NextResponse.json({error:'Processing request is too large.'}, {status:413});
    }
    body = null;
  }
  const jobId = body?.jobId;
  const validJobId = typeof jobId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId);
  const password = body?.password;
  const hasPageRange = body?.pageStart !== undefined || body?.pageEnd !== undefined;
  let validatedPageRange: { start: number; end: number } | null = null;
  if (hasPageRange) {
    if (
      !Number.isSafeInteger(body?.pageStart) ||
      !Number.isSafeInteger(body?.pageEnd) ||
      body.pageStart < 1 ||
      body.pageEnd < body.pageStart ||
      body.pageEnd > 500
    ) {
      return NextResponse.json({ error: 'Invalid PDF page range.' }, { status: 400 });
    }
    validatedPageRange = { start: Number(body.pageStart), end: Number(body.pageEnd) };
  }
  const decimalSeparator=body?.decimal_separator;
  const statementLocale=body?.statement_locale;
  const amountConvention=body?.amount_convention;
  const statementDateOrder=body?.statement_date_order;
  const statementCurrency=body?.statement_currency;
  if (!validJobId) return NextResponse.json({ error: "Valid jobId is required" }, { status: 400 });
  if (password !== undefined && typeof password !== "string") return NextResponse.json({ error: "password must be a string" }, { status: 400 });
  if (typeof password === "string" && password.length > 512) return NextResponse.json({ error: "password is too long" }, { status: 400 });
  if(decimalSeparator!==undefined&&!['.',','].includes(decimalSeparator))return NextResponse.json({error:'Choose a dot or comma decimal separator.'},{status:400});
  if(statementLocale!==undefined&&(typeof statementLocale!=='string'||!STATEMENT_LANGUAGES.includes(statementLocale)))return NextResponse.json({error:'Choose a supported statement language.'},{status:400});
  if(amountConvention!==undefined&&!['positive_credit','positive_debit'].includes(amountConvention))return NextResponse.json({error:'Choose a valid amount convention.'},{status:400});
  if(statementDateOrder!==undefined&&!['DMY','MDY'].includes(statementDateOrder))return NextResponse.json({error:'Choose a valid printed date order.'},{status:400});
  if(statementCurrency!==undefined&&(typeof statementCurrency!=='string'||!STATEMENT_CURRENCIES.includes(statementCurrency)))return NextResponse.json({error:'Choose a supported statement currency.'},{status:400});
  const interpretation={...(decimalSeparator!==undefined?{decimal_separator:decimalSeparator}:{}),
    ...(statementLocale!==undefined?{statement_locale:statementLocale}:{}),
    ...(amountConvention!==undefined?{amount_convention:amountConvention}:{}),
    ...(statementDateOrder!==undefined?{statement_date_order:statementDateOrder}:{}),
    ...(statementCurrency!==undefined?{statement_currency:statementCurrency}:{})};

  const { data: job, error } = await supabase
    .from("processing_jobs")
    .select("id,document_id,status,stage,progress,workspace_id,attempts,continuations,error_code,updated_at,lease_until,worker_id,recovery_expires_at,recovery_expired_at")
    .eq("id", jobId)
    .single();

  if (error || !job) return NextResponse.json({ error: "Job not found" }, { status: 404 });

  const { data: caWorkspaces } = await supabase.rpc("get_user_ca_workspaces");
  const caWorkspace = (caWorkspaces || []).find((w: any) => w.workspace_id === job.workspace_id);
  if (caWorkspace) {
    if (caWorkspace.role !== "admin" && caWorkspace.role !== "owner") {
      const {data:ownDocument}=await supabase.from('documents').select('id').eq('id',job.document_id).eq('uploaded_by',user.id).maybeSingle();
      if(!ownDocument)return NextResponse.json({error:'Processing access denied'},{status:403});
    }
  } else {
    const { data: personal } = await supabase.from("workspaces").select("id").eq("id", job.workspace_id).eq("owner_id", user.id).eq("workspace_type", "personal").maybeSingle();
    if (!personal) return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  if (job.recovery_expired_at || (job.recovery_expires_at && Date.parse(job.recovery_expires_at)<=Date.now())) {
    return NextResponse.json({error:'The recovery window expired. Upload a new copy to process this statement.',code:'recovery_window_expired'},{status:409});
  }
  if (job.status === 'completed') {
    return NextResponse.json(
      { jobId: job.id, status: 'completed', step: 'completed', progress: 100, hasMore: false, processing: { status: 'completed', job_id: job.id }, queued: false },
      { status: 200 },
    );
  }
  const leaseExpiredOrCleared =
    !job.lease_until ||
    !Number.isFinite(Date.parse(job.lease_until)) ||
    Date.parse(job.lease_until) <= Date.now();
  const staleRunningContinuation =
    job.status === 'processing' &&
    (leaseExpiredOrCleared ||
      (typeof job.updated_at === 'string' &&
        Number.isFinite(Date.parse(job.updated_at)) &&
        Date.now() - Date.parse(job.updated_at) >= 25_000));
  if (job.status === 'processing' && !staleRunningContinuation) {
    return NextResponse.json(
      {
        jobId: job.id,
        status: 'processing',
        step: job.stage || 'processing',
        progress: typeof job.progress === 'number' ? job.progress : 5,
        hasMore: true,
        processing: { status: 'processing', job_id: job.id },
        queued: true,
      },
      { status: 200 },
    );
  }
  if (!["queued", "retrying", "failed", "paused", "awaiting_input"].includes(job.status) && !staleRunningContinuation) {
    return NextResponse.json({ error: "Job is not ready for processing" }, { status: 409 });
  }

  const partialRecovery=job.status==='failed'&&job.error_code==='partial_dates_required';
  if(partialRecovery){
    const {data:draft,error:draftError}=await supabase.from('processing_partial_drafts').select('draft,manual_dates').eq('document_id',job.document_id).maybeSingle();
    if(draftError||!draft||!Array.isArray(draft.draft?.missing_positions)||draft.draft.missing_positions.some((position:number)=>!draft.manual_dates?.[String(position)]))return NextResponse.json({error:'Complete every missing source date before resuming.',code:'partial_dates_required'},{status:409});
  }
  const legacyLayoutRecovery=job.status==='failed'&&isLegacyLayoutProviderError(job.error_code);
  const passwordRecovery=job.status==='awaiting_input'&&typeof password==='string'&&password.length>0;
  const interpretationRecovery=job.error_code==='ambiguous_amount_format'&&decimalSeparator!==undefined
    ||job.error_code==='ambiguous_date_locale'&&statementLocale!==undefined
    ||job.error_code==='amount_direction_requires_review'&&amountConvention!==undefined
    ||['ambiguous_date_order','inconsistent_date_order'].includes(job.error_code||'')&&statementDateOrder!==undefined
    ||['local_currency_review_required','contradictory_amount_currency'].includes(job.error_code||'')&&statementCurrency!==undefined;
  if(job.status==='awaiting_input'&&!passwordRecovery)return NextResponse.json({error:'Enter the PDF password to resume this statement.',code:'password_required'},{status:400});
  const quotaRetry = ['monthly_page_limit_reached', 'ca_page_quota_reached'].includes(job.error_code || '');
  if ((job.attempts || 0) >= 5 && !isRecoverableAIProviderError(job.error_code) && !passwordRecovery && !partialRecovery && !interpretationRecovery && !legacyLayoutRecovery && !quotaRetry && !staleRunningContinuation) {
    return NextResponse.json({error:"Processing retry limit reached. Contact support.",code:"max_processing_attempts"},{status:409});
  }

  const source = await supabase.from('documents').select('mime_type,uploaded_by')
    .eq('id', job.document_id).eq('workspace_id', job.workspace_id).maybeSingle();
  if (source.error || !source.data) {
    return NextResponse.json({error:'Could not verify the statement source.'},{status:503});
  }
  const mimeType = source.data.mime_type;
  const genericTable=isGenericTableMime(mimeType);
  const nativeSource=isStructuredFinancialMime(mimeType);
  if (!nativeSource && !genericTable && !isVisualStatementMime(mimeType)) {
    return NextResponse.json({error:'This statement file type is unsupported.'},{status:415});
  }
  if (validatedPageRange && mimeType === 'application/pdf') {
    try {
      const { createServiceAdmin } = await import('@/lib/supabase/service-admin');
      const admin = createServiceAdmin(AbortSignal.timeout(5000));
      const { data: existingDoc } = await admin
        .from('documents')
        .select('statement_metadata')
        .eq('id', job.document_id)
        .maybeSingle();
      const prevMeta = (existingDoc?.statement_metadata && typeof existingDoc.statement_metadata === 'object')
        ? (existingDoc.statement_metadata as Record<string, unknown>)
        : {};
      await admin
        .from('documents')
        .update({
          page_count: validatedPageRange.end - validatedPageRange.start + 1,
          statement_metadata: {
            ...prevMeta,
            page_range: validatedPageRange,
          },
        })
        .eq('id', job.document_id)
        .eq('workspace_id', job.workspace_id);
    } catch {
      // Best-effort metadata sync; upload route already recorded it when supplied.
    }
  }
  if (partialRecovery || (!nativeSource && Object.keys(interpretation).length > 0) ||
      ((nativeSource||genericTable) && password !== undefined)) {
    return NextResponse.json({error:'This recovery option is unavailable. Upload a new copy of the source statement.',code:'processing_interpretation_unavailable'},{status:422});
  }
  if (!(await processingReadiness(mimeType)).ready) {
    return NextResponse.json({error:'Statement processing is not available yet. Saved records remain available.',code:'processing_setup_pending'},{status:503});
  }
  if (!nativeSource) {
    try {
      const [{createServiceAdmin},{hasStatementVisionConsent,hasStatementGridConsent}] = await Promise.all([
        import('@/lib/supabase/service-admin'),import('@/lib/processing/vision-consent'),
      ]);
      if (!await (genericTable?hasStatementGridConsent:hasStatementVisionConsent)(createServiceAdmin(AbortSignal.timeout(8000)),job.document_id,source.data.uploaded_by)) {
        return NextResponse.json({error:genericTable?'Select the original spreadsheet again to acknowledge the current spreadsheet AI processing notice.':'Upload the original statement again to acknowledge Cloudflare document processing.',code:'processing_notice_required'},{status:409});
      }
    } catch {
      return NextResponse.json({error:'Could not verify the statement processing acknowledgment.'},{status:503});
    }
  }

  const isActiveContinuation =
    job.status === 'processing' ||
    job.status === 'retrying' ||
    (job.status === 'queued' && ((job.continuations ?? 0) > 0 || job.stage === 'continuing'));
  if (!isActiveContinuation) {
    const rate=await supabase.rpc("consume_api_quota",{p_bucket:"processing"});
    if(rate.error)return NextResponse.json({error:"Could not verify processing capacity. Please retry."},{status:503});
    if(rate.data!==true)return NextResponse.json({error:"Too many processing requests. Wait a minute and try again.",code:"processing_rate_limited"},{status:429});
  }

  if (mimeType === 'application/pdf' && body?.passwordRequired === true && (!password || !password.length) && job.status === 'queued') {
    const {createServiceAdmin} = await import('@/lib/supabase/service-admin');
    const admin = createServiceAdmin(AbortSignal.timeout(8000));
    await Promise.all([
      admin.from('processing_jobs').update({
        status: 'awaiting_input',
        stage: 'awaiting_input',
        progress: 5,
        error_code: 'password_required',
        error_message: 'Enter the PDF password to continue.',
      }).eq('id', job.id).eq('status', 'queued'),
      admin.from('documents').update({
        status: 'awaiting_input',
        password_required: true,
        error_code: 'password_required',
        error_message: 'Enter the PDF password to continue.',
      }).eq('id', job.document_id).eq('workspace_id', job.workspace_id),
    ]).catch(() => undefined);
    return NextResponse.json(
      { jobId: job.id, processing: { status: 'awaiting_input', job_id: job.id }, code: 'password_required', queued: false },
      { status: 200 },
    );
  }

  if (staleRunningContinuation) {
    try {
      const { createServiceAdmin } = await import('@/lib/supabase/service-admin');
      const nowIso = new Date().toISOString();
      const cutoffIso = new Date(Date.now() - 25_000).toISOString();
      await createServiceAdmin(AbortSignal.timeout(8000))
        .from('processing_jobs')
        .update({ status: 'queued', stage: 'continuing', worker_id: null, lease_until: null, updated_at: nowIso })
        .eq('id', job.id)
        .eq('status', 'processing')
        .or(`lease_until.is.null,lease_until.lte.${nowIso},updated_at.lt.${cutoffIso}`);
    } catch {
      return NextResponse.json({ error: 'The statement could not be queued. Your statement is saved. Try again shortly.', code: 'processing_submit_unavailable', jobId: job.id }, { status: 503 });
    }
  }

  const { data: dispatchToken, error: dispatchTokenError } = await supabase.rpc("prepare_processing_dispatch", { p_job_id: job.id });
  if (dispatchTokenError || typeof dispatchToken !== "string" || !dispatchToken) {
    // Do not write raw database error strings into infrastructure logs: they may carry source metadata.
    console.error("[processing-dispatch] token creation failed", { code: dispatchTokenError?.code||"empty_token" });
    return NextResponse.json({ error: "Processing could not be started yet. Please try again.", code: "dispatch_token_unavailable", jobId: job.id }, { status: 503 });
  }

  if (job.status === 'retrying' && password === undefined && Object.keys(interpretation).length === 0) {
    try {
      const { createServiceAdmin } = await import('@/lib/supabase/service-admin');
      await createServiceAdmin(AbortSignal.timeout(8000))
        .from('processing_jobs')
        .update({ status: 'queued', stage: 'continuing', worker_id: null, lease_until: null, updated_at: new Date().toISOString() })
        .eq('id', job.id)
        .eq('status', 'retrying');
    } catch {
      return NextResponse.json({ error: 'The statement could not be queued. Your statement is saved. Try again shortly.', code: 'processing_submit_unavailable', jobId: job.id }, { status: 503 });
    }
  } else if (password !== undefined || Object.keys(interpretation).length > 0 || (job.status !== 'queued' && !staleRunningContinuation)) {
    try {
      const {decimal_separator:decimalMark,...nativeInterpretation} = interpretation;
      const {prepareCloudflarePdfRetry} = await import('@/lib/processing/retry-input');
      const input = nativeSource && Object.keys(interpretation).length > 0
        ? 'native-options:'+JSON.stringify({decimal_mark:decimalMark,interpretation:nativeInterpretation})
        : password;
      const resumingAtLimit = passwordRecovery || interpretationRecovery || legacyLayoutRecovery || isRecoverableAIProviderError(job.error_code);
      const changed = await prepareCloudflarePdfRetry(job, dispatchToken, input, resumingAtLimit);
      if (!changed) return NextResponse.json({error:'Processing job state changed.',code:'processing_submit_failed',jobId:job.id},{status:409});
    } catch {
      return NextResponse.json({error:'The statement could not be queued. Your statement is saved. Try again shortly.',code:'processing_submit_unavailable',jobId:job.id},{status:503});
    }
  }

  // Server-computed priority only. The client cannot choose a queue or tier.
  // The same lease / Cloudflare limits still apply to both queues.
  const topic=await processingTopic(supabase,user.id,job.workspace_id,nativeSource||genericTable);
  const priority = topic.includes('priority');
  const { runCloudflarePdfJob } = await import('@/lib/processing/statement-job');
  const outcome = await runCloudflarePdfJob(
    { jobId: job.id, dispatchToken, startedAt },
    undefined,
    priority,
  );

  if (outcome === 'completed') {
    return NextResponse.json(
      {
        jobId: job.id,
        status: 'completed',
        step: 'completed',
        progress: 100,
        hasMore: false,
        processing: { status: 'completed', job_id: job.id },
        queued: false,
      },
      { status: 200 },
    );
  }

  const { data: latestJob } = await supabase
    .from('processing_jobs')
    .select('status,stage,progress,error_code,error_message')
    .eq('id', job.id)
    .maybeSingle();

  if (outcome === 'terminal' || latestJob?.status === 'completed' || ['failed', 'paused', 'awaiting_input', 'cancelled'].includes(latestJob?.status || '')) {
    const terminalStatus = latestJob?.status || 'failed';
    const isCompleted = terminalStatus === 'completed';
    return NextResponse.json(
      {
        jobId: job.id,
        status: terminalStatus,
        step: latestJob?.stage || terminalStatus,
        progress: isCompleted ? 100 : (typeof latestJob?.progress === 'number' ? latestJob.progress : 5),
        hasMore: false,
        ...(isCompleted ? {} : {
          error_code: latestJob?.error_code ?? null,
          error_message: latestJob?.error_message ?? null,
        }),
        processing: { status: terminalStatus, job_id: job.id },
        queued: false,
      },
      { status: 200 },
    );
  }

  // Best-effort background queue fallback in case the user closes the browser tab.
  try {
    const { send } = await import("@vercel/queue");
    await send(topic, { jobId: job.id, dispatchToken }, {
      idempotencyKey: `${job.id}:${job.attempts||0}:${job.updated_at}:${createHash('sha256').update(dispatchToken).digest('hex').slice(0, 16)}`,
    });
  } catch {
    // Browser-driven continuation loop continues driving slices even if queue publish is unavailable.
  }

  // Best-effort pg_net server-to-server self-chaining so 100-1,000 page PDFs keep draining
  // even if the user closes their browser tab.
  try {
    const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
    const rawVercelUrl = process.env.VERCEL_URL?.trim();
    const baseUrl = rawSiteUrl
      ? rawSiteUrl.replace(/\/+$/, '')
      : rawVercelUrl
        ? `https://${rawVercelUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`
        : '';
    const cronSecret = process.env.CRON_SECRET?.trim() || '';
    if (baseUrl && cronSecret) {
      await supabase.rpc('trigger_processing_worker', {
        p_url: `${baseUrl}/api/queues/process-priority`,
        p_secret: cronSecret,
        p_payload: { jobId: job.id, dispatchToken },
      });
    }
  } catch {
    // Non-fatal: browser continuation and @vercel/queue fallback remain active.
  }

  const nextStatus = latestJob?.status || 'processing';
  return NextResponse.json(
    {
      jobId: job.id,
      status: nextStatus,
      step: latestJob?.stage || 'extracting',
      progress: typeof latestJob?.progress === 'number' ? latestJob.progress : (typeof job.progress === 'number' ? job.progress : 5),
      hasMore: true,
      processing: { status: nextStatus, job_id: job.id },
      queued: true,
    },
    { status: 200 },
  );
}
