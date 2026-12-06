-- Bankverto v3.0 Forward Migration
-- Extends existing real tables/RPCs for:
-- 1. Processing diagnostics (last_error_detail) & 500-page micro-batch support
-- 2. 3-layer transaction humanization with manual_override protection & CA query flags
-- 3. Recurring subscription detection, 1-click revoke & suppression persistence
-- 4. CA client PAN/GSTIN, default FY & per-client bank accounts
-- 5. Dual-account Cloudflare Workers AI daily Neuron tracking
-- 6. Updated Personal & CA pricing tiers, 3 PAYG packs & account caps

-- 1. Processing diagnostics & 500-page support
ALTER TABLE public.processing_jobs
  ADD COLUMN IF NOT EXISTS last_error_detail jsonb;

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

-- 2. 3-Layer Transaction Humanization & Manual Override Lock
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS raw_narration text,
  ADD COLUMN IF NOT EXISTS humanized_description text,
  ADD COLUMN IF NOT EXISTS counterparty_name text,
  ADD COLUMN IF NOT EXISTS transaction_intent text,
  ADD COLUMN IF NOT EXISTS humanized_source text NOT NULL DEFAULT 'ai_gemma4',
  ADD COLUMN IF NOT EXISTS ca_flagged_for_query boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'transactions_humanized_source_check'
  ) THEN
    ALTER TABLE public.transactions
      ADD CONSTRAINT transactions_humanized_source_check
      CHECK (humanized_source IN ('ai_gemma4', 'workspace_rule', 'manual_override'));
  END IF;
END $$;

UPDATE public.transactions
SET
  raw_narration = coalesce(raw_narration, merchant_raw, description),
  humanized_description = coalesce(humanized_description, manual_description, transaction_label, description),
  counterparty_name = coalesce(counterparty_name, merchant_name, semantic_counterparty),
  humanized_source = CASE WHEN nullif(btrim(manual_description), '') IS NOT NULL THEN 'manual_override' ELSE humanized_source END
WHERE raw_narration IS NULL OR humanized_description IS NULL;

