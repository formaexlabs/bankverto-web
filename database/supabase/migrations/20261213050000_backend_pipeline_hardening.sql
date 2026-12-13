-- Bankverto Backend Pipeline Hardening:
-- 1. Seed additional canonical/CA/P2P categories idempotently.
-- 2. Fix effective_workspace_plan, enforce_document_page_quota, check_document_page_quota,
--    and get_statement_upload_allowance (no double-counting, exclude failed jobs, non-zero Free defaults).
-- 3. Fix finalize_cloudflare_statement_checkpoints & finalize_native_statement
--    (500-page cap, 200-char labels, safe calendar date + positive amount partitioning to review_pending_rows,
--    idempotent ca_reconciliation_items, Tier 1 category/merchant_name persistence).
-- 4. Fix save_statement_semantic_batch (preserve description audit trail, fix &->and slug matching,
--    fix NULL humanized_source guard, populate merchant_name) & sync_counterparty_label_on_name_change.
-- 5. Fix expire_processing_recovery to preserve expired_from_error_code in documents.statement_metadata.

INSERT INTO public.categories (workspace_id, name, kind)
SELECT NULL, v.name, v.kind
FROM (VALUES
  ('Business Purchases', 'expense'),
  ('Office & Packaging Supplies', 'expense'),
  ('Personal Transfer', 'transfer'),
  ('Suspense / Party Ledger', 'transfer')
) AS v(name, kind)
WHERE NOT EXISTS (
  SELECT 1 FROM public.categories c WHERE c.workspace_id IS NULL AND lower(c.name) = lower(v.name)
);

