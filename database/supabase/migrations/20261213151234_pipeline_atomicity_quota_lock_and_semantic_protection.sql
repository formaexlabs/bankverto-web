-- Pipeline atomicity, workspace quota row locks (FOR UPDATE), and semantic manual-edit protection.

-- 1. Rollback helper for failed multi-chunk finalizations (>150 rows where chunk K > 0 fails).
CREATE OR REPLACE FUNCTION public.rollback_partial_statement_finalization(
  p_document_id uuid,
  p_workspace_id uuid,
  p_source_sha256 text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  doc public.documents%rowtype;
  u public.document_usage%rowtype;
  v_owner uuid;
BEGIN
  IF p_document_id IS NULL OR p_workspace_id IS NULL THEN
    RETURN false;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_document_id::text));

  SELECT * INTO doc
  FROM public.documents
  WHERE id = p_document_id AND workspace_id = p_workspace_id
  FOR UPDATE;

  IF doc.id IS NULL OR doc.source_sha256 IS DISTINCT FROM p_source_sha256 THEN
    RETURN false;
  END IF;

  DELETE FROM public.ca_reconciliation_items
  WHERE workspace_id = p_workspace_id
    AND transaction_id IN (
      SELECT id FROM public.transactions
      WHERE document_id = p_document_id AND workspace_id = p_workspace_id
    );

  DELETE FROM public.transactions
  WHERE document_id = p_document_id AND workspace_id = p_workspace_id;

  SELECT * INTO u
  FROM public.document_usage
  WHERE document_id = p_document_id
  FOR UPDATE;

  IF u.document_id IS NOT NULL THEN
    IF coalesce(u.payg_pages, 0) > 0 THEN
      SELECT owner_id INTO v_owner FROM public.workspaces WHERE id = p_workspace_id;
      IF v_owner IS NOT NULL THEN
        INSERT INTO public.payg_credit_ledger(user_id, workspace_id, pages_delta, reason)
        VALUES (v_owner, p_workspace_id, u.payg_pages, 'processing_rollback');
      END IF;
    END IF;
    UPDATE public.document_usage
    SET pages = 0, payg_pages = 0
    WHERE document_id = p_document_id;
  END IF;

  UPDATE public.documents
  SET
    status = 'failed',
    error_code = 'partial_finalization_failed',
    error_message = 'Statement finalization failed partway through; no partial transactions were saved.',
    extracted_at = NULL,
    page_count = NULL
  WHERE id = p_document_id AND workspace_id = p_workspace_id;

  UPDATE public.processing_jobs
  SET
    status = 'failed',
    stage = 'failed',
    completed_at = NULL,
    lease_until = NULL,
    worker_id = NULL,
    error_code = 'partial_finalization_failed',
    error_message = 'Statement finalization failed partway through; no partial transactions were saved.'
  WHERE document_id = p_document_id AND workspace_id = p_workspace_id;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.rollback_partial_statement_finalization(uuid, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rollback_partial_statement_finalization(uuid, uuid, text) TO service_role;

-- 2. Atomic FOR UPDATE workspace locks during quota checks and multi-file upload preparation.
DROP FUNCTION IF EXISTS public.check_document_page_quota(uuid, integer);
CREATE OR REPLACE FUNCTION public.check_document_page_quota(p_document_id uuid, p_page_count integer)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  u public.document_usage%rowtype;
  doc public.documents%rowtype;
  p public.billing_plans%rowtype;
  v_owner uuid;
  v_used bigint := 0;
  v_pending bigint := 0;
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

  -- Serialize concurrent quota checks and multi-file upload reservations on the workspace row.
  PERFORM pg_advisory_xact_lock(hashtextextended(doc.workspace_id::text, 0));
  SELECT owner_id INTO v_owner FROM public.workspaces WHERE id = doc.workspace_id FOR UPDATE;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'document_not_found';
  END IF;

  SELECT * INTO u FROM public.document_usage WHERE document_id = p_document_id;
  IF u.document_id IS NOT NULL AND u.quota_reset_at IS NOT NULL THEN
    RETURN jsonb_build_object('allowed', true, 'remaining', null);
  END IF;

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
    PERFORM pg_advisory_xact_lock(hashtextextended(v_owner::text, 20261213));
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

    SELECT coalesce(sum(d.page_count), 0) INTO v_pending
    FROM public.documents d
    JOIN public.workspaces wu ON wu.id = d.workspace_id
    JOIN public.billing_plans bp ON bp.id = public.effective_workspace_plan(wu.id)
    WHERE d.id <> p_document_id
      AND wu.owner_id = v_owner
      AND wu.workspace_type = 'ca'
      AND bp.code = 'ca_free'
      AND d.status::text IN ('uploaded', 'queued')
      AND d.page_count IS NOT NULL;
  ELSE
    SELECT coalesce(sum(du.pages), 0) INTO v_used
    FROM public.document_usage du
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.document_id <> p_document_id
      AND du.quota_reset_at IS NULL
      AND du.workspace_id = doc.workspace_id
      AND du.period_start = coalesce(u.period_start, date_trunc('month', now() at time zone 'UTC')::date)
      AND (d.id IS NULL OR d.status::text IN ('completed', 'processing'));

    SELECT coalesce(sum(d.page_count), 0) INTO v_pending
    FROM public.documents d
    WHERE d.id <> p_document_id
      AND d.workspace_id = doc.workspace_id
      AND d.status::text IN ('uploaded', 'queued')
      AND d.page_count IS NOT NULL;
  END IF;
  v_used := v_used + v_pending;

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
  SELECT owner_id INTO v_owner FROM public.workspaces WHERE id = u.workspace_id FOR UPDATE;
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
    RETURN;
  END IF;

  SELECT * INTO p FROM public.billing_plans WHERE id = public.effective_workspace_plan(u.workspace_id);
  IF p.id IS NULL THEN
    RAISE EXCEPTION 'plan_unavailable';
  END IF;

  v_limit := CASE
    WHEN p.code = 'personal_free' AND coalesce(p.page_limit, 0) <= 0 THEN 15
    WHEN p.code = 'ca_free' AND coalesce(p.page_limit, 0) <= 0 THEN 25
    ELSE p.page_limit
  END;

  IF p.code = 'ca_free' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_owner::text, 20261213));
    SELECT coalesce(sum(
      CASE
        WHEN d.id IS NULL OR d.status::text IN ('completed', 'processing') THEN coalesce(du.pages, 0)
        WHEN d.status::text IN ('uploaded', 'queued') THEN coalesce(d.page_count, 0)
        ELSE 0
      END
    ), 0) INTO v_used_others
    FROM public.document_usage du
    JOIN public.workspaces wu ON wu.id = du.workspace_id
    JOIN public.billing_plans bp ON bp.id = public.effective_workspace_plan(wu.id)
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.document_id <> p_document_id
      AND du.quota_reset_at IS NULL
      AND wu.owner_id = v_owner
      AND wu.workspace_type = 'ca'
      AND du.period_start = u.period_start
      AND bp.code = 'ca_free';
  ELSE
    SELECT coalesce(sum(
      CASE
        WHEN d.id IS NULL OR d.status::text IN ('completed', 'processing') THEN coalesce(du.pages, 0)
        WHEN d.status::text IN ('uploaded', 'queued') THEN coalesce(d.page_count, 0)
        ELSE 0
      END
    ), 0) INTO v_used_others
    FROM public.document_usage du
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.document_id <> p_document_id
      AND du.quota_reset_at IS NULL
      AND du.workspace_id = u.workspace_id
      AND du.period_start = u.period_start;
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

