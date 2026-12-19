-- Phase 2: real page telemetry.
--
-- 1. processing_jobs gains explicit telemetry (lease_until already exists).
-- 2. update_processing_job maintains it on every worker write.
-- Ledger completion stays atomic in finalize_cloudflare_statement_checkpoints (20261217093757).

ALTER TABLE public.processing_jobs
  ADD COLUMN IF NOT EXISTS completed_pages integer NOT NULL DEFAULT 0 CHECK (completed_pages >= 0),
  ADD COLUMN IF NOT EXISTS total_pages integer CHECK (total_pages IS NULL OR total_pages >= 0),
  ADD COLUMN IF NOT EXISTS current_page integer CHECK (current_page IS NULL OR current_page >= 0),
  ADD COLUMN IF NOT EXISTS last_checkpoint_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_worker_heartbeat timestamptz,
  ADD COLUMN IF NOT EXISTS blocked_reason text CHECK (blocked_reason IS NULL OR length(blocked_reason) <= 80);

-- Backfill from saved checkpoints so jobs already in flight show real numbers.
UPDATE public.processing_jobs j
SET completed_pages = s.done, total_pages = s.total
FROM (
  SELECT job_id, count(*) FILTER (WHERE status = 'completed')::int AS done, count(*)::int AS total
  FROM public.processing_chunks GROUP BY job_id
) s
WHERE s.job_id = j.id AND j.status IN ('queued', 'processing') AND j.total_pages IS NULL;

CREATE OR REPLACE FUNCTION public.update_processing_job(
  p_job_id uuid,
  p_worker_id text,
  p_patch jsonb,
  p_chunk_id uuid DEFAULT NULL::uuid,
  p_chunk_patch jsonb DEFAULT NULL::jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  j public.processing_jobs%rowtype;
  n public.processing_jobs%rowtype;
  c public.processing_chunks%rowtype;
BEGIN
  SELECT * INTO j FROM public.processing_jobs WHERE id = p_job_id FOR UPDATE;
  IF j.id IS NULL OR j.status <> 'processing' OR j.worker_id IS DISTINCT FROM p_worker_id OR j.lease_until IS NULL OR j.lease_until <= now() THEN
    RETURN false;
  END IF;
  IF p_chunk_id IS NOT NULL THEN
    SELECT * INTO c FROM public.processing_chunks WHERE id = p_chunk_id AND job_id = j.id FOR UPDATE;
    IF c.id IS NULL THEN RAISE EXCEPTION 'processing_chunk_missing'; END IF;
    c := jsonb_populate_record(c, p_chunk_patch);
    UPDATE public.processing_chunks
    SET status = c.status, attempts = c.attempts, progress = c.progress, checkpoint = c.checkpoint,
        completed_at = c.completed_at, started_at = c.started_at, error_code = c.error_code,
        error_message = c.error_message, updated_at = now()
    WHERE id = p_chunk_id AND job_id = j.id;
  END IF;
  n := jsonb_populate_record(j, coalesce(p_patch, '{}'::jsonb));
  IF n.status NOT IN ('processing', 'queued', 'failed', 'awaiting_input') THEN
    RAISE EXCEPTION 'invalid_job_transition';
  END IF;
  UPDATE public.processing_jobs
  SET status = n.status,
      stage = n.stage,
      progress = n.progress,
      error_code = n.error_code,
      error_message = n.error_message,
      last_error_detail = CASE WHEN p_patch ? 'last_error_detail' THEN p_patch->'last_error_detail' ELSE j.last_error_detail END,
      started_at = n.started_at,
      updated_at = now(),
      enrichment_completed_rows = n.enrichment_completed_rows,
      enrichment_total_rows = n.enrichment_total_rows,
      total_pages = n.total_pages,
      current_page = n.current_page,
      completed_pages = CASE
        WHEN p_chunk_id IS NOT NULL THEN (SELECT count(*)::int FROM public.processing_chunks WHERE job_id = j.id AND status = 'completed')
        ELSE j.completed_pages END,
      last_checkpoint_at = CASE WHEN p_chunk_id IS NOT NULL AND c.status = 'completed' THEN now() ELSE j.last_checkpoint_at END,
      last_worker_heartbeat = now(),
      blocked_reason = CASE WHEN n.status IN ('failed', 'awaiting_input') THEN NULL ELSE left(n.blocked_reason, 80) END,
      lease_until = CASE WHEN n.status = 'processing' THEN j.lease_until ELSE NULL END,
      worker_id = CASE WHEN n.status = 'processing' THEN j.worker_id ELSE NULL END,
      input_secret_ciphertext = CASE WHEN n.status IN ('failed', 'awaiting_input') THEN NULL ELSE j.input_secret_ciphertext END,
      input_secret_nonce = CASE WHEN n.status IN ('failed', 'awaiting_input') THEN NULL ELSE j.input_secret_nonce END,
      input_secret_expires_at = CASE WHEN n.status IN ('failed', 'awaiting_input') THEN NULL ELSE j.input_secret_expires_at END
  WHERE id = j.id;
  IF n.status IN ('failed', 'awaiting_input') THEN
    UPDATE public.documents
    SET status = n.status, password_required = (n.status = 'awaiting_input'),
        error_code = n.error_code, error_message = n.error_message
    WHERE id = j.document_id;
  END IF;
  RETURN true;
END;
$function$;
