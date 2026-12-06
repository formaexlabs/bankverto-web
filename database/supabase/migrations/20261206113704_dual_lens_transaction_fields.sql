-- Bankverto Dual-Lens Transaction Fields (Personal Cashflow + CA TallyPrime)
-- Extends public.transactions and public.save_statement_semantic_batch(...)
-- so structured dual-lens facts produced by Gemma 4 26B are persisted cleanly
-- without overwriting manual overrides.

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS payment_rail text,
  ADD COLUMN IF NOT EXISTS purpose_context text,
  ADD COLUMN IF NOT EXISTS personal_cashflow_type text,
  ADD COLUMN IF NOT EXISTS personal_subcategory text,
  ADD COLUMN IF NOT EXISTS personal_is_subscription boolean,
  ADD COLUMN IF NOT EXISTS ca_voucher_type text,
  ADD COLUMN IF NOT EXISTS ca_tally_primary_group text,
  ADD COLUMN IF NOT EXISTS ca_suggested_ledger text,
  ADD COLUMN IF NOT EXISTS ca_compliance_tags text[] NOT NULL DEFAULT '{}';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'transactions_personal_cashflow_type_check'
  ) THEN
    ALTER TABLE public.transactions
      ADD CONSTRAINT transactions_personal_cashflow_type_check
      CHECK (
        personal_cashflow_type IS NULL
        OR personal_cashflow_type IN (
          'income',
          'expense',
          'investment_saving',
          'debt_repayment',
          'transfer_neutral'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'transactions_ca_voucher_type_check'
  ) THEN
    ALTER TABLE public.transactions
      ADD CONSTRAINT transactions_ca_voucher_type_check
      CHECK (
        ca_voucher_type IS NULL
        OR ca_voucher_type IN ('Payment', 'Receipt', 'Contra')
      );
  END IF;
END $$;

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

    v_payment_rail := nullif(btrim(p->>'payment_rail'), '');
    IF v_payment_rail IS NOT NULL AND (length(v_payment_rail) > 48 OR v_payment_rail ~ '[@<>\\|[:cntrl:]]') THEN v_payment_rail := NULL; END IF;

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
      payment_rail = CASE WHEN NOT local_match THEN coalesce(v_payment_rail, t.payment_rail) ELSE t.payment_rail END,
      purpose_context = CASE WHEN NOT local_match THEN coalesce(v_purpose_context, t.purpose_context) ELSE t.purpose_context END,
      personal_cashflow_type = CASE WHEN NOT local_match THEN coalesce(v_cashflow_type, t.personal_cashflow_type) ELSE t.personal_cashflow_type END,
      personal_subcategory = CASE WHEN NOT local_match THEN coalesce(v_subcategory, t.personal_subcategory) ELSE t.personal_subcategory END,
      personal_is_subscription = CASE WHEN NOT local_match THEN coalesce(v_is_subscription, t.personal_is_subscription) ELSE t.personal_is_subscription END,
      ca_voucher_type = CASE WHEN NOT local_match THEN coalesce(v_ca_voucher_type, t.ca_voucher_type) ELSE t.ca_voucher_type END,
      ca_tally_primary_group = CASE WHEN NOT local_match THEN coalesce(v_ca_tally_group, t.ca_tally_primary_group) ELSE t.ca_tally_primary_group END,
      ca_suggested_ledger = CASE WHEN NOT local_match THEN coalesce(v_ca_suggested_ledger, t.ca_suggested_ledger) ELSE t.ca_suggested_ledger END,
      ca_compliance_tags = CASE WHEN NOT local_match THEN coalesce(v_ca_compliance_tags, t.ca_compliance_tags) ELSE t.ca_compliance_tags END,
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