CREATE OR REPLACE FUNCTION public.update_transaction_review(p_transaction_id uuid, p_patch jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_tx public.transactions%rowtype;
  v_workspace_type text;
  v_owner uuid;
  v_category uuid;
  v_merchant_name text;
  v_description text;
  v_manual_description text;
  v_humanized_description text;
  v_review boolean;
  v_flagged boolean;
  v_result jsonb;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'authentication_required' USING errcode = '42501'; END IF;
  IF p_transaction_id IS NULL OR p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' OR NOT EXISTS (SELECT 1 FROM jsonb_object_keys(p_patch)) THEN
    RAISE EXCEPTION 'invalid_transaction_patch';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_patch) k WHERE k NOT IN ('merchant_name', 'description', 'manual_description', 'humanized_description', 'category_id', 'review_required', 'ca_flagged_for_query')) THEN
    RAISE EXCEPTION 'invalid_transaction_patch';
  END IF;

  SELECT * INTO v_tx FROM public.transactions WHERE id = p_transaction_id FOR UPDATE;
  IF v_tx.id IS NULL THEN RAISE EXCEPTION 'transaction_not_found' USING errcode = 'P0002'; END IF;

  SELECT workspace_type, owner_id INTO v_workspace_type, v_owner FROM public.workspaces WHERE id = v_tx.workspace_id;
  IF v_workspace_type = 'personal' THEN
    IF v_owner IS DISTINCT FROM v_user AND NOT public.is_admin() THEN RAISE EXCEPTION 'transaction_access_denied' USING errcode = '42501'; END IF;
  ELSIF v_workspace_type = 'ca' THEN
    IF NOT public.is_ca_workspace_manager(v_tx.workspace_id) AND NOT public.is_admin() THEN RAISE EXCEPTION 'transaction_access_denied' USING errcode = '42501'; END IF;
  ELSE
    RAISE EXCEPTION 'transaction_access_denied' USING errcode = '42501';
  END IF;

  IF p_patch ? 'merchant_name' THEN
    IF jsonb_typeof(p_patch->'merchant_name') <> 'string' THEN RAISE EXCEPTION 'invalid_merchant_name'; END IF;
    v_merchant_name := trim(p_patch->>'merchant_name');
    IF length(v_merchant_name) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'invalid_merchant_name'; END IF;
  END IF;

  IF p_patch ? 'description' THEN
    IF jsonb_typeof(p_patch->'description') <> 'string' THEN RAISE EXCEPTION 'invalid_description'; END IF;
    v_description := p_patch->>'description';
    IF length(v_description) > 2000 THEN RAISE EXCEPTION 'invalid_description'; END IF;
  END IF;

  IF p_patch ? 'manual_description' THEN
    IF jsonb_typeof(p_patch->'manual_description') NOT IN ('string', 'null') THEN RAISE EXCEPTION 'invalid_description'; END IF;
    v_manual_description := nullif(btrim(p_patch->>'manual_description'), '');
    IF jsonb_typeof(p_patch->'manual_description') = 'string' AND (v_manual_description IS NULL OR length(v_manual_description) > 2000) THEN RAISE EXCEPTION 'invalid_description'; END IF;
  END IF;

  IF p_patch ? 'humanized_description' THEN
    IF jsonb_typeof(p_patch->'humanized_description') NOT IN ('string', 'null') THEN RAISE EXCEPTION 'invalid_description'; END IF;
    v_humanized_description := nullif(btrim(p_patch->>'humanized_description'), '');
    IF jsonb_typeof(p_patch->'humanized_description') = 'string' AND (v_humanized_description IS NULL OR length(v_humanized_description) > 2000) THEN RAISE EXCEPTION 'invalid_description'; END IF;
  END IF;

  IF p_patch ? 'review_required' THEN
    IF jsonb_typeof(p_patch->'review_required') <> 'boolean' THEN RAISE EXCEPTION 'invalid_review_flag'; END IF;
    v_review := (p_patch->>'review_required')::boolean;
  END IF;

  IF p_patch ? 'ca_flagged_for_query' THEN
    IF jsonb_typeof(p_patch->'ca_flagged_for_query') <> 'boolean' THEN RAISE EXCEPTION 'invalid_review_flag'; END IF;
    v_flagged := (p_patch->>'ca_flagged_for_query')::boolean;
  END IF;

  IF p_patch ? 'category_id' THEN
    IF jsonb_typeof(p_patch->'category_id') = 'null' THEN
      v_category := NULL;
    ELSIF jsonb_typeof(p_patch->'category_id') = 'string' AND (p_patch->>'category_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
      v_category := (p_patch->>'category_id')::uuid;
      IF NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.id = v_category AND (c.workspace_id IS NULL OR c.workspace_id = v_tx.workspace_id)) THEN
        RAISE EXCEPTION 'category_not_available';
      END IF;
    ELSE
      RAISE EXCEPTION 'invalid_category';
    END IF;
  END IF;

  UPDATE public.transactions t
  SET
    merchant_name = CASE WHEN p_patch ? 'merchant_name' THEN v_merchant_name ELSE t.merchant_name END,
    counterparty_name = CASE WHEN p_patch ? 'merchant_name' THEN v_merchant_name ELSE t.counterparty_name END,
    merchant_name_source = CASE WHEN p_patch ? 'merchant_name' THEN 'manual' ELSE t.merchant_name_source END,
    merchant_name_confidence = CASE WHEN p_patch ? 'merchant_name' THEN 1 ELSE t.merchant_name_confidence END,
    merchant_name_incomplete = CASE WHEN p_patch ? 'merchant_name' THEN false ELSE t.merchant_name_incomplete END,
    description = CASE WHEN p_patch ? 'description' THEN v_description ELSE t.description END,
    manual_description = CASE
      WHEN p_patch ? 'humanized_description' THEN v_humanized_description
      WHEN p_patch ? 'manual_description' THEN v_manual_description
      ELSE t.manual_description
    END,
    humanized_description = CASE
      WHEN p_patch ? 'humanized_description' THEN coalesce(v_humanized_description, t.transaction_label, t.description)
      WHEN p_patch ? 'manual_description' THEN coalesce(v_manual_description, t.transaction_label, t.description)
      ELSE t.humanized_description
    END,
    humanized_source = CASE
      WHEN (p_patch ? 'humanized_description' AND v_humanized_description IS NOT NULL)
        OR (p_patch ? 'manual_description' AND v_manual_description IS NOT NULL) THEN 'manual_override'
      WHEN (p_patch ? 'humanized_description' AND v_humanized_description IS NULL)
        OR (p_patch ? 'manual_description' AND v_manual_description IS NULL) THEN 'ai_gemma4'
      ELSE t.humanized_source
    END,
    category_id = CASE WHEN p_patch ? 'category_id' THEN v_category ELSE t.category_id END,
    category_source = CASE WHEN p_patch ? 'category_id' THEN 'manual' ELSE t.category_source END,
    category_confidence = CASE WHEN p_patch ? 'category_id' AND v_category IS NOT NULL THEN 1 WHEN p_patch ? 'category_id' THEN NULL ELSE t.category_confidence END,
    category_review_required = CASE WHEN p_patch ? 'category_id' THEN v_category IS NULL ELSE t.category_review_required END,
    category_rationale = CASE WHEN p_patch ? 'category_id' AND v_category IS NOT NULL THEN 'Confirmed manually in the transaction ledger' WHEN p_patch ? 'category_id' THEN 'Category cleared manually' ELSE t.category_rationale END,
    ca_flagged_for_query = CASE WHEN p_patch ? 'ca_flagged_for_query' THEN v_flagged ELSE t.ca_flagged_for_query END
  WHERE t.id = v_tx.id;

  IF p_patch ? 'review_required' THEN
    UPDATE public.transactions SET review_required = v_review WHERE id = v_tx.id;
  END IF;

  SELECT jsonb_build_object(
    'id', t.id, 'raw_narration', coalesce(t.raw_narration, t.merchant_raw),
    'merchant_raw', t.merchant_raw, 'merchant_name', t.merchant_name,
    'counterparty_name', t.counterparty_name, 'merchant_name_source', t.merchant_name_source,
    'description', t.description, 'transaction_label', t.transaction_label,
    'manual_description', t.manual_description, 'humanized_description', t.humanized_description,
    'humanized_source', t.humanized_source, 'ca_flagged_for_query', t.ca_flagged_for_query,
    'category_id', t.category_id, 'category_source', t.category_source,
    'review_required', t.review_required
  ) INTO v_result
  FROM public.transactions t WHERE t.id = v_tx.id;

  RETURN v_result;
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
  cat uuid;
  saved integer := 0;
  changed integer;
  local_match boolean;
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
    conf := NULL;
    IF title IS NULL OR length(title) NOT BETWEEN 2 AND 200 OR title ~ '[@<>/\\|[:cntrl:]]' OR title ~ '[0-9]{4,}|([0-9][ -]*){6,}' THEN title := NULL; END IF;
    IF p->'is_p2p' IS DISTINCT FROM 'false'::jsonb OR counterparty IS NULL OR length(counterparty) NOT BETWEEN 2 AND 72 OR counterparty ~ '[@<>/\\|[:cntrl:]]' OR counterparty ~ '[0-9]{4,}|([0-9][ -]*){6,}' THEN counterparty := NULL; END IF;
    IF jsonb_typeof(p->'confidence') = 'number' THEN conf := (p->>'confidence')::numeric; IF conf NOT BETWEEN 0 AND 1 THEN conf := NULL; END IF; END IF;
    SELECT c.id INTO cat FROM public.categories c
    WHERE c.workspace_id IS NULL AND c.name <> 'Other'
      AND (c.name = p->>'category' OR lower(regexp_replace(c.name, '[^a-zA-Z0-9]+', '-', 'g')) = lower(p->>'category_slug'))
      AND EXISTS (SELECT 1 FROM public.transactions t WHERE t.document_id = doc.id AND t.workspace_id = doc.workspace_id AND t.statement_sequence = seq AND (c.kind::text = 'transfer' OR (c.kind::text = 'expense' AND t.direction::text = 'debit') OR (c.kind::text = 'income' AND t.direction::text = 'credit')))
    ORDER BY c.id LIMIT 1;
    SELECT EXISTS (SELECT 1 FROM public.statement_semantic_ai_attempts a WHERE a.document_id = doc.id AND a.source_sha256 = p_source_sha256 AND a.batch_id = p_batch_id AND a.statement_sequence = seq AND a.related_statement_sequence IS NOT NULL) INTO local_match;
    IF local_match THEN cat := NULL; title := 'Possible bank adjustment'; END IF;
    IF title IS NULL AND cat IS NULL THEN CONTINUE; END IF;
    UPDATE public.transactions t
    SET
      transaction_label = coalesce(title, t.transaction_label),
      humanized_description = CASE WHEN t.humanized_source = 'manual_override' THEN t.humanized_description ELSE coalesce(title, t.humanized_description) END,
      description = coalesce(title, t.description),
      semantic_counterparty = CASE WHEN NOT local_match THEN coalesce(counterparty, t.semantic_counterparty) ELSE t.semantic_counterparty END,
      counterparty_name = CASE WHEN NOT local_match AND t.humanized_source <> 'manual_override' THEN coalesce(counterparty, t.counterparty_name) ELSE t.counterparty_name END,
      transaction_intent = coalesce(intent, t.transaction_intent),
      category_id = CASE WHEN t.category_id IS NULL AND t.category_source IS NULL THEN cat ELSE t.category_id END,
      category_source = CASE WHEN t.category_id IS NULL AND t.category_source IS NULL AND cat IS NOT NULL THEN 'ai' ELSE t.category_source END,
      category_confidence = CASE WHEN t.category_id IS NULL AND t.category_source IS NULL AND cat IS NOT NULL THEN conf ELSE t.category_confidence END,
      category_review_required = CASE WHEN t.category_id IS NULL AND t.category_source IS NULL AND cat IS NOT NULL THEN NOT (coalesce(conf, 0) >= 0.85 AND EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = doc.workspace_id AND w.workspace_type = 'personal')) ELSE t.category_review_required END,
      category_rationale = CASE WHEN t.category_id IS NULL AND t.category_source IS NULL AND cat IS NOT NULL AND coalesce(conf, 0) < 0.60 THEN left(reason, 180) ELSE t.category_rationale END,
      ai_provider = CASE WHEN local_match THEN t.ai_provider ELSE coalesce(t.ai_provider, 'cloudflare_workers_ai') END,
      ai_model = CASE WHEN local_match THEN t.ai_model ELSE coalesce(t.ai_model, '@cf/google/gemma-4-26b-a4b-it') END,
      semantic_model = CASE WHEN local_match THEN t.semantic_model ELSE '@cf/google/gemma-4-26b-a4b-it' END
    WHERE t.document_id = doc.id AND t.workspace_id = doc.workspace_id AND t.statement_sequence = seq
      AND (SELECT count(*) FROM public.transactions d WHERE d.document_id = doc.id AND d.workspace_id = doc.workspace_id AND d.statement_sequence = seq) = 1
      AND t.humanized_source <> 'manual_override'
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

