-- Forward migration: semantic error telemetry, bounded resume guard, and bulk-review lockout fix.
-- 1. Adds nullable, non-PII diagnostic columns on public.statement_semantic_dispatch.
-- 2. Adds public.finish_statement_semantic_dispatch_with_telemetry(...) while keeping the
--    existing 3-arg finish_statement_semantic_dispatch(uuid, uuid, text) signature intact.
-- 3. Adds a bounded resume_count guard (>= 5) in resume_statement_semantic_dispatch and only
--    clears stale open attempts when the dispatch lease is null or expired.
-- 4. Exposes non-PII telemetry fields in get_statement_semantic_status.
-- 5. Prevents bulk_mark_transactions_reviewed from stamping reviewed_at on uncategorized,
--    unreviewed rows, and lets semantic_eligible_rows process rows that have
--    category_id IS NULL AND category_source IS NULL AND review_status = 'unreviewed'.

ALTER TABLE public.statement_semantic_dispatch
  ADD COLUMN IF NOT EXISTS last_error_code text,
  ADD COLUMN IF NOT EXISTS last_error_stage text,
  ADD COLUMN IF NOT EXISTS last_http_status integer,
  ADD COLUMN IF NOT EXISTS last_model text,
  ADD COLUMN IF NOT EXISTS last_error_detail text,
  ADD COLUMN IF NOT EXISTS resume_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_interrupted_at timestamptz;

CREATE OR REPLACE FUNCTION public.finish_statement_semantic_dispatch_with_telemetry(
  p_document_id uuid,
  p_dispatch_id uuid,
  p_outcome text,
  p_error_code text DEFAULT NULL,
  p_error_stage text DEFAULT NULL,
  p_http_status integer DEFAULT NULL,
  p_model text DEFAULT NULL,
  p_error_detail text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  next_state text;
  v_error_code text;
  v_error_stage text;
  v_http_status integer;
  v_model text;
  v_error_detail text;
BEGIN
  PERFORM 1 FROM public.documents WHERE id = p_document_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF p_outcome IS NULL OR p_outcome NOT IN ('continue', 'complete', 'interrupted', 'consent_required', 'disabled', 'stale') THEN
    RAISE EXCEPTION 'invalid_semantic_dispatch_outcome';
  END IF;
  next_state := CASE WHEN p_outcome = 'continue' THEN 'pending' WHEN p_outcome = 'complete' THEN 'done' ELSE 'interrupted' END;
  IF p_outcome = 'complete' AND EXISTS (SELECT 1 FROM public.semantic_eligible_rows(p_document_id)) THEN
    next_state := 'pending';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.statement_semantic_ai_attempts a
    JOIN public.documents d ON d.id = a.document_id AND d.source_sha256 = a.source_sha256
    WHERE a.document_id = p_document_id AND a.completed_at IS NULL AND a.skipped_at IS NULL
  ) THEN
    next_state := 'interrupted';
  END IF;

  -- Strictly sanitize diagnostic metadata so no narration, PII, or credentials can persist.
  v_error_code := CASE
    WHEN p_error_code IS NOT NULL AND p_error_code ~ '^[A-Za-z0-9_:-]{1,64}$' THEN p_error_code
    ELSE NULL
  END;
  v_error_stage := CASE
    WHEN p_error_stage IN ('provider', 'parse', 'save', 'claim', 'consent', 'dispatch', 'unknown') THEN p_error_stage
    ELSE NULL
  END;
  v_http_status := CASE
    WHEN p_http_status IS NOT NULL AND p_http_status BETWEEN 100 AND 599 THEN p_http_status
    ELSE NULL
  END;
  v_model := CASE
    WHEN p_model IS NOT NULL AND p_model ~ '^[A-Za-z0-9@/._:-]{1,128}$' THEN p_model
    ELSE NULL
  END;
  v_error_detail := CASE
    WHEN p_error_detail IS NOT NULL AND p_error_detail ~ '^[A-Za-z0-9 _.:/=-]{1,160}$' THEN left(p_error_detail, 160)
    ELSE NULL
  END;

  UPDATE public.statement_semantic_dispatch
  SET
    state = next_state,
    dispatch_id = null,
    lease_until = null,
    updated_at = now(),
    last_error_code = CASE
      WHEN next_state = 'done' THEN NULL
      WHEN next_state = 'interrupted' THEN coalesce(v_error_code, last_error_code)
      ELSE last_error_code
    END,
    last_error_stage = CASE
      WHEN next_state = 'done' THEN NULL
      WHEN next_state = 'interrupted' THEN coalesce(v_error_stage, last_error_stage)
      ELSE last_error_stage
    END,
    last_http_status = CASE
      WHEN next_state = 'done' THEN NULL
      WHEN next_state = 'interrupted' THEN coalesce(v_http_status, last_http_status)
      ELSE last_http_status
    END,
    last_model = CASE
      WHEN next_state = 'done' THEN NULL
      WHEN next_state = 'interrupted' THEN coalesce(v_model, last_model)
      ELSE last_model
    END,
    last_error_detail = CASE
      WHEN next_state = 'done' THEN NULL
      WHEN next_state = 'interrupted' THEN coalesce(v_error_detail, last_error_detail)
      ELSE last_error_detail
    END,
    resume_count = CASE
      WHEN next_state = 'done' THEN 0
      ELSE resume_count
    END,
    last_interrupted_at = CASE
      WHEN next_state = 'done' THEN NULL
      WHEN next_state = 'interrupted' THEN now()
      ELSE last_interrupted_at
    END
  WHERE document_id = p_document_id
    AND dispatch_id = p_dispatch_id
    AND state = 'running'
    AND lease_until > clock_timestamp();

  RETURN FOUND;