CREATE OR REPLACE FUNCTION public.effective_workspace_plan(p_workspace uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT coalesce(
    (
      SELECT s.plan_id
      FROM public.subscriptions s
      JOIN public.billing_plans p ON p.id = s.plan_id
      JOIN public.workspaces w ON w.id = p_workspace
      WHERE p.family = w.workspace_type
        AND p.active = true
        AND (
          (w.workspace_type = 'personal' AND s.user_id = w.owner_id AND s.workspace_id IS NULL)
          OR (w.workspace_type = 'ca' AND s.workspace_id = w.id)
        )
        AND s.status = 'active'
        AND (s.current_period_end IS NULL OR s.current_period_end > now())
      ORDER BY s.created_at DESC
      LIMIT 1
    ),
    (
      SELECT p.id
      FROM public.billing_plans p
      JOIN public.workspaces w ON w.id = p_workspace
      WHERE p.code = CASE WHEN w.workspace_type = 'personal' THEN 'personal_free' ELSE 'ca_free' END
      ORDER BY p.active DESC, p.created_at DESC NULLS LAST
      LIMIT 1
    )
  );
$function$;

REVOKE ALL ON FUNCTION public.effective_workspace_plan(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.effective_workspace_plan(uuid) TO service_role;

-- Read-only pre-flight check run BEFORE paid Vision/AI extraction so quota blocks happen upfront.
CREATE OR REPLACE FUNCTION public.check_document_page_quota(p_document_id uuid, p_page_count integer)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  u public.document_usage%rowtype;
  doc public.documents%rowtype;
  p public.billing_plans%rowtype;
  v_owner uuid;
  v_used bigint := 0;
  v_limit integer;
  v_available bigint := 0;
  v_overage bigint := 0;
  v_is_admin boolean := false;
BEGIN
  IF p_page_count IS NULL OR p_page_count < 1 THEN
    RAISE EXCEPTION 'invalid_page_count';
  END IF;

  SELECT * INTO doc FROM public.documents WHERE id = p_document_id;
  IF doc.id IS NULL THEN
    RAISE EXCEPTION 'document_not_found';
  END IF;

  SELECT * INTO u FROM public.document_usage WHERE document_id = p_document_id;
  IF u.document_id IS NOT NULL AND u.quota_reset_at IS NOT NULL THEN
    RETURN jsonb_build_object('allowed', true, 'remaining', null);
  END IF;

  SELECT owner_id INTO v_owner FROM public.workspaces WHERE id = doc.workspace_id;
  SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id = v_owner AND role = 'admin') INTO v_is_admin;
  SELECT * INTO p FROM public.billing_plans WHERE id = public.effective_workspace_plan(doc.workspace_id);
  IF p.id IS NULL THEN
    RAISE EXCEPTION 'plan_unavailable';
  END IF;

  v_limit := CASE
    WHEN p.code = 'personal_free' AND coalesce(p.page_limit, 0) <= 0 THEN 15
    WHEN p.code = 'ca_free' AND coalesce(p.page_limit, 0) <= 0 THEN 25
    ELSE p.page_limit
  END;

  IF v_is_admin OR v_limit IS NULL THEN
    RETURN jsonb_build_object('allowed', true, 'remaining', null);
  END IF;

  IF p.code = 'ca_free' THEN
    SELECT coalesce(sum(du.pages), 0) INTO v_used
    FROM public.document_usage du
    JOIN public.workspaces wu ON wu.id = du.workspace_id
    JOIN public.billing_plans bp ON bp.id = public.effective_workspace_plan(wu.id)
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.document_id <> p_document_id
      AND du.quota_reset_at IS NULL
      AND wu.owner_id = v_owner
      AND wu.workspace_type = 'ca'
      AND du.period_start = coalesce(u.period_start, date_trunc('month', now() at time zone 'UTC')::date)
      AND bp.code = 'ca_free'
      AND (d.id IS NULL OR d.status::text IN ('completed', 'processing'));
  ELSE
    SELECT coalesce(sum(du.pages), 0) INTO v_used
    FROM public.document_usage du
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.document_id <> p_document_id
      AND du.quota_reset_at IS NULL
      AND du.workspace_id = doc.workspace_id
      AND du.period_start = coalesce(u.period_start, date_trunc('month', now() at time zone 'UTC')::date)
      AND (d.id IS NULL OR d.status::text IN ('completed', 'processing'));
  END IF;

  IF v_used + p_page_count > v_limit THEN
    IF p.family = 'personal' OR p.code = 'ca_free' THEN
      RAISE EXCEPTION 'monthly_page_limit_reached';
    END IF;
    v_overage := (v_used + p_page_count) - v_limit;
    SELECT coalesce(sum(pages_delta), 0) INTO v_available
    FROM public.payg_credit_ledger
    WHERE workspace_id = doc.workspace_id AND (expires_at IS NULL OR expires_at > now());
    IF v_available < v_overage THEN
      RAISE EXCEPTION 'ca_page_quota_reached';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'limit', v_limit,
    'used', v_used,
    'remaining', greatest(0, v_limit - (v_used + p_page_count))
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.check_document_page_quota(uuid, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_document_page_quota(uuid, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.enforce_document_page_quota(p_document_id uuid, p_page_count integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  u public.document_usage%rowtype;
  p public.billing_plans%rowtype;
  v_used_others bigint := 0;
  v_existing_pages integer := 0;
  v_target_pages integer := 0;
  v_limit integer;
  v_overage integer := 0;
  v_available bigint;
  v_owner uuid;
BEGIN
  IF p_page_count IS NULL OR p_page_count < 1 THEN
    RAISE EXCEPTION 'invalid_page_count';
  END IF;

  SELECT * INTO u FROM public.document_usage WHERE document_id = p_document_id;
  IF u.document_id IS NULL THEN
    RAISE EXCEPTION 'usage_record_missing';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(u.workspace_id::text, 0));
  SELECT * INTO u FROM public.document_usage WHERE document_id = p_document_id FOR UPDATE;

  IF u.quota_reset_at IS NOT NULL THEN
    UPDATE public.document_usage
    SET pages = greatest(pages, p_page_count)
    WHERE document_id = p_document_id;
    RETURN;
  END IF;

  v_existing_pages := greatest(0, coalesce(u.pages, 0));
  v_target_pages := greatest(v_existing_pages, p_page_count);
  IF v_target_pages = v_existing_pages AND v_existing_pages >= p_page_count THEN
    -- Already recorded for this exact document; re-running finalization never double-charges.
    RETURN;
  END IF;

  SELECT owner_id INTO v_owner FROM public.workspaces WHERE id = u.workspace_id;
  SELECT * INTO p FROM public.billing_plans WHERE id = public.effective_workspace_plan(u.workspace_id);
  IF p.id IS NULL THEN
    RAISE EXCEPTION 'plan_unavailable';
  END IF;

  v_limit := CASE
    WHEN p.code = 'personal_free' AND coalesce(p.page_limit, 0) <= 0 THEN 15
    WHEN p.code = 'ca_free' AND coalesce(p.page_limit, 0) <= 0 THEN 25
    ELSE p.page_limit
  END;

  -- Sum ONLY other documents in the same quota pool, excluding failed/abandoned/unfinalized uploads.
  IF p.code = 'ca_free' THEN
    SELECT coalesce(sum(du.pages), 0) INTO v_used_others
    FROM public.document_usage du
    JOIN public.workspaces wu ON wu.id = du.workspace_id
    JOIN public.billing_plans bp ON bp.id = public.effective_workspace_plan(wu.id)
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.document_id <> p_document_id
      AND du.quota_reset_at IS NULL
      AND wu.owner_id = v_owner
      AND wu.workspace_type = 'ca'
      AND du.period_start = u.period_start
      AND bp.code = 'ca_free'
      AND (d.id IS NULL OR d.status::text IN ('completed', 'processing'));
  ELSE
    SELECT coalesce(sum(du.pages), 0) INTO v_used_others
    FROM public.document_usage du
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.document_id <> p_document_id
      AND du.quota_reset_at IS NULL
      AND du.workspace_id = u.workspace_id
      AND du.period_start = u.period_start
      AND (d.id IS NULL OR d.status::text IN ('completed', 'processing'));
  END IF;

  IF exists(SELECT 1 FROM public.profiles WHERE id = v_owner AND role = 'admin') OR v_limit IS NULL THEN
    v_overage := 0;
  ELSE
    v_overage := greatest(0, (v_used_others + v_target_pages) - v_limit)
      - greatest(0, (v_used_others + v_existing_pages) - v_limit);
  END IF;

  IF v_overage > 0 THEN
    IF p.family = 'personal' OR p.code = 'ca_free' THEN
      RAISE EXCEPTION 'monthly_page_limit_reached';
    END IF;
    SELECT coalesce(sum(pages_delta), 0) INTO v_available
    FROM public.payg_credit_ledger
    WHERE workspace_id = u.workspace_id AND (expires_at IS NULL OR expires_at > now());
    IF v_available < v_overage THEN
      RAISE EXCEPTION 'ca_page_quota_reached';
    END IF;
    INSERT INTO public.payg_credit_ledger(user_id, workspace_id, pages_delta, reason)
    VALUES(v_owner, u.workspace_id, -v_overage, 'processing_usage');
  END IF;

  UPDATE public.document_usage
  SET pages = v_target_pages, payg_pages = payg_pages + v_overage
  WHERE document_id = p_document_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_statement_upload_allowance(p_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  w public.workspaces%rowtype;
  p public.billing_plans%rowtype;
  used bigint;
  pages_used bigint;
  payg_bal bigint := 0;
  cap integer;
  page_cap integer;
  is_admin_owner boolean := false;
  period date := date_trunc('month', now() at time zone 'UTC')::date;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
  SELECT * INTO w FROM public.workspaces WHERE id = p_workspace_id;
  IF w.id IS NULL OR NOT public.is_workspace_member(w.id)
     OR (w.workspace_type = 'personal' AND w.owner_id IS DISTINCT FROM auth.uid())
     OR w.workspace_type NOT IN ('personal', 'ca') THEN
    RAISE EXCEPTION 'workspace_access_denied';
  END IF;

  SELECT * INTO p FROM public.billing_plans WHERE id = public.effective_workspace_plan(w.id);
  IF p.id IS NULL OR p.family IS DISTINCT FROM w.workspace_type THEN RAISE EXCEPTION 'plan_unavailable'; END IF;

  IF p.code = 'personal_free' THEN
    SELECT count(*), coalesce(sum(du.pages) FILTER (WHERE d.id IS NULL OR d.status::text IN ('completed', 'processing')), 0)
    INTO used, pages_used
    FROM public.document_usage du
    JOIN public.workspaces wu ON wu.id = du.workspace_id
    JOIN public.billing_plans bp ON bp.id = public.effective_workspace_plan(wu.id)
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.quota_reset_at IS NULL AND du.period_start = period
      AND du.user_id = auth.uid() AND wu.owner_id = w.owner_id
      AND wu.workspace_type = 'personal' AND bp.code = 'personal_free';
  ELSIF p.code = 'ca_free' THEN
    SELECT count(*), coalesce(sum(du.pages) FILTER (WHERE d.id IS NULL OR d.status::text IN ('completed', 'processing')), 0)
    INTO used, pages_used
    FROM public.document_usage du
    JOIN public.workspaces wu ON wu.id = du.workspace_id
    JOIN public.billing_plans bp ON bp.id = public.effective_workspace_plan(wu.id)
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.quota_reset_at IS NULL AND du.period_start = period
      AND wu.owner_id = w.owner_id AND wu.workspace_type = 'ca' AND bp.code = 'ca_free';
  ELSE
    SELECT count(*), coalesce(sum(du.pages) FILTER (WHERE d.id IS NULL OR d.status::text IN ('completed', 'processing')), 0)
    INTO used, pages_used
    FROM public.document_usage du
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.quota_reset_at IS NULL AND du.period_start = period AND du.workspace_id = w.id;
  END IF;

  SELECT exists(SELECT 1 FROM public.profiles WHERE id = w.owner_id AND role = 'admin') INTO is_admin_owner;
  cap := p.upload_limit;
  page_cap := CASE
    WHEN p.code = 'personal_free' AND coalesce(p.page_limit, 0) <= 0 THEN 15
    WHEN p.code = 'ca_free' AND coalesce(p.page_limit, 0) <= 0 THEN 25
    ELSE p.page_limit
  END;
  IF is_admin_owner THEN
    cap := null;
    page_cap := null;
  END IF;

  IF w.workspace_type = 'ca' THEN
    SELECT coalesce(sum(l.pages_delta), 0)::bigint INTO payg_bal
    FROM public.payg_credit_ledger l
    WHERE l.workspace_id = w.id AND (l.expires_at IS NULL OR l.expires_at > now());
  END IF;

  RETURN jsonb_build_object(
    'workspaceId', w.id,
    'planName', p.name,
    'planCode', p.code,
    'uploadLimit', cap,
    'uploadsUsed', used,
    'uploadsRemaining', CASE WHEN cap IS NULL THEN NULL ELSE greatest(0, cap - used) END,
    'pageLimit', page_cap,
    'pagesUsed', pages_used,
    'pagesRemaining', CASE WHEN page_cap IS NULL THEN NULL ELSE greatest(0, page_cap - pages_used) END,
    'paygBalance', greatest(0, payg_bal)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_statement_upload_allowance(uuid) FROM public, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_statement_upload_allowance(uuid) TO authenticated;

-- Helper for safe YYYY-MM-DD calendar date validation without raising inside SQL expressions
CREATE OR REPLACE FUNCTION public.is_valid_iso_date(p_value text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_date date;
BEGIN
  IF p_value IS NULL OR p_value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
    RETURN false;
  END IF;
  v_date := to_date(p_value, 'YYYY-MM-DD');
  RETURN to_char(v_date, 'YYYY-MM-DD') = p_value;
EXCEPTION WHEN others THEN
  RETURN false;
END;
$function$;

REVOKE ALL ON FUNCTION public.is_valid_iso_date(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_valid_iso_date(text) TO service_role;

CREATE OR REPLACE FUNCTION public.finalize_document_processing(
  p_document_id uuid,
  p_workspace_id uuid,
  p_page_count integer,
  p_rows jsonb
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  inserted_count integer;
BEGIN
  IF p_page_count IS NULL OR p_page_count < 1 THEN RAISE EXCEPTION 'invalid_page_count'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.documents
    WHERE id = p_document_id AND workspace_id = p_workspace_id
  ) THEN RAISE EXCEPTION 'document_not_found'; END IF;

  PERFORM public.enforce_document_page_quota(p_document_id, p_page_count);
  DELETE FROM public.transactions
  WHERE document_id = p_document_id AND workspace_id = p_workspace_id;

  INSERT INTO public.transactions (
    document_id, workspace_id, transaction_date, value_date, transaction_time, bank_reference, running_balance, statement_sequence,
    merchant_raw, merchant_name, merchant_name_source, merchant_name_confidence, merchant_name_incomplete, merchant_name_evidence, description,
    amount, currency, direction, category_id, category_source, category_confidence, category_review_required, category_rationale,
    confidence, source_page, source_row, source_serial, source_bbox, extraction_evidence, financial_confidence, narration_confidence, review_fields,
    review_required, transaction_type, transaction_label, payment_rail, identity_type,
    recurring, subscription, duplicate_candidate, ai_confidence, ai_provider, ai_model, processing_version, extraction_pipeline_version
  )
  SELECT
    p_document_id,
    p_workspace_id,
    (x->>'transaction_date')::date,
    CASE WHEN public.is_valid_iso_date(x->>'value_date') THEN (x->>'value_date')::date ELSE NULL END,
    nullif(x->>'transaction_time', ''),
    nullif(x->>'bank_reference', ''),
    nullif(x->>'running_balance', '')::numeric,
    nullif(x->>'statement_sequence', '')::integer,
    coalesce(nullif(btrim(x->>'merchant_raw'), ''), btrim(x->>'description')),
    nullif(btrim(x->>'merchant_name'), ''),
    nullif(x->>'merchant_name_source', ''),
    nullif(x->>'merchant_name_confidence', '')::numeric,
    coalesce((x->>'merchant_name_incomplete')::boolean, false),
    nullif(x->>'merchant_name_evidence', ''),
    coalesce(nullif(btrim(x->>'description'), ''), btrim(x->>'merchant_raw')),
    (x->>'amount')::numeric,
    coalesce(x->>'currency', 'XXX'),
    (CASE WHEN x->>'direction' = 'credit' THEN 'credit' ELSE 'debit' END)::public.transaction_direction,
    (
      SELECT c.id FROM public.categories c
      WHERE c.id = nullif(x->>'category_id', '')::uuid
        AND (c.workspace_id IS NULL OR c.workspace_id = p_workspace_id)
      LIMIT 1
    ),
    nullif(x->>'category_source', ''),
    nullif(x->>'category_confidence', '')::numeric,
    coalesce((x->>'category_review_required')::boolean, false),
    nullif(x->>'category_rationale', ''),
    (x->>'confidence')::numeric,
    nullif(x->>'source_page', '')::integer,
    nullif(x->>'source_row', '')::integer,
    nullif(x->>'source_serial', ''),
    CASE WHEN jsonb_typeof(x->'source_bbox') = 'object' THEN x->'source_bbox' ELSE NULL END,
    CASE WHEN jsonb_typeof(x->'extraction_evidence') = 'object' THEN x->'extraction_evidence' ELSE NULL END,
    nullif(x->>'financial_confidence', '')::numeric,
    nullif(x->>'narration_confidence', '')::numeric,
    CASE WHEN jsonb_typeof(x->'review_fields') = 'array'
      THEN array(SELECT jsonb_array_elements_text(x->'review_fields'))
      ELSE '{}'::text[] END,
    coalesce((x->>'review_required')::boolean, false),
    nullif(x->>'transaction_type', ''),
    nullif(btrim(x->>'transaction_label'), ''),
    nullif(x->>'payment_rail', ''),
    nullif(x->>'identity_type', ''),
    coalesce((x->>'recurring')::boolean, false),
    coalesce((x->>'subscription')::boolean, false),
    coalesce((x->>'duplicate_candidate')::boolean, false),
    nullif(x->>'ai_confidence', '')::numeric,
    nullif(x->>'ai_provider', ''),
    nullif(x->>'ai_model', ''),
    nullif(x->>'processing_version', ''),
    nullif(x->>'extraction_pipeline_version', '')
  FROM jsonb_array_elements(p_rows) x;

  GET DIAGNOSTICS inserted_count = row_count;
  UPDATE public.documents SET page_count = p_page_count
  WHERE id = p_document_id AND workspace_id = p_workspace_id;
  RETURN inserted_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.finalize_document_processing(uuid, uuid, integer, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_document_processing(uuid, uuid, integer, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.finalize_cloudflare_statement_checkpoints(
  p_job_id uuid,
  p_worker_id text,
  p_source_sha256 text,
  p_page_count integer,
  p_rows jsonb,
  p_financial jsonb
) RETURNS integer
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  job public.processing_jobs%rowtype;
  document public.documents%rowtype;
  saved_at timestamptz := now();
  currency_code text := p_financial->>'currency';
  source_unit text := CASE WHEN p_financial->>'source_unit' = 'grid_chunk' THEN 'grid_chunk' ELSE 'page' END;
  ledger_rows jsonb;
  pending_rows jsonb;
  saved_count integer;
  is_personal boolean;
BEGIN
  SELECT * INTO job FROM public.processing_jobs WHERE id = p_job_id FOR UPDATE;
  IF job.id IS NULL OR job.status <> 'processing' OR p_worker_id IS NULL
     OR p_worker_id !~ '^cloudflare-vision:[0-9a-f-]{36}$'
     OR job.worker_id IS DISTINCT FROM p_worker_id
     OR job.lease_until IS NULL OR job.lease_until <= clock_timestamp() THEN
    RAISE EXCEPTION 'processing_lease_lost';
  END IF;

  SELECT * INTO document FROM public.documents
  WHERE id = job.document_id AND workspace_id = job.workspace_id FOR UPDATE;
  IF document.id IS NULL OR document.status <> 'processing'
     OR p_source_sha256 IS NULL OR p_source_sha256 !~ '^[0-9a-f]{64}$'
     OR document.source_sha256 IS DISTINCT FROM p_source_sha256 THEN
    RAISE EXCEPTION 'source_checksum_mismatch';
  END IF;

  IF p_page_count IS NULL OR p_page_count NOT BETWEEN 1 AND 500
     OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_financial) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'invalid_cloudflare_statement';
  END IF;

  IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 10000
     OR octet_length(p_rows::text) > 25165824
     OR coalesce(p_financial->>'model', '') !~ '^[a-zA-Z0-9._/-]{1,128}$'
     OR (currency_code IS NOT NULL AND currency_code !~ '^[A-Z]{3}$')
     OR (p_financial ? 'opening_balance' AND jsonb_typeof(p_financial->'opening_balance') NOT IN ('null', 'string'))
     OR (p_financial ? 'closing_balance' AND jsonb_typeof(p_financial->'closing_balance') NOT IN ('null', 'string'))
     OR (p_financial->>'opening_balance' IS NOT NULL AND p_financial->>'opening_balance' !~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$')
     OR (p_financial->>'closing_balance' IS NOT NULL AND p_financial->>'closing_balance' !~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$')
     OR (p_financial->>'opening_balance_source' IS NOT NULL AND p_financial->>'opening_balance_source' NOT IN ('statement_label_model', 'statement_summary_model'))
     OR (p_financial->>'closing_balance_source' IS NOT NULL AND p_financial->>'closing_balance_source' NOT IN ('statement_label_model', 'statement_summary_model'))
     OR (p_financial->>'opening_balance_check' IS NOT NULL AND p_financial->>'opening_balance_check' NOT IN ('matched', 'mismatch', 'unverifiable', 'ambiguous', 'unavailable'))
     OR (p_financial->>'closing_balance_check' IS NOT NULL AND p_financial->>'closing_balance_check' NOT IN ('matched', 'mismatch', 'unverifiable', 'ambiguous', 'unavailable'))
     OR (p_financial->>'net_change_check' IS NOT NULL AND p_financial->>'net_change_check' NOT IN ('matched', 'mismatch', 'unavailable')) THEN
    RAISE EXCEPTION 'invalid_cloudflare_statement';
  END IF;

  IF (SELECT count(*) FROM public.processing_chunks WHERE job_id = job.id) <> p_page_count
     OR (SELECT count(DISTINCT page_start) FROM public.processing_chunks
          WHERE job_id = job.id AND document_id = document.id AND workspace_id = job.workspace_id
            AND status = 'completed' AND progress = 100
            AND page_start BETWEEN 1 AND p_page_count
            AND page_end = page_start AND chunk_index = page_start - 1
            AND jsonb_typeof(checkpoint) = 'object'
            AND checkpoint->>'version' = 'gemma-page-v1'
            AND length(coalesce(checkpoint->>'nonce', '')) = 16
            AND length(coalesce(checkpoint->>'ciphertext', '')) > 22
       ) <> p_page_count THEN
    RAISE EXCEPTION 'page_checkpoint_incomplete';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_rows) AS entries(item)
    WHERE jsonb_typeof(item) IS DISTINCT FROM 'object'
      OR (item->'date' IS DISTINCT FROM 'null'::jsonb AND coalesce(item->>'date', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
      OR (item->'description' IS DISTINCT FROM 'null'::jsonb AND (jsonb_typeof(item->'description') IS DISTINCT FROM 'string' OR length(trim(item->>'description')) NOT BETWEEN 1 AND 1500))
      OR (item->'direction' IS DISTINCT FROM 'null'::jsonb AND coalesce(item->>'direction', '') NOT IN ('debit', 'credit'))
      OR (item->'amount' IS DISTINCT FROM 'null'::jsonb AND (jsonb_typeof(item->'amount') IS DISTINCT FROM 'string' OR coalesce(item->>'amount', '') !~ '^[0-9]{1,16}([.][0-9]{1,4})?$'))
      OR (item->'balance' IS DISTINCT FROM 'null'::jsonb AND
          (jsonb_typeof(item->'balance') IS DISTINCT FROM 'string' OR
           coalesce(item->>'balance', '') !~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$'))
      OR (item->>'currency' IS NOT NULL AND (jsonb_typeof(item->'currency') <> 'string' OR item->>'currency' !~ '^[A-Z]{3}$'))
      OR (item->>'label' IS NOT NULL AND (
        jsonb_typeof(item->'label') IS DISTINCT FROM 'string' OR
        length(btrim(item->>'label')) NOT BETWEEN 1 AND 200
      ))
      OR coalesce(item->>'page', '') !~ '^[1-9][0-9]{0,2}$'
      OR coalesce(item->>'pageRow', '') !~ '^[1-9][0-9]{0,3}$'
  ) THEN RAISE EXCEPTION 'invalid_cloudflare_transaction'; END IF;

  IF EXISTS (
    WITH entries AS (
      SELECT ordinal, (item->>'page')::int AS page, (item->>'pageRow')::int AS page_row
      FROM jsonb_array_elements(p_rows) WITH ordinality AS source(item, ordinal)
    ), checked AS (
      SELECT *, lag(page) OVER (ORDER BY ordinal) AS previous_page,
        row_number() OVER (PARTITION BY page ORDER BY ordinal) AS expected_page_row
      FROM entries
    )
    SELECT 1 FROM checked
    WHERE page < previous_page OR page > p_page_count OR page_row <> expected_page_row
  ) THEN RAISE EXCEPTION 'invalid_cloudflare_source_position'; END IF;

  SELECT exists(SELECT 1 FROM public.workspaces w WHERE w.id = job.workspace_id AND w.workspace_type = 'personal')
  INTO is_personal;

  WITH formatted AS (
    SELECT
      ordinal,
      (public.is_valid_iso_date(item->>'date')) AS valid_date,
      (item->>'amount' IS NOT NULL AND (item->>'amount')::numeric > 0) AS valid_amount,
      (nullif(btrim(coalesce(item->>'description', '')), '') IS NOT NULL) AS valid_desc,
      (item->>'direction' IN ('debit', 'credit')) AS valid_dir,
      jsonb_build_object(
        'transaction_date', CASE WHEN public.is_valid_iso_date(item->>'date') THEN item->>'date' ELSE NULL END,
        'description', nullif(btrim(coalesce(item->>'description', '')), ''),
        'merchant_raw', nullif(btrim(coalesce(item->>'description', '')), ''),
        'merchant_name', nullif(btrim(coalesce(item->>'merchant_name', '')), ''),
        'merchant_name_source', CASE WHEN nullif(btrim(coalesce(item->>'merchant_name', '')), '') IS NOT NULL THEN coalesce(nullif(item->>'merchant_name_source', ''), 'deterministic') ELSE NULL END,
        'payment_rail', nullif(btrim(coalesce(item->>'payment_rail', '')), ''),
        'direction', item->>'direction',
        'amount', item->>'amount',
        'running_balance', item->>'balance',
        'currency', coalesce(item->>'currency', currency_code, 'XXX'),
        'source_page', (item->>'page')::int,
        'source_row', (item->>'pageRow')::int,
        'statement_sequence', ordinal,
        'extraction_evidence', jsonb_build_object('source_row_index', (item->>'pageRow')::int, 'source_unit', source_unit),
        'transaction_label', left(nullif(btrim(coalesce(item->>'label', '')), ''), 200),
        'category_id', nullif(item->>'category_id', ''),
        'category_source', nullif(item->>'category_source', ''),
        'category_confidence', item->'category_confidence',
        'category_rationale', nullif(btrim(coalesce(item->>'category_rationale', '')), ''),
        'ai_provider', CASE WHEN item->>'label' IS NOT NULL THEN 'cloudflare_workers_ai' ELSE NULL END,
        'ai_model', NULL,
        'review_required', CASE
          WHEN jsonb_typeof(item->'review_required') = 'boolean' THEN (item->>'review_required')::boolean
          ELSE (NOT is_personal OR coalesce(item->>'currency', currency_code, 'XXX') = 'XXX')
        END,
        'category_review_required', CASE
          WHEN jsonb_typeof(item->'category_review_required') = 'boolean' THEN (item->>'category_review_required')::boolean
          WHEN nullif(item->>'category_id', '') IS NOT NULL AND is_personal THEN false
          WHEN nullif(item->>'category_id', '') IS NOT NULL AND item->>'category_source' = 'rule' THEN false
          ELSE true
        END,
        'processing_version', 'bankverto-cloudflare-v2',
        'extraction_pipeline_version', 'cloudflare-vision-v2'
      ) AS entry,
      to_jsonb(array_remove(array[
        CASE WHEN NOT public.is_valid_iso_date(item->>'date') THEN 'transaction_date' END,
        CASE WHEN nullif(btrim(coalesce(item->>'description', '')), '') IS NULL THEN 'description' END,
        CASE WHEN item->>'amount' IS NULL OR (item->>'amount')::numeric <= 0 THEN 'amount' END,
        CASE WHEN item->>'direction' NOT IN ('debit', 'credit') THEN 'direction' END
      ], NULL)) AS fields
    FROM jsonb_array_elements(p_rows) WITH ordinality AS entries(item, ordinal)
  )
  SELECT
    coalesce(jsonb_agg(entry ORDER BY ordinal) FILTER (WHERE fields = '[]'::jsonb), '[]'::jsonb),
    coalesce(jsonb_agg(entry || jsonb_build_object('review_required', true, 'review_pending_fields', fields, 'review_fields', fields) ORDER BY ordinal) FILTER (WHERE fields <> '[]'::jsonb), '[]'::jsonb)
  INTO ledger_rows, pending_rows
  FROM formatted;

  PERFORM public.assert_financial_document_unlocked(document.id);
  saved_count := public.finalize_document_processing(document.id, job.workspace_id, p_page_count, ledger_rows);
  IF saved_count IS DISTINCT FROM jsonb_array_length(ledger_rows) THEN
    RAISE EXCEPTION 'transaction_count_mismatch';
  END IF;

  UPDATE public.documents
  SET
    status = 'completed',
    password_required = false,
    error_code = NULL,
    error_message = NULL,
    extracted_at = saved_at,
    extraction_engine = 'cloudflare_workers_ai',
    extraction_version = p_financial->>'model',
    processing_version = 'bankverto-cloudflare-v2',
    extraction_pipeline_version = 'cloudflare-vision-v2',
    statement_metadata = jsonb_strip_nulls(jsonb_build_object(
      'verification', 'model_extracted',
      'currency', currency_code,
      'source_unit', source_unit,
      'statement_order', CASE WHEN p_financial->>'statement_order' IN ('asc', 'desc') THEN p_financial->>'statement_order' END,
      'opening_balance', p_financial->>'opening_balance',
      'closing_balance', p_financial->>'closing_balance',
      'opening_balance_source', p_financial->>'opening_balance_source',
      'closing_balance_source', p_financial->>'closing_balance_source',
      'opening_balance_check', p_financial->>'opening_balance_check',
      'closing_balance_check', p_financial->>'closing_balance_check',
      'net_change_check', p_financial->>'net_change_check'
    )) ||
      CASE WHEN jsonb_array_length(pending_rows) > 0 THEN jsonb_build_object(
        'source_row_count', jsonb_array_length(p_rows),
        'verified_row_count', saved_count,
        'review_pending_rows', pending_rows,
        'review_pending_count', jsonb_array_length(pending_rows),
        'review_source_expires_at', now() + interval '7 days'
      ) ELSE '{}'::jsonb END
  WHERE id = document.id AND workspace_id = job.workspace_id;

  UPDATE public.processing_jobs
  SET
    status = 'completed',
    stage = 'completed',
    progress = 100,
    completed_at = saved_at,
    error_code = NULL,
    error_message = NULL,
    input_secret_ciphertext = NULL,
    input_secret_nonce = NULL,
    input_secret_expires_at = NULL,
    lease_until = NULL,
    worker_id = NULL
  WHERE id = job.id;

  IF NOT is_personal THEN
    INSERT INTO public.ca_reconciliation_items(workspace_id, transaction_id, status, note)
    SELECT workspace_id, id, 'open', 'Review imported transaction classification'
    FROM public.transactions
    WHERE document_id = job.document_id AND workspace_id = job.workspace_id
    ON CONFLICT (workspace_id, transaction_id) DO NOTHING;
  END IF;

  RETURN saved_count + jsonb_array_length(pending_rows);
END;
$function$;

CREATE OR REPLACE FUNCTION public.finalize_native_statement(
  p_job_id uuid,
  p_worker_id text,
  p_source_sha256 text,
  p_format text,
  p_rows jsonb
) RETURNS integer
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  job public.processing_jobs%rowtype;
  document public.documents%rowtype;
  saved_count integer;
BEGIN
  SELECT * INTO job FROM public.processing_jobs WHERE id = p_job_id FOR UPDATE;
  IF job.id IS NULL OR job.status IS DISTINCT FROM 'processing'
     OR p_worker_id IS NULL OR p_worker_id !~ '^(cloudflare-vision|groq-vision):[0-9a-f-]{36}$'
     OR job.worker_id IS DISTINCT FROM p_worker_id
     OR job.lease_until IS NULL OR job.lease_until <= clock_timestamp() THEN
    RAISE EXCEPTION 'processing_lease_lost';
  END IF;

  SELECT * INTO document FROM public.documents
  WHERE id = job.document_id AND workspace_id = job.workspace_id FOR UPDATE;
  IF document.id IS NULL OR document.status IS DISTINCT FROM 'processing'
     OR document.source_deleted_at IS NOT NULL OR p_source_sha256 IS NULL
     OR p_source_sha256 !~ '^[0-9a-f]{64}$'
     OR document.source_sha256 IS DISTINCT FROM p_source_sha256 THEN
    RAISE EXCEPTION 'source_checksum_mismatch';
  END IF;

  IF NOT coalesce(CASE document.mime_type
    WHEN 'text/csv' THEN p_format = 'csv'
    WHEN 'application/x-ofx' THEN p_format = 'ofx'
    WHEN 'application/x-qfx' THEN p_format = 'ofx'
    WHEN 'application/xml' THEN p_format = 'camt053'
    WHEN 'application/x-mt940' THEN p_format = 'mt940'
    WHEN 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' THEN p_format = 'xlsx'
    WHEN 'application/vnd.ms-excel' THEN p_format = 'xls'
    ELSE false END, false) THEN
    RAISE EXCEPTION 'unsupported_native_statement_format';
  END IF;

  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'invalid_native_statement_rows';
  END IF;

  IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 100000 OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_rows) WITH ordinality AS entry(row, position)
    WHERE jsonb_typeof(row) IS DISTINCT FROM 'object'
       OR coalesce(row->>'direction', '') NOT IN ('debit', 'credit')
       OR NOT public.is_valid_iso_date(row->>'transaction_date')
       OR coalesce(row->>'amount', '') !~ '^[0-9]{1,16}([.][0-9]{1,4})?$'
       OR (row->>'amount')::numeric <= 0
       OR coalesce(row->>'currency', '') !~ '^[A-Z]{3}$'
       OR row->>'statement_sequence' IS DISTINCT FROM position::text
  ) THEN
    RAISE EXCEPTION 'invalid_native_statement_rows';
  END IF;

  PERFORM public.assert_financial_document_unlocked(document.id);
  saved_count := public.finalize_document_processing(job.document_id, job.workspace_id, 1, p_rows);
  IF saved_count IS DISTINCT FROM jsonb_array_length(p_rows) THEN
    RAISE EXCEPTION 'transaction_count_mismatch';
  END IF;

  UPDATE public.documents
  SET status = 'completed', password_required = false,
      error_code = NULL, error_message = NULL, extracted_at = now(),
      extraction_engine = p_format || '-parser',
      processing_version = 'bankverto-native-v1', extraction_pipeline_version = 'native-statements-v1'
  WHERE id = job.document_id AND workspace_id = job.workspace_id;

  UPDATE public.processing_jobs
  SET status = 'completed', stage = 'completed', progress = 100, completed_at = now(),
      error_code = NULL, error_message = NULL, input_secret_ciphertext = NULL, input_secret_nonce = NULL,
      input_secret_expires_at = NULL, lease_until = NULL, worker_id = NULL
  WHERE id = job.id;

  IF EXISTS (SELECT 1 FROM public.workspaces WHERE id = job.workspace_id AND workspace_type = 'ca') THEN
    INSERT INTO public.ca_reconciliation_items(workspace_id, transaction_id, status, note)
    SELECT workspace_id, id, 'open', 'Review imported transaction classification'
    FROM public.transactions WHERE document_id = job.document_id AND workspace_id = job.workspace_id
    ON CONFLICT (workspace_id, transaction_id) DO NOTHING;
  END IF;

  RETURN saved_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_statement_semantic_batch(
  p_document_id uuid,
  p_dispatch_id uuid,
  p_source_sha256 text,
  p_batch_id uuid,
  p_proposals jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
  doc public.documents%rowtype;
  p jsonb;
  seq integer;
  conf numeric;
  title text;
  counterparty text;
  reason text;
  intent text;
  v_model text;
  v_raw_rail text;
  v_payment_rail text;
  v_purpose_context text;
  v_cashflow_type text;
  v_subcategory text;
  v_is_subscription boolean;
  v_ca_voucher_type text;
  v_ca_tally_group text;
  v_ca_suggested_ledger text;
  v_ca_compliance_tags text[];
  cat uuid;
  saved integer := 0;
  changed integer;
  local_match boolean;
  target_slug text;
BEGIN
  IF jsonb_typeof(p_proposals) IS DISTINCT FROM 'array' OR jsonb_array_length(p_proposals) > 60 THEN
    RAISE EXCEPTION 'invalid_semantic_batch';
  END IF;
  SELECT * INTO doc FROM public.documents WHERE id = p_document_id AND status = 'completed' FOR UPDATE;
  IF NOT FOUND OR p_source_sha256 IS NULL OR doc.source_sha256 IS DISTINCT FROM p_source_sha256
     OR NOT EXISTS (SELECT 1 FROM public.processing_jobs j WHERE j.document_id = doc.id AND j.workspace_id = doc.workspace_id AND j.status = 'completed' AND j.completed_at = doc.extracted_at) THEN
    RETURN 0;
  END IF;
  PERFORM public.assert_financial_document_unlocked(doc.id);
  PERFORM 1 FROM public.statement_semantic_dispatch q WHERE q.document_id = doc.id AND q.dispatch_id = p_dispatch_id AND q.state = 'running' AND q.lease_until > clock_timestamp() FOR UPDATE;
  IF NOT FOUND OR NOT public.statement_semantic_consent_valid(doc.id) THEN
    RAISE EXCEPTION 'semantic_dispatch_or_consent_invalid';
  END IF;

  FOR p IN SELECT value FROM jsonb_array_elements(p_proposals) LOOP
    IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR coalesce(p->>'sequence', '') !~ '^[1-9][0-9]{0,4}$' THEN CONTINUE; END IF;
    seq := (p->>'sequence')::integer;
    IF (SELECT count(*) FROM jsonb_array_elements(p_proposals) v WHERE v->>'sequence' = p->>'sequence') <> 1 THEN CONTINUE; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.statement_semantic_ai_attempts a WHERE a.document_id = doc.id AND a.source_sha256 = p_source_sha256 AND a.batch_id = p_batch_id AND a.statement_sequence = seq AND a.completed_at IS NULL AND a.skipped_at IS NULL) THEN CONTINUE; END IF;

    title := p->>'title';
    counterparty := p->>'counterparty';
    reason := nullif(btrim(p->>'review_reason'), '');
    intent := nullif(btrim(p->>'transaction_intent'), '');
    v_model := coalesce(nullif(btrim(p->>'model'), ''), '@cf/openai/gpt-oss-120b');
    conf := NULL;
    IF title IS NULL OR length(title) NOT BETWEEN 2 AND 200 OR title ~ '[@<>/\\|[:cntrl:]]' OR title ~ '[0-9]{4,}|([0-9][ -]*){6,}' THEN title := NULL; END IF;
    IF counterparty IS NULL OR length(counterparty) NOT BETWEEN 2 AND 72 OR counterparty ~ '[@<>/\\|[:cntrl:]]' OR counterparty ~ '[0-9]{4,}|([0-9][ -]*){6,}' THEN counterparty := NULL; END IF;
    IF jsonb_typeof(p->'confidence') = 'number' THEN conf := (p->>'confidence')::numeric; IF conf NOT BETWEEN 0 AND 1 THEN conf := NULL; END IF; END IF;

    v_raw_rail := lower(btrim(coalesce(p->>'payment_rail', '')));
    v_payment_rail := CASE
      WHEN v_raw_rail = '' THEN NULL
      WHEN v_raw_rail IN ('upi','imps','neft','rtgs','nach','bbps','card','atm','cheque','ach','wire','sepa','faster_payments','bacs','direct_debit','standing_order','pix','interac','paynow','zelle','internet_banking','interest','bank_adjustment','other') THEN v_raw_rail
      WHEN v_raw_rail LIKE '%upi%' THEN 'upi'
      WHEN v_raw_rail LIKE '%imps%' THEN 'imps'
      WHEN v_raw_rail LIKE '%neft%' THEN 'neft'
      WHEN v_raw_rail LIKE '%rtgs%' THEN 'rtgs'
      WHEN v_raw_rail LIKE '%nach%' OR v_raw_rail LIKE '%autopay%' THEN 'nach'
      WHEN v_raw_rail LIKE '%bbps%' THEN 'bbps'
      WHEN v_raw_rail LIKE '%card%' OR v_raw_rail LIKE '%pos%' THEN 'card'
      WHEN v_raw_rail LIKE '%atm%' OR v_raw_rail LIKE '%cash%' THEN 'atm'
      WHEN v_raw_rail LIKE '%cheque%' OR v_raw_rail LIKE '%check%' THEN 'cheque'
      WHEN v_raw_rail LIKE '%swift%' OR v_raw_rail LIKE '%wire%' THEN 'wire'
      WHEN v_raw_rail LIKE '%sepa%' THEN 'sepa'
      WHEN v_raw_rail LIKE '%faster%' THEN 'faster_payments'
      WHEN v_raw_rail LIKE '%bacs%' THEN 'bacs'
      WHEN v_raw_rail LIKE '%direct debit%' THEN 'direct_debit'
      WHEN v_raw_rail LIKE '%standing order%' THEN 'standing_order'
      WHEN v_raw_rail LIKE '%ach%' THEN 'ach'
      WHEN v_raw_rail LIKE '%pix%' THEN 'pix'
      WHEN v_raw_rail LIKE '%interac%' THEN 'interac'
      WHEN v_raw_rail LIKE '%paynow%' THEN 'paynow'
      WHEN v_raw_rail LIKE '%zelle%' THEN 'zelle'
      WHEN v_raw_rail LIKE '%internet%' OR v_raw_rail LIKE '%online%' THEN 'internet_banking'
      WHEN v_raw_rail LIKE '%interest%' THEN 'interest'
      WHEN v_raw_rail LIKE '%bank%' THEN 'bank_adjustment'
      ELSE 'other'
    END;

    v_purpose_context := nullif(btrim(p->>'purpose_context'), '');
    IF v_purpose_context IS NOT NULL AND (length(v_purpose_context) > 180 OR v_purpose_context ~ '[@<>\\|[:cntrl:]]' OR v_purpose_context ~ '[0-9]{6,}') THEN v_purpose_context := NULL; END IF;

    v_cashflow_type := nullif(btrim(p->>'personal_cashflow_type'), '');
    IF v_cashflow_type NOT IN ('income', 'expense', 'investment_saving', 'debt_repayment', 'transfer_neutral') THEN v_cashflow_type := NULL; END IF;

    v_subcategory := nullif(btrim(p->>'personal_subcategory'), '');
    IF v_subcategory IS NOT NULL AND (length(v_subcategory) > 80 OR v_subcategory ~ '[@<>\\|[:cntrl:]]' OR v_subcategory ~ '[0-9]{6,}') THEN v_subcategory := NULL; END IF;

    v_is_subscription := CASE WHEN jsonb_typeof(p->'personal_is_subscription') = 'boolean' THEN (p->>'personal_is_subscription')::boolean ELSE NULL END;

    v_ca_voucher_type := nullif(btrim(p->>'ca_voucher_type'), '');
    IF v_ca_voucher_type NOT IN ('Payment', 'Receipt', 'Contra') THEN v_ca_voucher_type := NULL; END IF;

    v_ca_tally_group := nullif(btrim(p->>'ca_tally_primary_group'), '');
    IF v_ca_tally_group IS NOT NULL AND (length(v_ca_tally_group) > 80 OR v_ca_tally_group ~ '[@<>\\|[:cntrl:]]') THEN v_ca_tally_group := NULL; END IF;

    v_ca_suggested_ledger := nullif(btrim(p->>'ca_suggested_ledger'), '');
    IF v_ca_suggested_ledger IS NOT NULL AND (length(v_ca_suggested_ledger) > 120 OR v_ca_suggested_ledger ~ '[@<>\\|[:cntrl:]]' OR v_ca_suggested_ledger ~ '[0-9]{6,}') THEN v_ca_suggested_ledger := NULL; END IF;

    v_ca_compliance_tags := NULL;
    IF jsonb_typeof(p->'ca_compliance_tags') = 'array' THEN
      SELECT coalesce(array_agg(tag), ARRAY[]::text[]) INTO v_ca_compliance_tags
      FROM (
        SELECT nullif(btrim(elem), '') AS tag
        FROM jsonb_array_elements_text(p->'ca_compliance_tags') AS elem
        LIMIT 10
      ) tags
      WHERE tag IS NOT NULL AND length(tag) <= 48 AND tag !~ '[@<>\\|[:cntrl:]]';
    END IF;

    target_slug := trim(BOTH '-' FROM lower(regexp_replace(replace(coalesce(p->>'category_slug', ''), '&', 'and'), '[^a-zA-Z0-9]+', '-', 'g')));
    SELECT c.id INTO cat
    FROM public.categories c
    WHERE (c.workspace_id IS NULL OR c.workspace_id = doc.workspace_id)
      AND (
        lower(c.name) = lower(coalesce(p->>'category', ''))
        OR (target_slug <> '' AND trim(BOTH '-' FROM lower(regexp_replace(replace(c.name, '&', 'and'), '[^a-zA-Z0-9]+', '-', 'g'))) = target_slug)
      )
      AND EXISTS (
        SELECT 1 FROM public.transactions t
        WHERE t.document_id = doc.id AND t.workspace_id = doc.workspace_id AND t.statement_sequence = seq
          AND (c.kind::text = 'transfer' OR (c.kind::text = 'expense' AND t.direction::text = 'debit') OR (c.kind::text = 'income' AND t.direction::text = 'credit'))
      )
    ORDER BY (c.workspace_id IS NOT NULL) DESC, c.id
    LIMIT 1;

    SELECT EXISTS (
      SELECT 1 FROM public.statement_semantic_ai_attempts a
      WHERE a.document_id = doc.id AND a.source_sha256 = p_source_sha256 AND a.batch_id = p_batch_id
        AND a.statement_sequence = seq AND a.related_statement_sequence IS NOT NULL
    ) INTO local_match;
    IF local_match THEN cat := NULL; title := 'Possible bank adjustment'; END IF;
    IF title IS NULL AND cat IS NULL THEN CONTINUE; END IF;

    -- IMPORTANT: NEVER overwrite t.description or t.merchant_raw (audit evidence integrity).
    UPDATE public.transactions t
    SET
      transaction_label = coalesce(title, t.transaction_label),
      humanized_description = CASE WHEN coalesce(t.humanized_source, '') = 'manual_override' THEN t.humanized_description ELSE coalesce(title, t.humanized_description) END,
      merchant_name = CASE WHEN NOT local_match AND coalesce(t.merchant_name_source, '') NOT IN ('manual', 'merchant_memory', 'workspace_rule') THEN coalesce(counterparty, t.merchant_name) ELSE t.merchant_name END,
      merchant_name_source = CASE WHEN NOT local_match AND counterparty IS NOT NULL AND coalesce(t.merchant_name_source, '') NOT IN ('manual', 'merchant_memory', 'workspace_rule') THEN 'ai' ELSE t.merchant_name_source END,
      semantic_counterparty = CASE WHEN NOT local_match THEN coalesce(counterparty, t.semantic_counterparty) ELSE t.semantic_counterparty END,
      counterparty_name = CASE WHEN NOT local_match AND coalesce(t.humanized_source, '') <> 'manual_override' THEN coalesce(counterparty, t.counterparty_name) ELSE t.counterparty_name END,
      transaction_intent = coalesce(intent, t.transaction_intent),
      payment_rail = CASE WHEN NOT local_match THEN coalesce(v_payment_rail, t.payment_rail) ELSE t.payment_rail END,
      purpose_context = CASE WHEN NOT local_match THEN coalesce(v_purpose_context, t.purpose_context) ELSE t.purpose_context END,
      personal_cashflow_type = CASE WHEN NOT local_match THEN coalesce(v_cashflow_type, t.personal_cashflow_type) ELSE t.personal_cashflow_type END,
      personal_subcategory = CASE WHEN NOT local_match THEN coalesce(v_subcategory, t.personal_subcategory) ELSE t.personal_subcategory END,
      personal_is_subscription = CASE WHEN NOT local_match THEN coalesce(v_is_subscription, t.personal_is_subscription) ELSE t.personal_is_subscription END,
      ca_voucher_type = CASE WHEN NOT local_match THEN coalesce(v_ca_voucher_type, t.ca_voucher_type) ELSE t.ca_voucher_type END,
      ca_tally_primary_group = CASE WHEN NOT local_match THEN coalesce(v_ca_tally_group, t.ca_tally_primary_group) ELSE t.ca_tally_primary_group END,
      ca_suggested_ledger = CASE WHEN NOT local_match THEN coalesce(v_ca_suggested_ledger, t.ca_suggested_ledger) ELSE t.ca_suggested_ledger END,
      ca_compliance_tags = CASE WHEN NOT local_match THEN coalesce(v_ca_compliance_tags, t.ca_compliance_tags) ELSE t.ca_compliance_tags END,
      category_id = CASE WHEN t.category_id IS NULL THEN cat ELSE t.category_id END,
      category_source = CASE WHEN t.category_id IS NULL AND cat IS NOT NULL THEN 'ai' ELSE t.category_source END,
      category_confidence = CASE WHEN t.category_id IS NULL AND cat IS NOT NULL THEN conf ELSE t.category_confidence END,
      category_review_required = CASE
        WHEN t.category_id IS NULL AND cat IS NOT NULL THEN NOT (coalesce(conf, 0) >= 0.80 AND EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = doc.workspace_id AND w.workspace_type = 'personal'))
        ELSE t.category_review_required
      END,
      category_rationale = CASE WHEN t.category_id IS NULL AND cat IS NOT NULL AND reason IS NOT NULL THEN left(reason, 180) ELSE t.category_rationale END,
      ai_provider = CASE WHEN local_match THEN t.ai_provider ELSE coalesce(t.ai_provider, 'cloudflare_workers_ai') END,
      ai_model = CASE WHEN local_match THEN t.ai_model ELSE coalesce(t.ai_model, v_model) END,
      semantic_model = CASE WHEN local_match THEN t.semantic_model ELSE v_model END
    WHERE t.document_id = doc.id AND t.workspace_id = doc.workspace_id AND t.statement_sequence = seq
      AND (SELECT count(*) FROM public.transactions d WHERE d.document_id = doc.id AND d.workspace_id = doc.workspace_id AND d.statement_sequence = seq) = 1
      AND coalesce(t.humanized_source, '') <> 'manual_override'
      AND nullif(btrim(t.manual_description), '') IS NULL
      AND coalesce(t.merchant_name_source, '') NOT IN ('manual', 'merchant_memory', 'workspace_rule')
      AND coalesce(t.category_source, '') NOT IN ('user', 'manual', 'workspace_rule', 'merchant_memory');
    GET DIAGNOSTICS changed = row_count;
    saved := saved + changed;
  END LOOP;

  UPDATE public.statement_semantic_ai_attempts
  SET completed_at = now()
  WHERE document_id = doc.id AND source_sha256 = p_source_sha256 AND batch_id = p_batch_id AND completed_at IS NULL AND skipped_at IS NULL;
  RETURN saved;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_counterparty_label_on_name_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $label$
DECLARE
  prefix text;
  channel text;
  readable text;
  incoming boolean := new.direction::text = 'credit';
BEGIN
  -- Respect explicit directional transaction_label supplied in the same UPDATE.
  IF new.transaction_label IS DISTINCT FROM old.transaction_label
     AND nullif(btrim(new.transaction_label), '') IS NOT NULL THEN
    RETURN new;
  END IF;
  IF new.merchant_name IS NOT DISTINCT FROM old.merchant_name
     OR new.identity_type IS DISTINCT FROM 'counterparty'
     OR nullif(trim(new.merchant_name), '') IS NULL THEN
    RETURN new;
  END IF;
  IF new.merchant_name ~* '^BILL[[:space:]]+(NO[.]?[[:space:]]*)?[0-9.-]+([[:space:]]+[A-Z]*[0-9][A-Z0-9.-]*)?$' THEN
    RETURN new;
  END IF;
  IF new.transaction_type = 'refund' THEN
    prefix := CASE WHEN incoming THEN 'Card Refund From' ELSE 'Refund Paid To' END;
  ELSIF new.payment_rail IN ('upi','imps','neft','rtgs','wire','ach','sepa','faster_payments','bacs','uae_fts') THEN
    channel := CASE new.payment_rail
      WHEN 'wire' THEN 'Wire'
      WHEN 'faster_payments' THEN 'Faster Payment'
      WHEN 'uae_fts' THEN 'UAE FTS'
      ELSE upper(new.payment_rail)
    END;
    IF new.payment_rail = 'upi' THEN
      prefix := 'UPI Payment ' || CASE WHEN incoming THEN 'From' ELSE 'To' END;
    ELSE
      prefix := channel || ' Transfer ' || CASE WHEN incoming THEN 'From' ELSE 'To' END;
    END IF;
  ELSIF new.payment_rail = 'card' THEN
    prefix := CASE WHEN incoming THEN 'Card Refund From' ELSE 'Card Payment To' END;
  ELSIF new.payment_rail IN ('nach','direct_debit','standing_order','internet_banking') THEN
    IF new.payment_rail IN ('nach','direct_debit','standing_order') THEN
      prefix := CASE WHEN incoming THEN 'NACH Credit From' ELSE 'Auto-Debit To' END;
    ELSE
      prefix := CASE WHEN incoming THEN 'Online Credit From' ELSE 'Online Payment To' END;
    END IF;
  ELSIF new.payment_rail = 'cheque' THEN
    prefix := CASE WHEN incoming THEN 'Cheque Received From' ELSE 'Cheque Paid To' END;
  ELSIF nullif(old.merchant_name, '') IS NOT NULL AND strpos(coalesce(new.transaction_label, ''), old.merchant_name) > 0 THEN
    readable := replace(new.transaction_label, old.merchant_name, new.merchant_name);
    new.transaction_label := CASE WHEN char_length(readable) <= 200 THEN readable ELSE CASE WHEN incoming THEN 'Money Received' ELSE 'Payment' END END;
    RETURN new;
  ELSE
    RETURN new;
  END IF;
  readable := prefix || ' ' || trim(new.merchant_name);
  new.transaction_label := CASE WHEN char_length(readable) <= 200 THEN readable ELSE regexp_replace(prefix, ' (From|To)$', '') END;
  RETURN new;
END;
$label$;

CREATE OR REPLACE FUNCTION public.expire_processing_recovery(p_limit integer DEFAULT 100, p_job_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  item record;
  expired integer := 0;
BEGIN
  UPDATE public.processing_jobs
  SET input_secret_ciphertext = NULL, input_secret_nonce = NULL, input_secret_expires_at = NULL
  WHERE id IN (
    SELECT id FROM public.processing_jobs
    WHERE input_secret_expires_at <= now() AND input_secret_ciphertext IS NOT NULL
    ORDER BY input_secret_expires_at, id
    LIMIT greatest(1, least(coalesce(p_limit, 100), 200))
    FOR UPDATE SKIP LOCKED
  );

  FOR item IN
    SELECT j.id, j.document_id, j.workspace_id, d.storage_path, d.source_retention_hold,
           coalesce(nullif(btrim(d.error_code), ''), nullif(btrim(j.error_code), '')) AS prior_error_code,
           d.status::text AS prior_status
    FROM public.processing_jobs j
    JOIN public.documents d ON d.id = j.document_id AND d.workspace_id = j.workspace_id
    WHERE j.status <> 'completed' AND j.recovery_expires_at <= now()
      AND (p_job_id IS NULL OR j.id = p_job_id)
      AND (j.lease_until IS NULL OR j.lease_until <= now())
      AND NOT EXISTS (
        SELECT 1 FROM public.processing_jobs active
        WHERE active.document_id = d.id AND active.status::text = 'processing' AND active.lease_until > now()
      )
      AND (j.recovery_expired_at IS NULL OR
        (NOT d.source_retention_hold AND d.source_deleted_at IS NULL AND NOT EXISTS
          (SELECT 1 FROM public.statement_source_cleanup c WHERE c.document_id = d.id)))
    ORDER BY j.recovery_expires_at, j.id
    LIMIT greatest(1, least(coalesce(p_limit, 100), 200))
    FOR UPDATE OF j, d SKIP LOCKED
  LOOP
    UPDATE public.processing_jobs
    SET
      status = 'failed',
      stage = 'recovery_expired',
      recovery_expired_at = coalesce(recovery_expired_at, now()),
      error_code = 'recovery_window_expired',
      error_message = 'The recovery window expired. Upload a new copy to process this statement.',
      input_secret_ciphertext = NULL,
      input_secret_nonce = NULL,
      input_secret_expires_at = NULL,
      lease_until = NULL,
      worker_id = NULL
    WHERE id = item.id;

    UPDATE public.documents
    SET
      status = 'failed',
      password_required = false,
      error_code = 'recovery_window_expired',
      error_message = 'The recovery window expired. Upload a new copy to process this statement.',
      statement_metadata = coalesce(statement_metadata, '{}'::jsonb) ||
        CASE
          WHEN item.prior_error_code IS NOT NULL AND item.prior_error_code <> 'recovery_window_expired'
            THEN jsonb_build_object('expired_from_error_code', item.prior_error_code, 'expired_from_status', item.prior_status)
          ELSE jsonb_build_object('expired_from_status', item.prior_status)
        END
    WHERE id = item.document_id;

    IF NOT item.source_retention_hold THEN
      INSERT INTO public.statement_source_cleanup(document_id, job_id, storage_path, reason)
      SELECT item.document_id, item.id, item.storage_path, 'recovery_expired'
      WHERE EXISTS (SELECT 1 FROM public.documents d WHERE d.id = item.document_id AND d.source_deleted_at IS NULL)
      ON CONFLICT (document_id) DO NOTHING;

      DELETE FROM public.processing_chunks WHERE job_id = item.id;
      DELETE FROM public.processing_enrichment_batches WHERE job_id = item.id;
      DELETE FROM public.processing_partial_drafts WHERE job_id = item.id;
    END IF;
    expired := expired + 1;
  END LOOP;

  RETURN expired;
END;
$function$;