-- 3. Recurring Subscriptions & 1-Click Revoke/Suppression Persistence
CREATE TABLE IF NOT EXISTS public.recurring_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  account_id uuid REFERENCES public.financial_accounts(id) ON DELETE SET NULL,
  merchant_pattern_key text NOT NULL CHECK (length(btrim(merchant_pattern_key)) BETWEEN 1 AND 200),
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 200),
  billing_cycle text NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'quarterly', 'yearly', 'custom')),
  average_amount numeric(14, 2) NOT NULL CHECK (average_amount >= 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency ~ '^[A-Z]{3}$'),
  last_charged_at date NOT NULL,
  next_expected_at date,
  payment_rail text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'cancelled')),
  revoked_at timestamptz,
  revoke_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, merchant_pattern_key)
);

CREATE INDEX IF NOT EXISTS recurring_subscriptions_user_status_idx
  ON public.recurring_subscriptions(user_id, status, last_charged_at DESC);

ALTER TABLE public.recurring_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.recurring_subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.recurring_subscriptions TO authenticated;
GRANT ALL ON public.recurring_subscriptions TO service_role;

DROP POLICY IF EXISTS recurring_subscriptions_owner_select ON public.recurring_subscriptions;
CREATE POLICY recurring_subscriptions_owner_select ON public.recurring_subscriptions
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.user_subscription_suppressions (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  merchant_pattern_key text NOT NULL CHECK (length(btrim(merchant_pattern_key)) BETWEEN 1 AND 200),
  suppressed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, merchant_pattern_key)
);