END;
$function$;

REVOKE ALL ON FUNCTION public.finish_statement_semantic_dispatch_with_telemetry(uuid, uuid, text, text, text, integer, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_statement_semantic_dispatch_with_telemetry(uuid, uuid, text, text, text, integer, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.finish_statement_semantic_dispatch(
  p_document_id uuid,
  p_dispatch_id uuid,
  p_outcome text
)
RETURNS boolean
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  RETURN public.finish_statement_semantic_dispatch_with_telemetry(
    p_document_id,
    p_dispatch_id,
    p_outcome,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.finish_statement_semantic_dispatch(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_statement_semantic_dispatch(uuid, uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.resume_statement_semantic_dispatch(
  p_document_id uuid,
  p_expected_version timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  doc public.documents%rowtype;
  q public.statement_semantic_dispatch%rowtype;
BEGIN
  SELECT d.* INTO doc
  FROM public.documents d
  JOIN public.workspaces w ON w.id = d.workspace_id
  WHERE d.id = p_document_id
    AND d.uploaded_by = auth.uid()
    AND d.status = 'completed'
    AND public.is_workspace_member(d.workspace_id)
    AND (w.workspace_type = 'personal' OR (w.workspace_type = 'ca' AND public.can_access_ca_document(d.id)))
  FOR UPDATE OF d;

  IF NOT FOUND OR NOT public.statement_semantic_consent_valid(doc.id) THEN
    RETURN false;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.processing_jobs j
    WHERE j.document_id = doc.id
      AND j.workspace_id = doc.workspace_id
      AND j.status = 'completed'
      AND j.completed_at = doc.extracted_at
  ) THEN
    RETURN false;
  END IF;

  PERFORM public.assert_financial_document_unlocked(doc.id);

  SELECT * INTO q
  FROM public.statement_semantic_dispatch
  WHERE document_id = doc.id
  FOR UPDATE;

  IF NOT FOUND OR q.state <> 'interrupted' OR q.updated_at IS DISTINCT FROM p_expected_version THEN
    RETURN false;
  END IF;
  -- Guard against infinite blind retry loops on a permanently failing provider.
  IF coalesce(q.resume_count, 0) >= 5 THEN
    RETURN false;
  END IF;
  -- Do not clear open attempts while an active lease is still held.
  IF q.lease_until IS NOT NULL AND q.lease_until > clock_timestamp() THEN
    RETURN false;
  END IF;

  DELETE FROM public.statement_semantic_ai_attempts
  WHERE document_id = doc.id
    AND source_sha256 = doc.source_sha256
    AND completed_at IS NULL
    AND skipped_at IS NULL;

  UPDATE public.statement_semantic_dispatch
  SET
    state = 'pending',
    dispatch_id = NULL,
    lease_until = NULL,
    resume_count = coalesce(q.resume_count, 0) + 1,
    updated_at = clock_timestamp()
  WHERE document_id = doc.id;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.resume_statement_semantic_dispatch(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resume_statement_semantic_dispatch(uuid, timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_statement_semantic_status(p_document_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  doc public.documents%rowtype;
  q public.statement_semantic_dispatch%rowtype;
BEGIN
  SELECT d.* INTO doc
  FROM public.documents d
  JOIN public.workspaces w ON w.id = d.workspace_id
  WHERE d.id = p_document_id
    AND d.uploaded_by = auth.uid()
    AND public.is_workspace_member(d.workspace_id)
    AND (w.workspace_type = 'personal' OR (w.workspace_type = 'ca' AND public.can_access_ca_document(d.id)));

  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT * INTO q
  FROM public.statement_semantic_dispatch
  WHERE document_id = doc.id;

  IF NOT FOUND THEN RETURN NULL; END IF;

  RETURN jsonb_build_object(
    'state', q.state,
    'version', q.updated_at,
    'consented', public.statement_semantic_consent_valid(doc.id),
    'uncertain', (SELECT count(*) FROM public.statement_semantic_ai_attempts a WHERE a.document_id = doc.id AND a.source_sha256 = doc.source_sha256 AND a.completed_at IS NULL AND a.skipped_at IS NULL),
    'skipped', (SELECT count(*) FROM public.statement_semantic_ai_attempts a WHERE a.document_id = doc.id AND a.source_sha256 = doc.source_sha256 AND a.skipped_at IS NOT NULL),
    'lastErrorCode', q.last_error_code,
    'lastErrorStage', q.last_error_stage,
    'lastHttpStatus', q.last_http_status,
    'lastModel', q.last_model,
    'resumeCount', coalesce(q.resume_count, 0)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_statement_semantic_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_statement_semantic_status(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.semantic_eligible_rows(p_document_id uuid)
RETURNS TABLE(statement_sequence integer, grp text)
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  WITH d AS (
    SELECT id, workspace_id, source_sha256
    FROM public.documents
    WHERE id = p_document_id
  ),
  g AS (
    SELECT t.*, public.semantic_group_key(t.direction::text, t.merchant_name, t.merchant_raw) AS grp
    FROM public.transactions t
    JOIN d ON d.id = t.document_id AND d.workspace_id = t.workspace_id
  ),
  done AS (
    SELECT DISTINCT g.grp
    FROM g
    JOIN d ON true
    JOIN public.statement_semantic_ai_attempts a
      ON a.document_id = d.id
     AND a.source_sha256 = d.source_sha256
     AND a.statement_sequence = g.statement_sequence
  )
  SELECT g.statement_sequence, g.grp
  FROM g
  WHERE g.statement_sequence BETWEEN 1 AND 10000
    AND g.direction::text IN ('debit', 'credit')
    AND g.category_id IS NULL
    AND (
      g.reviewed_at IS NULL
      OR (g.category_source IS NULL AND coalesce(g.review_status, 'unreviewed') = 'unreviewed')
    )
    AND nullif(btrim(g.manual_description), '') IS NULL
    AND coalesce(g.merchant_name_source, '') NOT IN ('manual', 'merchant_memory', 'workspace_rule')
    AND coalesce(g.category_source, '') NOT IN ('user', 'manual', 'workspace_rule', 'merchant_memory')
    AND NOT EXISTS (SELECT 1 FROM done WHERE done.grp = g.grp)
    AND (SELECT count(*) FROM g x WHERE x.statement_sequence = g.statement_sequence) = 1
$function$;

REVOKE ALL ON FUNCTION public.semantic_eligible_rows(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.semantic_eligible_rows(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.bulk_mark_transactions_reviewed(
  p_workspace_id uuid,
  p_transaction_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_workspace_type text;
  v_owner uuid;
  v_ids uuid[];
  v_updated_ids uuid[] := '{}'::uuid[];
  v_updated_count integer := 0;
  v_failed_count integer := 0;
  v_locked_count integer := 0;
  v_tx_id uuid;
  v_row_count integer;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING errcode = '42501';
  END IF;

  IF p_workspace_id IS NULL THEN
    RAISE EXCEPTION 'invalid_workspace';
  END IF;

  SELECT workspace_type, owner_id
    INTO v_workspace_type, v_owner
  FROM public.workspaces
  WHERE id = p_workspace_id;

  IF v_workspace_type = 'personal' THEN
    IF v_owner IS DISTINCT FROM v_user AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'transaction_access_denied' USING errcode = '42501';
    END IF;
  ELSIF v_workspace_type = 'ca' THEN
    IF NOT public.is_ca_workspace_manager(p_workspace_id) AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'transaction_access_denied' USING errcode = '42501';
    END IF;
  ELSE
    RAISE EXCEPTION 'transaction_access_denied' USING errcode = '42501';
  END IF;

  SELECT coalesce(array_agg(DISTINCT id), '{}'::uuid[])
    INTO v_ids
  FROM unnest(coalesce(p_transaction_ids, '{}'::uuid[])) AS id
  WHERE id IS NOT NULL;

  IF cardinality(v_ids) = 0 THEN
    RETURN jsonb_build_object(
      'updated_count', 0,
      'failed_count', 0,
      'locked_count', 0,
      'updated_ids', '[]'::jsonb
    );
  END IF;

  IF cardinality(v_ids) > 5000 THEN
    RAISE EXCEPTION 'bulk_limit_exceeded';
  END IF;

  -- Do NOT stamp reviewed_at/reviewed_by on uncategorized unreviewed rows so background
  -- AI categorization and fallback rules can still classify them.
  BEGIN
    WITH updated AS (
      UPDATE public.transactions t
      SET
        category_review_required = false,
        merchant_name_incomplete = false,
        non_category_review_required = false,
        review_required = false,
        reviewed_at = CASE
          WHEN t.category_id IS NULL AND coalesce(t.review_status, 'unreviewed') = 'unreviewed'
            THEN t.reviewed_at
          ELSE coalesce(t.reviewed_at, now())
        END,
        reviewed_by = CASE
          WHEN t.category_id IS NULL AND coalesce(t.review_status, 'unreviewed') = 'unreviewed'
            THEN t.reviewed_by
          ELSE coalesce(t.reviewed_by, v_user)
        END
      WHERE t.workspace_id = p_workspace_id
        AND t.id = ANY(v_ids)
      RETURNING t.id
    )
    SELECT coalesce(array_agg(id), '{}'::uuid[]), count(*)::integer
      INTO v_updated_ids, v_updated_count
    FROM updated;

    v_failed_count := greatest(cardinality(v_ids) - v_updated_count, 0);
  EXCEPTION WHEN OTHERS THEN
    v_updated_ids := '{}'::uuid[];
    v_updated_count := 0;
    v_failed_count := 0;
    v_locked_count := 0;

    FOREACH v_tx_id IN ARRAY v_ids LOOP
      BEGIN
        UPDATE public.transactions t
        SET
          category_review_required = false,
          merchant_name_incomplete = false,
          non_category_review_required = false,
          review_required = false,
          reviewed_at = CASE
            WHEN t.category_id IS NULL AND coalesce(t.review_status, 'unreviewed') = 'unreviewed'
              THEN t.reviewed_at
            ELSE coalesce(t.reviewed_at, now())
          END,
          reviewed_by = CASE
            WHEN t.category_id IS NULL AND coalesce(t.review_status, 'unreviewed') = 'unreviewed'
              THEN t.reviewed_by
            ELSE coalesce(t.reviewed_by, v_user)
          END
        WHERE t.workspace_id = p_workspace_id
          AND t.id = v_tx_id;

        GET DIAGNOSTICS v_row_count = ROW_COUNT;
        IF v_row_count > 0 THEN
          v_updated_ids := array_append(v_updated_ids, v_tx_id);
          v_updated_count := v_updated_count + 1;
        ELSE
          v_failed_count := v_failed_count + 1;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        v_failed_count := v_failed_count + 1;
        IF SQLERRM LIKE '%review_period_locked%' OR SQLERRM LIKE '%document_locked%' THEN
          v_locked_count := v_locked_count + 1;
        END IF;
      END;
    END LOOP;
  END;

  RETURN jsonb_build_object(
    'updated_count', v_updated_count,
    'failed_count', v_failed_count,
    'locked_count', v_locked_count,
    'updated_ids', to_jsonb(v_updated_ids)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.bulk_mark_transactions_reviewed(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_mark_transactions_reviewed(uuid, uuid[]) TO authenticated;