CREATE OR REPLACE FUNCTION public.prepare_statement_upload(
  p_document_id uuid,
  p_workspace_id uuid,
  p_filename text,
  p_mime_type text,
  p_byte_size bigint,
  p_sha256 text,
  p_client_id uuid DEFAULT NULL::uuid,
  p_request_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare d public.documents; j public.processing_jobs; w public.workspaces; token text; present boolean; canonical_mime text;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 if p_document_id is null or p_workspace_id is null then raise exception 'invalid_upload'; end if;
 if p_filename is null or length(p_filename) not between 1 and 240 or p_filename ~ '[[:cntrl:]/\\]' then raise exception 'invalid_filename'; end if;
 canonical_mime:=case lower(substring(p_filename from '[.]([^.]+)$')) when 'pdf' then 'application/pdf' when 'csv' then 'text/csv' when 'png' then 'image/png' when 'jpg' then 'image/jpeg' when 'jpeg' then 'image/jpeg'
    when 'ofx' then 'application/x-ofx'
    when 'qfx' then 'application/x-qfx'
    when 'xml' then 'application/xml'
    when 'mt940' then 'application/x-mt940'
    when 'sta' then 'application/x-mt940'
    when 'xlsx' then 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    when 'xls' then 'application/vnd.ms-excel' else null end;
 if canonical_mime is null or p_mime_type is distinct from canonical_mime or p_byte_size is null or p_byte_size not between 1 and 26214400 or p_sha256 is null or p_sha256 !~ '^[a-f0-9]{64}$' then raise exception 'invalid_upload'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_workspace_id::text, 0));
 select * into w from workspaces where id=p_workspace_id for update;
 if w.id is null or not public.is_workspace_member(w.id) then raise exception 'workspace_access_denied'; end if;
 if w.workspace_type='personal' then
  if w.owner_id is distinct from auth.uid() or p_client_id is not null or p_request_id is not null then raise exception 'workspace_access_denied'; end if;
 elsif w.workspace_type='ca' then
  if p_client_id is null or not exists(select 1 from ca_clients where id=p_client_id and workspace_id=w.id and status='active') or not public.can_access_ca_client(p_client_id) then raise exception 'client_access_denied'; end if;
  if p_request_id is not null and not exists(select 1 from ca_document_requests where id=p_request_id and workspace_id=w.id and client_id=p_client_id and status in ('open','submitted')) then raise exception 'request_access_denied'; end if;
 else raise exception 'workspace_access_denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_document_id::text,1));
 select * into d from documents where id=p_document_id for update;
 if d.id is null then
  insert into documents(id,workspace_id,uploaded_by,storage_path,original_filename,mime_type,byte_size,status,source_sha256,upload_expires_at,upload_request_id)
  values(p_document_id,w.id,auth.uid(),w.id::text||'/'||p_document_id::text||'/'||regexp_replace(p_filename,'[^a-zA-Z0-9._-]','_','g'),p_filename,canonical_mime,p_byte_size,'uploaded',p_sha256,now()+interval '24 hours',p_request_id)
  returning * into d;
  if p_client_id is not null then perform public.assign_ca_document_client(d.id,p_client_id); end if;
  insert into processing_jobs(document_id,workspace_id,status,stage,idempotency_key,attempts,progress)
  values(d.id,w.id,'queued','awaiting_upload',d.id::text,0,0) returning * into j;
 else
  if d.uploaded_by is distinct from auth.uid() or d.workspace_id<>w.id or d.source_sha256 is distinct from p_sha256 or d.byte_size is distinct from p_byte_size or d.original_filename is distinct from p_filename or d.mime_type is distinct from canonical_mime or d.upload_request_id is distinct from p_request_id
  or (p_client_id is not null and not exists(select 1 from client_documents where document_id=d.id and client_id=p_client_id)) then raise exception 'upload_identity_mismatch'; end if;
  select * into j from processing_jobs where document_id=d.id order by created_at desc limit 1;
  if j.id is null then raise exception 'upload_job_missing'; end if;
 end if;
 select exists(select 1 from storage.objects where bucket_id='bank-statements' and name=d.storage_path) into present;
 if not present and (d.upload_expires_at<=now() or d.status<>'uploaded') then raise exception 'upload_session_expired'; end if;
 if j.status='queued' then
  token:=public.prepare_processing_dispatch(j.id);
  update private.processing_dispatch_tokens set expires_at=greatest(expires_at,d.upload_expires_at+interval '2 hours') where job_id=j.id;
 end if;
 return jsonb_build_object('documentId',d.id,'jobId',j.id,'storagePath',d.storage_path,'uploaded',present,'status',j.status,'dispatchToken',token);