ALTER TABLE public.user_subscription_suppressions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_subscription_suppressions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_subscription_suppressions TO authenticated;
GRANT ALL ON public.user_subscription_suppressions TO service_role;

DROP POLICY IF EXISTS user_subscription_suppressions_owner_select ON public.user_subscription_suppressions;
CREATE POLICY user_subscription_suppressions_owner_select ON public.user_subscription_suppressions
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.revoke_personal_subscription(p_subscription_id uuid, p_reason text DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_sub public.recurring_subscriptions%rowtype;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'authentication_required' USING errcode = '42501'; END IF;
  SELECT * INTO v_sub FROM public.recurring_subscriptions WHERE id = p_subscription_id AND user_id = v_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'subscription_not_found' USING errcode = 'P0002'; END IF;

  UPDATE public.recurring_subscriptions
  SET status = 'revoked',
      revoked_at = now(),
      revoke_reason = nullif(btrim(coalesce(p_reason, '')), ''),
      updated_at = now()
  WHERE id = v_sub.id;

  INSERT INTO public.user_subscription_suppressions (user_id, merchant_pattern_key)
  VALUES (v_user, v_sub.merchant_pattern_key)
  ON CONFLICT (user_id, merchant_pattern_key) DO UPDATE SET suppressed_at = now();

  INSERT INTO public.audit_logs (workspace_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_sub.workspace_id, v_user, 'personal_subscription_revoked', 'recurring_subscription', v_sub.id,
          jsonb_build_object('merchant_pattern_key', v_sub.merchant_pattern_key, 'reason', nullif(btrim(coalesce(p_reason, '')), '')));

  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.revoke_personal_subscription(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_personal_subscription(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.restore_personal_subscription(p_subscription_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_sub public.recurring_subscriptions%rowtype;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'authentication_required' USING errcode = '42501'; END IF;
  SELECT * INTO v_sub FROM public.recurring_subscriptions WHERE id = p_subscription_id AND user_id = v_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'subscription_not_found' USING errcode = 'P0002'; END IF;

  UPDATE public.recurring_subscriptions
  SET status = 'active', revoked_at = NULL, revoke_reason = NULL, updated_at = now()
  WHERE id = v_sub.id;

  DELETE FROM public.user_subscription_suppressions
  WHERE user_id = v_user AND merchant_pattern_key = v_sub.merchant_pattern_key;

  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.restore_personal_subscription(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_personal_subscription(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_personal_recurring_insights(p_from date DEFAULT NULL, p_to date DEFAULT NULL)
RETURNS TABLE(
  merchant_name text,
  currency text,
  is_subscription boolean,
  is_recurring boolean,
  transaction_count bigint,
  average_amount numeric,
  min_amount numeric,
  max_amount numeric,
  latest_amount numeric,
  previous_amount numeric,
  latest_date date,
  previous_date date,
  interval_days numeric
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  v_workspace uuid;
  v_from date;
  v_to date;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
  SELECT id INTO v_workspace FROM public.workspaces WHERE owner_id = auth.uid() AND workspace_type = 'personal' ORDER BY created_at LIMIT 1;
  IF v_workspace IS NULL THEN RAISE EXCEPTION 'personal_workspace_required'; END IF;
  v_from := coalesce(p_from, (current_date - interval '18 months')::date);
  v_to := coalesce(p_to, current_date);
  IF v_from > v_to OR v_to - v_from > 1096 THEN RAISE EXCEPTION 'invalid_date_range'; END IF;
  RETURN QUERY
  WITH source AS (
    SELECT coalesce(nullif(trim(t.counterparty_name), ''), nullif(trim(t.merchant_name), ''), nullif(trim(t.description), ''), nullif(trim(t.merchant_raw), ''), 'Unknown') AS merchant,
      t.currency::text AS currency,
      (CASE WHEN t.recurring_classification_manual THEN coalesce(t.subscription, false)
            ELSE (coalesce(t.subscription, false) OR lower(coalesce(t.transaction_type, '')) = 'subscription' OR lower(coalesce(t.transaction_label, '')) ~ '(^|[^a-z])(subscription|auto[ -]?renewal)([^a-z]|$)')
       END) AS subscription,
      coalesce(t.recurring, false) AS recurring,
      t.amount, t.transaction_date, t.statement_sequence, t.id
    FROM public.transactions t
    WHERE t.workspace_id = v_workspace AND t.direction = 'debit' AND t.amount > 0
      AND (NOT t.recurring_classification_manual OR t.recurring OR t.subscription)
      AND t.transaction_date BETWEEN v_from AND v_to
      AND coalesce(t.transaction_type, '') NOT IN ('transfer', 'cash_withdrawal', 'cash_deposit', 'refund')
      AND NOT EXISTS (SELECT 1 FROM public.transaction_links l WHERE l.debit_id = t.id AND l.kind IN ('transfer', 'card_settlement'))
  ), cadence AS (
    SELECT s.*,
      lag(s.transaction_date) OVER (PARTITION BY s.merchant, s.currency ORDER BY s.transaction_date, s.id) AS previous_day,
      lag(s.amount) OVER (PARTITION BY s.merchant, s.currency ORDER BY s.transaction_date, s.id) AS preceding_amount
    FROM source s
  ), grouped AS (
    SELECT s.merchant, s.currency,
      bool_or(s.subscription) AS subscription,
      (bool_or(s.recurring) OR coalesce(bool_or(s.merchant <> 'Unknown' AND (s.transaction_date - s.previous_day BETWEEN 25 AND 35 OR s.transaction_date - s.previous_day BETWEEN 355 AND 375) AND abs(s.amount - s.preceding_amount) <= greatest(s.amount, s.preceding_amount) * 0.20), false)) AS recurring,
      count(*) AS tx_count,
      avg(s.amount) AS avg_amount, min(s.amount) AS min_amount, max(s.amount) AS max_amount,
      array_agg(s.amount ORDER BY s.transaction_date DESC, s.statement_sequence DESC NULLS LAST, s.id DESC) AS amounts,
      array_agg(s.transaction_date ORDER BY s.transaction_date DESC, s.statement_sequence DESC NULLS LAST, s.id DESC) AS dates
    FROM cadence s GROUP BY s.merchant, s.currency
  )
  SELECT g.merchant, g.currency, g.subscription, g.recurring, g.tx_count,
    round(g.avg_amount, 2), g.min_amount, g.max_amount,
    g.amounts[1], CASE WHEN array_length(g.amounts, 1) >= 2 THEN g.amounts[2] END,
    g.dates[1], CASE WHEN array_length(g.dates, 1) >= 2 THEN g.dates[2] END,
    CASE WHEN array_length(g.dates, 1) >= 2 THEN round(((g.dates[1] - g.dates[array_length(g.dates, 1)])::numeric) / (array_length(g.dates, 1) - 1), 1) END
  FROM grouped g
  WHERE (g.subscription OR g.recurring)
    AND NOT EXISTS (
      SELECT 1 FROM public.user_subscription_suppressions sup
      WHERE sup.user_id = auth.uid()
        AND upper(regexp_replace(btrim(g.merchant), '[^A-Za-z0-9]+', '_', 'g')) = sup.merchant_pattern_key
    )
  ORDER BY g.dates[1] DESC, g.merchant;
END;
$function$;

-- 4. CA Client Metadata & Per-Client Bank Accounts
ALTER TABLE public.ca_clients
  ADD COLUMN IF NOT EXISTS pan_gstin text,
  ADD COLUMN IF NOT EXISTS default_fy_start integer NOT NULL DEFAULT 2025;

CREATE TABLE IF NOT EXISTS public.ca_client_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.ca_clients(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  institution text,
  account_type text NOT NULL DEFAULT 'bank' CHECK (account_type IN ('bank', 'credit_card', 'od_cc', 'other')),
  last4 text CHECK (last4 IS NULL OR last4 ~ '^[A-Za-z0-9]{2,8}$'),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency ~ '^[A-Z]{3}$'),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ca_client_accounts_client_idx ON public.ca_client_accounts(workspace_id, client_id, active);

ALTER TABLE public.ca_client_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ca_client_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ca_client_accounts TO authenticated;
GRANT ALL ON public.ca_client_accounts TO service_role;

DROP POLICY IF EXISTS ca_client_accounts_manager_all ON public.ca_client_accounts;
CREATE POLICY ca_client_accounts_manager_all ON public.ca_client_accounts
  FOR ALL TO authenticated
  USING (public.is_ca_workspace_manager(workspace_id))
  WITH CHECK (
    public.is_ca_workspace_manager(workspace_id)
    AND EXISTS (SELECT 1 FROM public.ca_clients c WHERE c.id = client_id AND c.workspace_id = ca_client_accounts.workspace_id)
  );

ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS ca_client_account_id uuid REFERENCES public.ca_client_accounts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS documents_ca_client_account_idx
  ON public.documents(ca_client_account_id) WHERE ca_client_account_id IS NOT NULL;

-- 5. Dual-Account Daily Neuron Tracking (10,000/day per slot)
CREATE TABLE IF NOT EXISTS public.cloudflare_ai_neuron_usage (
  account_slot text NOT NULL CHECK (account_slot IN ('vision', 'semantic')),
  utc_day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  estimated_neurons integer NOT NULL DEFAULT 0 CHECK (estimated_neurons >= 0),
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_slot, utc_day)
);

ALTER TABLE public.cloudflare_ai_neuron_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cloudflare_ai_neuron_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.cloudflare_ai_neuron_usage TO service_role;

CREATE OR REPLACE FUNCTION public.record_cloudflare_ai_neurons(p_slot text, p_neurons integer)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_day date := (now() AT TIME ZONE 'UTC')::date;
  v_total integer;
BEGIN
  IF p_slot NOT IN ('vision', 'semantic') OR p_neurons IS NULL OR p_neurons < 0 THEN
    RAISE EXCEPTION 'invalid_neuron_usage';
  END IF;
  INSERT INTO public.cloudflare_ai_neuron_usage (account_slot, utc_day, estimated_neurons, request_count, updated_at)
  VALUES (p_slot, v_day, p_neurons, 1, now())
  ON CONFLICT (account_slot, utc_day) DO UPDATE
    SET estimated_neurons = public.cloudflare_ai_neuron_usage.estimated_neurons + excluded.estimated_neurons,
        request_count = public.cloudflare_ai_neuron_usage.request_count + 1,
        updated_at = now()
  RETURNING estimated_neurons INTO v_total;
  RETURN v_total;
END;
$function$;
REVOKE ALL ON FUNCTION public.record_cloudflare_ai_neurons(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_cloudflare_ai_neurons(text, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.get_cloudflare_ai_slot_usage(p_utc_day date DEFAULT (now() AT TIME ZONE 'UTC')::date)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT jsonb_build_object(
    'vision', coalesce((SELECT estimated_neurons FROM public.cloudflare_ai_neuron_usage WHERE account_slot = 'vision' AND utc_day = p_utc_day), 0),
    'semantic', coalesce((SELECT estimated_neurons FROM public.cloudflare_ai_neuron_usage WHERE account_slot = 'semantic' AND utc_day = p_utc_day), 0)
  );
$function$;
REVOKE ALL ON FUNCTION public.get_cloudflare_ai_slot_usage(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_cloudflare_ai_slot_usage(date) TO service_role;

-- 6. Updated Commercial Pricing Tiers, PAYG Packs & Personal Account Caps
WITH v3_plans(code, name, amount, pages, clients, description) AS (
  VALUES
    ('personal_free', 'Free', 0, 15, NULL::int, 'Trying Bankverto on recent statements with 1 bank account and CSV export.'),
    ('personal_plus', 'Personal Plus', 19900, 150, NULL::int, 'Up to 4 bank accounts, unlimited subscription tracking + 1-click Revoke, and Excel exports.'),
    ('personal_pro', 'Personal Pro', 39900, 500, NULL::int, 'Unlimited bank accounts, 300-page yearly files, bulk rules, and ITR Summary Pack.'),
    ('personal_plus_annual', 'Personal Plus', 199000, 150, NULL::int, 'Annual Personal Plus subscription (2 months free); monthly limits reset every month.'),
    ('personal_pro_annual', 'Personal Pro', 399000, 500, NULL::int, 'Annual Personal Pro subscription (2 months free); monthly limits reset every month.'),
    ('ca_free', 'CA Free Trial', 0, 25, 2, 'Evaluate TallyPrime XML, 12-month Apr-Mar strip, and PDF proof on up to 2 clients.'),
    ('ca_solo', 'CA Starter', 99900, 600, 25, 'Solo CA practice managing up to 25 clients with Tally Masters, rules, and Query Sheets.'),
    ('ca_practice', 'CA Practice', 249900, 2000, 100, 'Growing CA practice up to 100 clients with 500-page PDFs and balance-break highlighting.'),
    ('ca_firm', 'CA Firm', 499900, 5000, NULL::int, 'High-volume CA firm with unlimited clients, priority processing, and 5,000 pages/mo.'),
    ('ca_solo_annual', 'CA Starter', 999000, 600, 25, 'Annual CA Starter subscription (2 months free).'),
    ('ca_practice_annual', 'CA Practice', 2499000, 2000, 100, 'Annual CA Practice subscription (2 months free).'),
    ('ca_firm_annual', 'CA Firm', 4999000, 5000, NULL::int, 'Annual CA Firm subscription (2 months free).')
)
UPDATE public.billing_plans bp
SET name = v.name,
    amount_inr_paise = v.amount,
    page_limit = v.pages,
    client_limit = v.clients,
    description = v.description,
    updated_at = now()
FROM v3_plans v
WHERE bp.code = v.code;

UPDATE public.payg_packs SET active = false WHERE code IN ('pages_100', 'pages_1000', 'pages_3000');

INSERT INTO public.payg_packs (code, name, pages, amount_inr_paise, active, sort_order)
VALUES
  ('pages_500', '500 Page Pack', 500, 75000, true, 1),
  ('pages_2000', '2,000 Page Pack', 2000, 240000, true, 2),
  ('pages_5000', '5,000 Page Pack', 5000, 450000, true, 3)
ON CONFLICT (code) DO UPDATE
SET name = excluded.name,
    pages = excluded.pages,
    amount_inr_paise = excluded.amount_inr_paise,
    active = excluded.active,
    sort_order = excluded.sort_order;

-- Update Personal Financial Account Caps: Free = 1, Plus = 4, Pro = Unlimited
CREATE OR REPLACE FUNCTION public.create_personal_financial_account(
  p_name text,
  p_institution text DEFAULT NULL::text,
  p_account_type text DEFAULT 'bank'::text,
  p_currency text DEFAULT 'INR'::text,
  p_last4 text DEFAULT NULL::text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_workspace uuid;
  v_count integer;
  v_limit integer;
  v_id uuid;
  v_code text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
  SELECT id INTO v_workspace FROM public.workspaces
  WHERE owner_id = auth.uid() AND workspace_type = 'personal' AND deleted_at IS NULL
  ORDER BY created_at LIMIT 1;
  IF v_workspace IS NULL THEN RAISE EXCEPTION 'personal_workspace_required'; END IF;
  IF length(trim(coalesce(p_name, ''))) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'invalid_account_name'; END IF;
  IF p_account_type NOT IN ('bank', 'credit_card', 'cash', 'wallet', 'investment', 'other') THEN RAISE EXCEPTION 'invalid_account_type'; END IF;
  p_currency := upper(trim(coalesce(p_currency, '')));
  IF p_currency !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'invalid_currency'; END IF;
  IF p_last4 IS NOT NULL AND trim(p_last4) !~ '^[A-Za-z0-9]{2,8}$' THEN RAISE EXCEPTION 'invalid_account_suffix'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_workspace::text, 79));
  SELECT code INTO v_code FROM public.billing_plans WHERE id = public.effective_workspace_plan(v_workspace);
  v_limit := CASE
    WHEN public.is_admin() THEN NULL
    WHEN v_code IN ('personal_pro', 'personal_pro_annual') THEN NULL
    WHEN v_code IN ('personal_plus', 'personal_plus_annual') THEN 4
    ELSE 1
  END;
  SELECT count(*) INTO v_count FROM public.financial_accounts WHERE workspace_id = v_workspace AND active;
  IF v_limit IS NOT NULL AND v_count >= v_limit THEN
    RAISE EXCEPTION 'multiple_accounts_plan_required';
  END IF;
  INSERT INTO public.financial_accounts(workspace_id, name, institution, account_type, currency, last4, created_by)
  VALUES(v_workspace, trim(p_name), nullif(trim(coalesce(p_institution, '')), ''), p_account_type, p_currency, nullif(trim(coalesce(p_last4, '')), ''), auth.uid())
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_personal_financial_account(
  p_account_id uuid,
  p_name text,
  p_institution text,
  p_account_type text,
  p_currency text,
  p_last4 text,
  p_active boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_workspace uuid;
  v_was_active boolean;
  v_limit integer;
  v_count integer;
  v_code text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
  SELECT a.workspace_id, a.active INTO v_workspace, v_was_active
  FROM public.financial_accounts a JOIN public.workspaces w ON w.id = a.workspace_id
  WHERE a.id = p_account_id AND w.owner_id = auth.uid() AND w.workspace_type = 'personal' AND w.deleted_at IS NULL;
  IF v_workspace IS NULL THEN RAISE EXCEPTION 'account_not_found'; END IF;
  IF length(trim(coalesce(p_name, ''))) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'invalid_account_name'; END IF;
  IF p_account_type NOT IN ('bank', 'credit_card', 'cash', 'wallet', 'investment', 'other') THEN RAISE EXCEPTION 'invalid_account_type'; END IF;
  p_currency := upper(trim(coalesce(p_currency, '')));
  IF p_currency !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'invalid_currency'; END IF;
  IF p_last4 IS NOT NULL AND trim(p_last4) !~ '^[A-Za-z0-9]{2,8}$' THEN RAISE EXCEPTION 'invalid_account_suffix'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_workspace::text, 79));
  IF coalesce(p_active, true) AND NOT coalesce(v_was_active, false) THEN
    SELECT code INTO v_code FROM public.billing_plans WHERE id = public.effective_workspace_plan(v_workspace);
    v_limit := CASE
      WHEN public.is_admin() THEN NULL
      WHEN v_code IN ('personal_pro', 'personal_pro_annual') THEN NULL
      WHEN v_code IN ('personal_plus', 'personal_plus_annual') THEN 4
      ELSE 1
    END;
    SELECT count(*) INTO v_count FROM public.financial_accounts WHERE workspace_id = v_workspace AND active;
    IF v_limit IS NOT NULL AND v_count >= v_limit THEN
      RAISE EXCEPTION 'multiple_accounts_plan_required';
    END IF;
  END IF;
  UPDATE public.financial_accounts
  SET name = trim(p_name),
      institution = nullif(trim(coalesce(p_institution, '')), ''),
      account_type = p_account_type,
      currency = p_currency,
      last4 = nullif(trim(coalesce(p_last4, '')), ''),
      active = coalesce(p_active, true),
      updated_at = now()
  WHERE id = p_account_id;
END;
$function$;