end;
$function$;

DROP FUNCTION IF EXISTS public.prepare_account_consented_statement_upload(uuid, uuid, text, text, bigint, text, text, uuid, uuid, boolean);
CREATE OR REPLACE FUNCTION public.prepare_account_consented_statement_upload(
  p_document_id uuid,
  p_workspace_id uuid,
  p_filename text,
  p_mime_type text,
  p_byte_size bigint,
  p_sha256 text,
  p_notice_version text,
  p_client_id uuid,
  p_request_id uuid,
  p_semantic_available boolean,
  p_page_count integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_result jsonb;
  v_new boolean;
  v_opted_out boolean;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'authentication_required';
  END IF;
  IF p_notice_version IS NULL OR p_notice_version = '2026-11-25-unified-semantic-1' THEN
    RAISE EXCEPTION 'processing_notice_required';
  END IF;
  IF p_page_count IS NOT NULL AND (p_page_count < 1 OR p_page_count > 2000) THEN
    RAISE EXCEPTION 'invalid_page_count';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_user::text, 20261126));
  IF p_workspace_id IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(p_workspace_id::text, 0));
    PERFORM 1 FROM public.workspaces WHERE id = p_workspace_id FOR UPDATE;
  END IF;

  v_new := NOT EXISTS (SELECT 1 FROM public.documents WHERE id = p_document_id);
  v_result := public.prepare_consented_statement_upload(
    p_document_id, p_workspace_id, p_filename, p_mime_type,
    p_byte_size, p_sha256, p_notice_version, p_client_id, p_request_id
  );

  IF v_new AND p_page_count IS NOT NULL THEN
    PERFORM public.check_document_page_quota(p_document_id, p_page_count);
    UPDATE public.documents
    SET page_count = p_page_count
    WHERE id = p_document_id AND page_count IS NULL;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.account_semantic_preferences p
    WHERE p.user_id = v_user AND p.enabled = false
  ) INTO v_opted_out;

  IF v_new AND p_semantic_available IS TRUE AND p_notice_version IN ('2026-11-22-groq-vision-6', '2026-11-27-grid-ai-1') AND NOT v_opted_out THEN
    INSERT INTO public.account_semantic_preferences (user_id, enabled, notice_version)
    VALUES (v_user, true, '2026-11-26-account-semantic-1')
    ON CONFLICT (user_id) DO NOTHING;
    INSERT INTO public.document_processing_consents (document_id, user_id, notice_version)
    VALUES (p_document_id, v_user, '2026-11-25-unified-semantic-1')
    ON CONFLICT DO NOTHING;
    INSERT INTO public.statement_semantic_dispatch (document_id)
    VALUES (p_document_id)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.prepare_account_consented_statement_upload(uuid, uuid, text, text, bigint, text, text, uuid, uuid, boolean, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_account_consented_statement_upload(uuid, uuid, text, text, bigint, text, text, uuid, uuid, boolean, integer) TO authenticated;

-- 3. Protect manual user edits (reviewed_at IS NOT NULL or category_source = 'manual') and exit cleanly if parent document deleted mid-job.
CREATE OR REPLACE FUNCTION public.claim_statement_semantic_context_batch(p_document_id uuid, p_dispatch_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
  doc public.documents%rowtype;
  b uuid := gen_random_uuid();
  payload jsonb;
  workspace_kind text;
BEGIN
  SELECT * INTO doc FROM public.documents WHERE id = p_document_id AND status = 'completed' FOR UPDATE;
  IF NOT FOUND OR doc.id IS NULL OR doc.source_sha256 IS NULL OR doc.source_sha256 !~ '^[0-9a-f]{64}$' THEN
    RETURN NULL;
  END IF;
  SELECT w.workspace_type INTO workspace_kind FROM public.workspaces w WHERE w.id = doc.workspace_id;
  IF workspace_kind IS NULL THEN
    RETURN NULL;
  END IF;
  PERFORM public.assert_financial_document_unlocked(doc.id);
  PERFORM 1 FROM public.statement_semantic_dispatch q WHERE q.document_id = doc.id AND q.dispatch_id = p_dispatch_id AND q.state = 'running' AND q.lease_until > clock_timestamp() FOR UPDATE;
  IF NOT FOUND OR NOT public.statement_semantic_consent_valid(doc.id) THEN
    RAISE EXCEPTION 'semantic_dispatch_or_consent_invalid';
  END IF;
  WITH eligible AS (
    SELECT t.statement_sequence
    FROM public.transactions t
    WHERE t.document_id = doc.id AND t.workspace_id = doc.workspace_id
      AND t.statement_sequence BETWEEN 1 AND 10000
      AND t.direction::text IN ('debit', 'credit')
      AND t.reviewed_at IS NULL
      AND nullif(btrim(t.manual_description), '') IS NULL
      AND coalesce(t.merchant_name_source, '') NOT IN ('manual', 'merchant_memory', 'workspace_rule')
      AND coalesce(t.category_source, '') NOT IN ('user', 'manual', 'workspace_rule', 'merchant_memory')
      AND NOT EXISTS (
        SELECT 1 FROM public.statement_semantic_ai_attempts a
        WHERE a.document_id = doc.id AND a.source_sha256 = doc.source_sha256 AND a.statement_sequence = t.statement_sequence
      )
    ORDER BY t.statement_sequence
    LIMIT 60
  ), claimed AS (
    INSERT INTO public.statement_semantic_ai_attempts(document_id, source_sha256, statement_sequence, batch_id, related_statement_sequence)
    SELECT doc.id, doc.source_sha256, e.statement_sequence, b, null FROM eligible e
    ON CONFLICT DO NOTHING
    RETURNING statement_sequence, related_statement_sequence
  )
  SELECT jsonb_agg(
    jsonb_build_object(
      'statement_sequence', t.statement_sequence,
      'direction', t.direction::text,
      'narration', left(coalesce(nullif(btrim(t.merchant_raw), ''), t.description, ''), 1500),
      'amount', t.amount::text,
      'currency', t.currency,
      'possible_adjustment', c.related_statement_sequence IS NOT NULL
    )
    ORDER BY t.statement_sequence
  ) INTO payload
  FROM claimed c
  JOIN public.transactions t
    ON t.document_id = doc.id AND t.workspace_id = doc.workspace_id AND t.statement_sequence = c.statement_sequence;

  IF payload IS NULL THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('source_sha256', doc.source_sha256, 'batch_id', b, 'workspace_type', workspace_kind, 'rows', payload);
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
  IF NOT FOUND OR doc.id IS NULL OR p_source_sha256 IS NULL OR doc.source_sha256 IS DISTINCT FROM p_source_sha256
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
          AND t.reviewed_at IS NULL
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
      AND t.reviewed_at IS NULL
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

CREATE OR REPLACE FUNCTION public.finish_statement_semantic_dispatch(p_document_id uuid, p_dispatch_id uuid, p_outcome text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
  next_state text;
BEGIN
  PERFORM 1 FROM public.documents WHERE id = p_document_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF p_outcome IS NULL OR p_outcome NOT IN ('continue', 'complete', 'interrupted', 'consent_required', 'disabled', 'stale') THEN
    RAISE EXCEPTION 'invalid_semantic_dispatch_outcome';
  END IF;
  next_state := CASE WHEN p_outcome = 'continue' THEN 'pending' WHEN p_outcome = 'complete' THEN 'done' ELSE 'interrupted' END;
  IF p_outcome = 'complete' AND EXISTS (
    SELECT 1
    FROM public.transactions t
    JOIN public.documents d ON d.id = t.document_id AND d.workspace_id = t.workspace_id
    WHERE d.id = p_document_id
      AND t.statement_sequence BETWEEN 1 AND 10000
      AND t.direction::text IN ('debit', 'credit')
      AND t.reviewed_at IS NULL
      AND nullif(btrim(t.manual_description), '') IS NULL
      AND coalesce(t.merchant_name_source, '') NOT IN ('manual', 'merchant_memory', 'workspace_rule')
      AND coalesce(t.category_source, '') NOT IN ('user', 'manual', 'workspace_rule', 'merchant_memory')
      AND NOT EXISTS (
        SELECT 1 FROM public.statement_semantic_ai_attempts a
        WHERE a.document_id = d.id AND a.source_sha256 = d.source_sha256 AND a.statement_sequence = t.statement_sequence
      )
      AND (
        SELECT count(*) FROM public.transactions x
        WHERE x.document_id = d.id AND x.workspace_id = d.workspace_id AND x.statement_sequence = t.statement_sequence
      ) = 1
  ) THEN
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
  UPDATE public.statement_semantic_dispatch
  SET state = next_state, dispatch_id = null, lease_until = null, updated_at = now()
  WHERE document_id = p_document_id AND dispatch_id = p_dispatch_id AND state = 'running' AND lease_until > clock_timestamp();
  RETURN FOUND;
END;
$function$;
