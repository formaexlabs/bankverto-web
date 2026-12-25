-- Bankverto Transaction Schema Safety Net & Durable Batch Finalizer
-- 1. Expand public.transactions CHECK constraints for all canonical AI, deterministic, rule, and rail values.
-- 2. Add BEFORE INSERT OR UPDATE normalization trigger on public.transactions (and FK guard on documents.financial_account_id)
--    so direct inserts, external workers, or future updates never fail on enum drift, confidence bounds, string length, or stale FKs.
-- 3. Harden finalize_document_processing, finalize_cloudflare_statement_checkpoints (mid-flight delete guard, per-row exception isolation,
--    2,000-page ceiling), and add service-only append_statement_transactions_chunk for large multi-batch CA statements.

ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_category_source_check,
  ADD CONSTRAINT transactions_category_source_check CHECK (
    category_source IS NULL OR category_source = ANY (ARRAY[
      'manual'::text,
      'user'::text,
      'rule'::text,
      'ca_rule'::text,
      'workspace_rule'::text,
      'merchant_memory'::text,
      'deterministic'::text,
      'deterministic_event'::text,
      'deterministic_merchant'::text,
      'document_consistency'::text,
      'document_linkage'::text,
      'keyword'::text,
      'suffix_rule'::text,
      'ai'::text,
      'llm'::text,
      'semantic'::text,
      'cloudflare_workers_ai'::text,
      'fallback'::text,
      'p2p_fallback'::text,
      'default'::text,
      'system'::text,
      'import'::text
    ])
  );

ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_merchant_name_source_check,
  ADD CONSTRAINT transactions_merchant_name_source_check CHECK (
    merchant_name_source IS NULL OR merchant_name_source = ANY (ARRAY[
      'statement_evidence'::text,
      'source_fragment'::text,
      'document_evidence'::text,
      'row_corroboration'::text,
      'ai_humanized'::text,
      'ai'::text,
      'deterministic'::text,
      'merchant_memory'::text,
      'manual'::text,
      'workspace_rule'::text,
      'rule'::text,
      'system'::text,
      'import'::text,
      'fallback'::text
    ])
  );

ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_humanized_source_check,
  ADD CONSTRAINT transactions_humanized_source_check CHECK (
    humanized_source = ANY (ARRAY[
      'ai_gemma4'::text,
      'ai'::text,
      'deterministic'::text,
      'workspace_rule'::text,
      'manual_override'::text,
      'manual'::text,
      'merchant_memory'::text,
      'system'::text,
      'import'::text
    ])
  );

ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_payment_rail_check,
  ADD CONSTRAINT transactions_payment_rail_check CHECK (
    payment_rail IS NULL OR payment_rail = ANY (ARRAY[
      'upi'::text,
      'imps'::text,
      'neft'::text,
      'rtgs'::text,
      'nach'::text,
      'bbps'::text,
      'aeps'::text,
      'card'::text,
      'atm'::text,
      'cheque'::text,
      'ach'::text,
      'fednow'::text,
      'rtp'::text,
      'zelle'::text,
      'wire'::text,
      'faster_payments'::text,
      'bacs'::text,
      'chaps'::text,
      'direct_debit'::text,
      'standing_order'::text,
      'sepa'::text,
      'interac'::text,
      'osko'::text,
      'bpay'::text,
      'paynow'::text,
      'fast'::text,
      'duitnow'::text,
      'pix'::text,
      'spei'::text,
      'uae_fts'::text,
      'wps'::text,
      'sadad'::text,
      'zengin'::text,
      'internet_banking'::text,
      'interest'::text,
      'bank_adjustment'::text,
      'other'::text
    ])
  );

ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_transaction_type_check,
  ADD CONSTRAINT transactions_transaction_type_check CHECK (
    transaction_type IS NULL OR transaction_type = ANY (ARRAY[
      'expense'::text,
      'income'::text,
      'transfer'::text,
      'refund'::text,
      'fee'::text,
      'cash_withdrawal'::text,
      'cash_deposit'::text,
      'payment'::text,
      'tax'::text,
      'salary'::text,
      'loan'::text,
      'investment'::text,
      'other'::text
    ])
  );

ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_identity_type_check,
  ADD CONSTRAINT transactions_identity_type_check CHECK (
    identity_type IS NULL OR identity_type = ANY (ARRAY[
      'counterparty'::text,
      'account'::text,
      'location'::text,
      'bank_event'::text,
      'description'::text,
      'entity'::text,
      'merchant'::text,
      'person'::text,
      'other'::text
    ])
  );

ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_semantic_model_check,
  ADD CONSTRAINT transactions_semantic_model_check CHECK (
    semantic_model IS NULL OR (char_length(btrim(semantic_model)) BETWEEN 1 AND 128)
  );

CREATE OR REPLACE FUNCTION public.normalize_transaction_row_before_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_src text;
  v_rail text;
  v_cur text;
BEGIN
  -- Validate referenced parent FKs gracefully so mid-flight deletions never fail writes
  IF NEW.category_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.categories c
    WHERE c.id = NEW.category_id AND (c.workspace_id IS NULL OR c.workspace_id = NEW.workspace_id)
  ) THEN
    NEW.category_id := NULL;
  END IF;

  IF NEW.paired_transaction_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.transactions t WHERE t.id = NEW.paired_transaction_id
  ) THEN
    NEW.paired_transaction_id := NULL;
  END IF;

  IF NEW.reviewed_by IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM auth.users u WHERE u.id = NEW.reviewed_by
  ) THEN
    NEW.reviewed_by := NULL;
  END IF;

  -- Coerce category_source into allowed values
  IF NEW.category_source IS NOT NULL THEN
    v_src := lower(btrim(NEW.category_source));
    IF v_src = ANY (ARRAY[
      'manual','user','rule','ca_rule','workspace_rule','merchant_memory',
      'deterministic','deterministic_event','deterministic_merchant',
      'document_consistency','document_linkage','keyword','suffix_rule',
      'ai','llm','semantic','cloudflare_workers_ai','fallback','p2p_fallback',
      'default','system','import'
    ]) THEN
      NEW.category_source := v_src;
    ELSIF NEW.category_id IS NOT NULL THEN
      NEW.category_source := 'ai';
    ELSE
      NEW.category_source := NULL;
    END IF;
  END IF;

  -- Coerce merchant_name_source into allowed values
  IF NEW.merchant_name_source IS NOT NULL THEN
    v_src := lower(btrim(NEW.merchant_name_source));
    IF v_src = ANY (ARRAY[
      'statement_evidence','source_fragment','document_evidence','row_corroboration',
      'ai_humanized','ai','deterministic','merchant_memory','manual',
      'workspace_rule','rule','system','import','fallback'
    ]) THEN
      NEW.merchant_name_source := v_src;
    ELSE
      NEW.merchant_name_source := 'ai_humanized';
    END IF;
  END IF;

  -- Coerce humanized_source into allowed values (NOT NULL)
  IF NEW.humanized_source IS NULL OR lower(btrim(NEW.humanized_source)) <> ALL (ARRAY[
    'ai_gemma4','ai','deterministic','workspace_rule','manual_override',
    'manual','merchant_memory','system','import'
  ]) THEN
    NEW.humanized_source := 'ai_gemma4';
  ELSE
    NEW.humanized_source := lower(btrim(NEW.humanized_source));
  END IF;

  -- Coerce payment_rail into canonical rail names
  IF NEW.payment_rail IS NOT NULL THEN
    v_rail := lower(btrim(NEW.payment_rail));
    IF v_rail = '' THEN
      NEW.payment_rail := NULL;
    ELSIF v_rail = ANY (ARRAY[
      'upi','imps','neft','rtgs','nach','bbps','aeps','card','atm','cheque',
      'ach','fednow','rtp','zelle','wire','faster_payments','bacs','chaps',
      'direct_debit','standing_order','sepa','interac','osko','bpay','paynow',
      'fast','duitnow','pix','spei','uae_fts','wps','sadad','zengin',
      'internet_banking','interest','bank_adjustment','other'
    ]) THEN
      NEW.payment_rail := v_rail;
    ELSIF v_rail LIKE '%upi%' THEN NEW.payment_rail := 'upi';
    ELSIF v_rail LIKE '%imps%' THEN NEW.payment_rail := 'imps';
    ELSIF v_rail LIKE '%neft%' THEN NEW.payment_rail := 'neft';
    ELSIF v_rail LIKE '%rtgs%' THEN NEW.payment_rail := 'rtgs';
    ELSIF v_rail LIKE '%nach%' OR v_rail LIKE '%ecs%' OR v_rail LIKE '%autopay%' THEN NEW.payment_rail := 'nach';
    ELSIF v_rail LIKE '%card%' OR v_rail LIKE '%pos%' OR v_rail LIKE '%ecom%' THEN NEW.payment_rail := 'card';
    ELSIF v_rail LIKE '%atm%' OR v_rail LIKE '%cash%' THEN NEW.payment_rail := 'atm';
    ELSIF v_rail LIKE '%cheque%' OR v_rail LIKE '%check%' THEN NEW.payment_rail := 'cheque';
    ELSIF v_rail LIKE '%wire%' OR v_rail LIKE '%swift%' THEN NEW.payment_rail := 'wire';
    ELSE NEW.payment_rail := 'other';
    END IF;
  END IF;

  -- Coerce transaction_type, identity_type, review_status, voucher types, intent, cashflow
  IF NEW.transaction_type IS NOT NULL THEN
    v_src := lower(btrim(NEW.transaction_type));
    IF v_src = ANY (ARRAY['expense','income','transfer','refund','fee','cash_withdrawal','cash_deposit','payment','tax','salary','loan','investment','other']) THEN
      NEW.transaction_type := v_src;
    ELSE
      NEW.transaction_type := 'other';
    END IF;
  END IF;

  IF NEW.identity_type IS NOT NULL THEN
    v_src := lower(btrim(NEW.identity_type));
    IF v_src = ANY (ARRAY['counterparty','account','location','bank_event','description','entity','merchant','person','other']) THEN
      NEW.identity_type := v_src;
    ELSE
      NEW.identity_type := 'description';
    END IF;
  END IF;

  IF NEW.review_status IS NULL OR lower(btrim(NEW.review_status)) <> ALL (ARRAY['unreviewed','categorized','approved','exported']) THEN
    NEW.review_status := 'unreviewed';
  ELSE
    NEW.review_status := lower(btrim(NEW.review_status));
  END IF;

  IF NEW.ca_voucher_type IS NOT NULL AND NEW.ca_voucher_type <> ALL (ARRAY['Payment','Receipt','Contra']) THEN
    NEW.ca_voucher_type := NULL;
  END IF;

  IF NEW.voucher_type IS NOT NULL AND NEW.voucher_type <> ALL (ARRAY['Payment','Receipt','Contra','Journal']) THEN
    NEW.voucher_type := NULL;
  END IF;

  IF NEW.personal_cashflow_type IS NOT NULL AND NEW.personal_cashflow_type <> ALL (ARRAY['income','expense','investment_saving','debt_repayment','transfer_neutral']) THEN
    NEW.personal_cashflow_type := NULL;
  END IF;

  IF NEW.transaction_intent IS NOT NULL AND NEW.transaction_intent <> ALL (ARRAY['purchase','transfer_in','transfer_out','salary','refund','emi','subscription','cash','fee','tax','investment','other']) THEN
    NEW.transaction_intent := 'other';
  END IF;

  -- Clamp confidence numeric(5,4) fields into [0, 1]
  IF NEW.confidence IS NOT NULL THEN
    NEW.confidence := least(1::numeric, greatest(0::numeric, round(NEW.confidence, 4)));
  END IF;
  IF NEW.category_confidence IS NOT NULL THEN
    NEW.category_confidence := least(1::numeric, greatest(0::numeric, round(NEW.category_confidence, 4)));
  END IF;
  IF NEW.merchant_name_confidence IS NOT NULL THEN
    NEW.merchant_name_confidence := least(1::numeric, greatest(0::numeric, round(NEW.merchant_name_confidence, 4)));
  END IF;
  IF NEW.financial_confidence IS NOT NULL THEN
    NEW.financial_confidence := least(1::numeric, greatest(0::numeric, round(NEW.financial_confidence, 4)));
  END IF;
  IF NEW.narration_confidence IS NOT NULL THEN
    NEW.narration_confidence := least(1::numeric, greatest(0::numeric, round(NEW.narration_confidence, 4)));
  END IF;
  IF NEW.ai_confidence IS NOT NULL THEN
    NEW.ai_confidence := least(1::numeric, greatest(0::numeric, round(NEW.ai_confidence, 4)));
  END IF;

  -- Safe string trims and truncations
  IF NEW.merchant_raw IS NOT NULL THEN
    NEW.merchant_raw := left(btrim(NEW.merchant_raw), 1500);
  END IF;
  IF NEW.description IS NOT NULL THEN
    NEW.description := left(btrim(NEW.description), 1500);
  END IF;
  IF NEW.merchant_name IS NOT NULL THEN
    NEW.merchant_name := nullif(left(btrim(NEW.merchant_name), 255), '');
  END IF;
  IF NEW.transaction_label IS NOT NULL THEN
    NEW.transaction_label := nullif(left(btrim(NEW.transaction_label), 200), '');
  END IF;
  IF NEW.manual_description IS NOT NULL THEN
    NEW.manual_description := nullif(left(btrim(NEW.manual_description), 2000), '');
  END IF;
  IF NEW.category_rationale IS NOT NULL THEN
    NEW.category_rationale := nullif(left(btrim(NEW.category_rationale), 255), '');
  END IF;
  IF NEW.semantic_model IS NOT NULL THEN
    NEW.semantic_model := nullif(left(btrim(NEW.semantic_model), 128), '');
  END IF;
  IF NEW.purpose_context IS NOT NULL THEN
    NEW.purpose_context := nullif(left(btrim(NEW.purpose_context), 180), '');
  END IF;
  IF NEW.personal_subcategory IS NOT NULL THEN
    NEW.personal_subcategory := nullif(left(btrim(NEW.personal_subcategory), 80), '');
  END IF;
  IF NEW.ca_tally_primary_group IS NOT NULL THEN
    NEW.ca_tally_primary_group := nullif(left(btrim(NEW.ca_tally_primary_group), 80), '');
  END IF;
  IF NEW.ca_suggested_ledger IS NOT NULL THEN
    NEW.ca_suggested_ledger := nullif(left(btrim(NEW.ca_suggested_ledger), 120), '');
  END IF;
  IF NEW.semantic_counterparty IS NOT NULL THEN
    NEW.semantic_counterparty := nullif(left(btrim(NEW.semantic_counterparty), 72), '');
    IF NEW.semantic_counterparty IS NOT NULL AND (
      char_length(NEW.semantic_counterparty) < 2
      OR NEW.semantic_counterparty ~ '[@<>/\\|[:cntrl:]]'
      OR NEW.semantic_counterparty ~ '[0-9]{4,}|([0-9][ -]*){6,}'
    ) THEN
      NEW.semantic_counterparty := NULL;
    END IF;
  END IF;

  -- Currency must be 3 uppercase ASCII letters (bpchar(3))
  v_cur := upper(btrim(coalesce(NEW.currency::text, '')));
  IF v_cur !~ '^[A-Z]{3}$' THEN
    NEW.currency := 'XXX';
  ELSE
    NEW.currency := v_cur;
  END IF;

  IF NEW.statement_sequence IS NOT NULL AND NEW.statement_sequence <= 0 THEN
    NEW.statement_sequence := NULL;
  END IF;

  IF NEW.ca_compliance_tags IS NULL THEN
    NEW.ca_compliance_tags := '{}'::text[];
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS aa_normalize_transaction_row_before_write ON public.transactions;
CREATE TRIGGER aa_normalize_transaction_row_before_write
BEFORE INSERT OR UPDATE ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.normalize_transaction_row_before_write();

-- Guard documents.financial_account_id if referenced account was deleted mid-flight
CREATE OR REPLACE FUNCTION public.guard_document_financial_account_fk()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.financial_account_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.financial_accounts fa WHERE fa.id = NEW.financial_account_id
  ) THEN
    NEW.financial_account_id := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS aa_guard_document_financial_account_fk ON public.documents;
CREATE TRIGGER aa_guard_document_financial_account_fk
BEFORE INSERT OR UPDATE OF financial_account_id ON public.documents
FOR EACH ROW EXECUTE FUNCTION public.guard_document_financial_account_fk();

-- Helper: insert sanitized rows one-by-one with exception isolation so a single imperfect row
-- never aborts an entire statement batch.
CREATE OR REPLACE FUNCTION public.insert_transaction_rows_resilient(
  p_document_id uuid,
  p_workspace_id uuid,
  p_rows jsonb,
  p_sequence_offset integer DEFAULT 0
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  elem jsonb;
  v_ord integer := 0;
  v_inserted integer := 0;
  v_isolated jsonb := '[]'::jsonb;
  v_date date;
  v_val_date date;
  v_amount numeric;
  v_cat uuid;
  v_err_state text;
  v_err_msg text;
BEGIN
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN
    RETURN jsonb_build_object('inserted', 0, 'isolated', '[]'::jsonb);
  END IF;

  FOR elem IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    v_ord := v_ord + 1;
    BEGIN
      IF NOT public.is_valid_iso_date(elem->>'transaction_date') THEN
        RAISE EXCEPTION 'invalid_transaction_date';
      END IF;
      v_date := (elem->>'transaction_date')::date;
      v_val_date := CASE WHEN public.is_valid_iso_date(elem->>'value_date') THEN (elem->>'value_date')::date ELSE NULL END;
      v_amount := NULLIF(btrim(coalesce(elem->>'amount', '')), '')::numeric;
      IF v_amount IS NULL OR v_amount <= 0 THEN
        RAISE EXCEPTION 'invalid_amount';
      END IF;

      v_cat := NULL;
      IF coalesce(elem->>'category_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        SELECT c.id INTO v_cat
        FROM public.categories c
        WHERE c.id = (elem->>'category_id')::uuid
          AND (c.workspace_id IS NULL OR c.workspace_id = p_workspace_id)
        LIMIT 1;
      END IF;

      INSERT INTO public.transactions (
        document_id, workspace_id, transaction_date, value_date, transaction_time, bank_reference, running_balance, statement_sequence,
        merchant_raw, merchant_name, merchant_name_source, merchant_name_confidence, merchant_name_incomplete, merchant_name_evidence, description,
        amount, currency, direction, category_id, category_source, category_confidence, category_review_required, category_rationale,
        confidence, source_page, source_row, source_serial, source_bbox, extraction_evidence, financial_confidence, narration_confidence, review_fields,
        review_required, transaction_type, transaction_label, payment_rail, identity_type,
        recurring, subscription, duplicate_candidate, ai_confidence, ai_provider, ai_model, processing_version, extraction_pipeline_version
      ) VALUES (
        p_document_id,
        p_workspace_id,
        v_date,
        v_val_date,
        nullif(elem->>'transaction_time', ''),
        nullif(elem->>'bank_reference', ''),
        nullif(elem->>'running_balance', '')::numeric,
        coalesce(nullif(elem->>'statement_sequence', '')::integer, p_sequence_offset + v_ord),
        coalesce(nullif(btrim(elem->>'merchant_raw'), ''), nullif(btrim(elem->>'description'), ''), 'Bank transaction'),
        nullif(btrim(elem->>'merchant_name'), ''),
        nullif(elem->>'merchant_name_source', ''),
        nullif(elem->>'merchant_name_confidence', '')::numeric,
        coalesce((elem->>'merchant_name_incomplete')::boolean, false),
        nullif(elem->>'merchant_name_evidence', ''),
        coalesce(nullif(btrim(elem->>'description'), ''), nullif(btrim(elem->>'merchant_raw'), ''), 'Bank transaction'),
        v_amount,
        coalesce(nullif(btrim(elem->>'currency'), ''), 'XXX'),
        (CASE WHEN elem->>'direction' = 'credit' THEN 'credit' ELSE 'debit' END)::public.transaction_direction,
        v_cat,
        nullif(elem->>'category_source', ''),
        nullif(elem->>'category_confidence', '')::numeric,
        coalesce((elem->>'category_review_required')::boolean, false),
        nullif(elem->>'category_rationale', ''),
        nullif(elem->>'confidence', '')::numeric,
        nullif(elem->>'source_page', '')::integer,
        nullif(elem->>'source_row', '')::integer,
        nullif(elem->>'source_serial', ''),
        CASE WHEN jsonb_typeof(elem->'source_bbox') = 'object' THEN elem->'source_bbox' ELSE NULL END,
        CASE WHEN jsonb_typeof(elem->'extraction_evidence') = 'object' THEN elem->'extraction_evidence' ELSE NULL END,
        nullif(elem->>'financial_confidence', '')::numeric,
        nullif(elem->>'narration_confidence', '')::numeric,
        CASE WHEN jsonb_typeof(elem->'review_fields') = 'array'
          THEN array(SELECT jsonb_array_elements_text(elem->'review_fields'))
          ELSE '{}'::text[] END,
        coalesce((elem->>'review_required')::boolean, false),
        nullif(elem->>'transaction_type', ''),
        nullif(btrim(elem->>'transaction_label'), ''),
        nullif(elem->>'payment_rail', ''),
        nullif(elem->>'identity_type', ''),
        coalesce((elem->>'recurring')::boolean, false),
        coalesce((elem->>'subscription')::boolean, false),
        coalesce((elem->>'duplicate_candidate')::boolean, false),
        nullif(elem->>'ai_confidence', '')::numeric,
        nullif(elem->>'ai_provider', ''),
        nullif(elem->>'ai_model', ''),
        nullif(elem->>'processing_version', ''),
        nullif(elem->>'extraction_pipeline_version', '')
      );
      v_inserted := v_inserted + 1;
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_err_state = RETURNED_SQLSTATE, v_err_msg = MESSAGE_TEXT;
      v_isolated := v_isolated || jsonb_build_array(
        elem || jsonb_build_object(
          'review_required', true,
          'review_reason', left(coalesce(v_err_state, 'ERR') || ': ' || coalesce(v_err_msg, 'row_insert_error'), 240),
          'review_fields', coalesce(elem->'review_fields', '["transaction_date","amount","direction"]'::jsonb),
          'review_pending_fields', coalesce(elem->'review_pending_fields', '["transaction_date","amount","direction"]'::jsonb)
        )
      );
    END;
  END LOOP;

  RETURN jsonb_build_object('inserted', v_inserted, 'isolated', v_isolated);
END;
$function$;

REVOKE ALL ON FUNCTION public.insert_transaction_rows_resilient(uuid, uuid, jsonb, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.insert_transaction_rows_resilient(uuid, uuid, jsonb, integer) TO service_role;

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
  v_result jsonb;
  v_inserted integer := 0;
  v_isolated jsonb := '[]'::jsonb;
  v_existing_pending jsonb := '[]'::jsonb;
  v_combined_pending jsonb := '[]'::jsonb;
BEGIN
  IF p_page_count IS NULL OR p_page_count < 1 THEN RAISE EXCEPTION 'invalid_page_count'; END IF;
  -- Mid-flight deletion guard: exit cleanly returning 0 if document was deleted while processing
  IF NOT EXISTS (
    SELECT 1 FROM public.documents
    WHERE id = p_document_id AND workspace_id = p_workspace_id
  ) THEN
    RETURN 0;
  END IF;

  PERFORM public.enforce_document_page_quota(p_document_id, p_page_count);
  DELETE FROM public.transactions
  WHERE document_id = p_document_id AND workspace_id = p_workspace_id;

  v_result := public.insert_transaction_rows_resilient(p_document_id, p_workspace_id, p_rows, 0);
  v_inserted := coalesce((v_result->>'inserted')::integer, 0);
  v_isolated := coalesce(v_result->'isolated', '[]'::jsonb);

  IF jsonb_array_length(v_isolated) > 0 THEN
    SELECT coalesce(statement_metadata->'review_pending_rows', '[]'::jsonb)
    INTO v_existing_pending
    FROM public.documents
    WHERE id = p_document_id AND workspace_id = p_workspace_id;

    v_combined_pending := v_existing_pending || v_isolated;
    UPDATE public.documents
    SET statement_metadata = coalesce(statement_metadata, '{}'::jsonb) || jsonb_build_object(
      'review_pending_rows', v_combined_pending,
      'review_pending_count', jsonb_array_length(v_combined_pending),
      'review_source_expires_at', coalesce((statement_metadata->>'review_source_expires_at')::timestamptz, now() + interval '7 days')
    )
    WHERE id = p_document_id AND workspace_id = p_workspace_id;
  END IF;

  UPDATE public.documents SET page_count = p_page_count
  WHERE id = p_document_id AND workspace_id = p_workspace_id;
  RETURN v_inserted;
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
  existing_isolated jsonb := '[]'::jsonb;
  all_pending jsonb := '[]'::jsonb;
  saved_count integer;
  is_personal boolean;
BEGIN
  SELECT * INTO job FROM public.processing_jobs WHERE id = p_job_id FOR UPDATE;
  IF job.id IS NULL THEN
    RETURN 0;
  END IF;

  SELECT * INTO document FROM public.documents
  WHERE id = job.document_id AND workspace_id = job.workspace_id FOR UPDATE;
  -- Mid-flight document deletion guard: exit cleanly returning 0 without error
  IF document.id IS NULL THEN
    RETURN 0;
  END IF;

  IF job.status <> 'processing' OR p_worker_id IS NULL
     OR p_worker_id !~ '^cloudflare-vision:[0-9a-f-]{36}$'
     OR job.worker_id IS DISTINCT FROM p_worker_id
     OR job.lease_until IS NULL OR job.lease_until <= clock_timestamp() THEN
    RAISE EXCEPTION 'processing_lease_lost';
  END IF;

  IF document.status <> 'processing'
     OR p_source_sha256 IS NULL OR p_source_sha256 !~ '^[0-9a-f]{64}$'
     OR document.source_sha256 IS DISTINCT FROM p_source_sha256 THEN
    RAISE EXCEPTION 'source_checksum_mismatch';
  END IF;

  IF p_page_count IS NULL OR p_page_count NOT BETWEEN 1 AND 2000
     OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_financial) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'invalid_cloudflare_statement';
  END IF;

  IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 25000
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
        length(btrim(item->>'label')) NOT BETWEEN 1 AND 255
      ))
      OR coalesce(item->>'page', '') !~ '^[1-9][0-9]{0,3}$'
      OR coalesce(item->>'pageRow', '') !~ '^[1-9][0-9]{0,4}$'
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
      jsonb_build_object(
        'transaction_date', CASE WHEN public.is_valid_iso_date(item->>'date') THEN item->>'date' ELSE NULL END,
        'value_date', CASE WHEN public.is_valid_iso_date(item->>'value_date') THEN item->>'value_date' ELSE NULL END,
        'description', nullif(btrim(coalesce(item->>'description', '')), ''),
        'merchant_raw', nullif(btrim(coalesce(item->>'description', '')), ''),
        'merchant_name', nullif(btrim(coalesce(item->>'merchant_name', '')), ''),
        'merchant_name_source', nullif(btrim(coalesce(item->>'merchant_name_source', '')), ''),
        'payment_rail', nullif(btrim(coalesce(item->>'payment_rail', '')), ''),
        'transaction_type', nullif(btrim(coalesce(item->>'transaction_type', '')), ''),
        'identity_type', nullif(btrim(coalesce(item->>'identity_type', '')), ''),
        'direction', item->>'direction',
        'amount', item->>'amount',
        'running_balance', item->>'balance',
        'currency', coalesce(item->>'currency', currency_code, 'XXX'),
        'source_page', (item->>'page')::int,
        'source_row', (item->>'pageRow')::int,
        'statement_sequence', coalesce(nullif(item->>'statement_sequence', '')::int, ordinal),
        'extraction_evidence', jsonb_build_object('source_row_index', (item->>'pageRow')::int, 'source_unit', source_unit),
        'transaction_label', left(nullif(btrim(coalesce(item->>'label', '')), ''), 200),
        'category_id', nullif(item->>'category_id', ''),
        'category_source', nullif(item->>'category_source', ''),
        'category_confidence', item->'category_confidence',
        'category_rationale', left(nullif(btrim(coalesce(item->>'category_rationale', '')), ''), 255),
        'confidence', item->'confidence',
        'ai_provider', CASE WHEN item->>'label' IS NOT NULL THEN 'cloudflare_workers_ai' ELSE NULL END,
        'ai_model', NULL,
        'review_required', CASE
          WHEN jsonb_typeof(item->'review_required') = 'boolean' THEN (item->>'review_required')::boolean
          ELSE (NOT is_personal OR coalesce(item->>'currency', currency_code, 'XXX') = 'XXX')
        END,
        'category_review_required', CASE
          WHEN jsonb_typeof(item->'category_review_required') = 'boolean' THEN (item->>'category_review_required')::boolean
          WHEN nullif(item->>'category_id', '') IS NOT NULL AND is_personal THEN false
          WHEN nullif(item->>'category_id', '') IS NOT NULL AND item->>'category_source' IN ('rule', 'workspace_rule') THEN false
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

  SELECT coalesce(statement_metadata->'review_pending_rows', '[]'::jsonb)
  INTO existing_isolated
  FROM public.documents WHERE id = document.id AND workspace_id = job.workspace_id;

  all_pending := pending_rows || existing_isolated;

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
      CASE WHEN jsonb_array_length(all_pending) > 0 THEN jsonb_build_object(
        'source_row_count', jsonb_array_length(p_rows),
        'verified_row_count', saved_count,
        'review_pending_rows', all_pending,
        'review_pending_count', jsonb_array_length(all_pending),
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

  RETURN saved_count + jsonb_array_length(all_pending);
END;
$function$;

-- Append chunk RPC for large multi-batch statements (200-1,000+ pages) so rows save in bounded batches
CREATE OR REPLACE FUNCTION public.append_statement_transactions_chunk(
  p_document_id uuid,
  p_workspace_id uuid,
  p_source_sha256 text,
  p_rows jsonb,
  p_sequence_offset integer DEFAULT 0
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  doc public.documents%rowtype;
  v_formatted jsonb := '[]'::jsonb;
  v_pending jsonb := '[]'::jsonb;
  v_res jsonb;
  v_inserted integer := 0;
  v_isolated jsonb := '[]'::jsonb;
  v_existing_pending jsonb := '[]'::jsonb;
  v_all_pending jsonb := '[]'::jsonb;
  is_personal boolean := true;
BEGIN
  SELECT * INTO doc FROM public.documents
  WHERE id = p_document_id AND workspace_id = p_workspace_id FOR UPDATE;
  IF doc.id IS NULL THEN
    RETURN 0;
  END IF;
  IF doc.source_sha256 IS DISTINCT FROM p_source_sha256 THEN
    RAISE EXCEPTION 'source_checksum_mismatch';
  END IF;
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) = 0 THEN
    RETURN 0;
  END IF;

  SELECT exists(SELECT 1 FROM public.workspaces w WHERE w.id = p_workspace_id AND w.workspace_type = 'personal')
  INTO is_personal;

  WITH formatted AS (
    SELECT
      ordinal,
      jsonb_build_object(
        'transaction_date', CASE WHEN public.is_valid_iso_date(item->>'date') THEN item->>'date' ELSE NULL END,
        'value_date', CASE WHEN public.is_valid_iso_date(item->>'value_date') THEN item->>'value_date' ELSE NULL END,
        'description', nullif(btrim(coalesce(item->>'description', '')), ''),
        'merchant_raw', nullif(btrim(coalesce(item->>'description', '')), ''),
        'merchant_name', nullif(btrim(coalesce(item->>'merchant_name', '')), ''),
        'merchant_name_source', nullif(btrim(coalesce(item->>'merchant_name_source', '')), ''),
        'payment_rail', nullif(btrim(coalesce(item->>'payment_rail', '')), ''),
        'transaction_type', nullif(btrim(coalesce(item->>'transaction_type', '')), ''),
        'identity_type', nullif(btrim(coalesce(item->>'identity_type', '')), ''),
        'direction', item->>'direction',
        'amount', item->>'amount',
        'running_balance', item->>'balance',
        'currency', coalesce(nullif(item->>'currency', ''), doc.statement_metadata->>'currency', 'XXX'),
        'source_page', nullif(item->>'page', '')::int,
        'source_row', nullif(item->>'pageRow', '')::int,
        'statement_sequence', p_sequence_offset + ordinal,
        'extraction_evidence', jsonb_build_object('source_row_index', nullif(item->>'pageRow', '')::int, 'source_unit', coalesce(doc.statement_metadata->>'source_unit', 'page')),
        'transaction_label', left(nullif(btrim(coalesce(item->>'label', '')), ''), 200),
        'category_id', nullif(item->>'category_id', ''),
        'category_source', nullif(item->>'category_source', ''),
        'category_confidence', item->'category_confidence',
        'category_rationale', left(nullif(btrim(coalesce(item->>'category_rationale', '')), ''), 255),
        'confidence', item->'confidence',
        'ai_provider', CASE WHEN item->>'label' IS NOT NULL THEN 'cloudflare_workers_ai' ELSE NULL END,
        'ai_model', NULL,
        'review_required', CASE
          WHEN jsonb_typeof(item->'review_required') = 'boolean' THEN (item->>'review_required')::boolean
          ELSE (NOT is_personal OR coalesce(nullif(item->>'currency', ''), doc.statement_metadata->>'currency', 'XXX') = 'XXX')
        END,
        'category_review_required', CASE
          WHEN jsonb_typeof(item->'category_review_required') = 'boolean' THEN (item->>'category_review_required')::boolean
          WHEN nullif(item->>'category_id', '') IS NOT NULL AND is_personal THEN false
          WHEN nullif(item->>'category_id', '') IS NOT NULL AND item->>'category_source' IN ('rule', 'workspace_rule') THEN false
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
  INTO v_formatted, v_pending
  FROM formatted;

  v_res := public.insert_transaction_rows_resilient(p_document_id, p_workspace_id, v_formatted, p_sequence_offset);
  v_inserted := coalesce((v_res->>'inserted')::integer, 0);
  v_isolated := coalesce(v_res->'isolated', '[]'::jsonb);

  v_existing_pending := coalesce(doc.statement_metadata->'review_pending_rows', '[]'::jsonb);
  v_all_pending := v_existing_pending || v_pending || v_isolated;

  IF jsonb_array_length(v_all_pending) > jsonb_array_length(v_existing_pending) THEN
    UPDATE public.documents
    SET statement_metadata = coalesce(statement_metadata, '{}'::jsonb) || jsonb_build_object(
      'review_pending_rows', v_all_pending,
      'review_pending_count', jsonb_array_length(v_all_pending),
      'review_source_expires_at', coalesce((statement_metadata->>'review_source_expires_at')::timestamptz, now() + interval '7 days')
    )
    WHERE id = p_document_id AND workspace_id = p_workspace_id;
  END IF;

  IF NOT is_personal THEN
    INSERT INTO public.ca_reconciliation_items(workspace_id, transaction_id, status, note)
    SELECT workspace_id, id, 'open', 'Review imported transaction classification'
    FROM public.transactions
    WHERE document_id = p_document_id AND workspace_id = p_workspace_id
    ON CONFLICT (workspace_id, transaction_id) DO NOTHING;
  END IF;

  RETURN v_inserted + jsonb_array_length(v_pending) + jsonb_array_length(v_isolated);
END;
$function$;

REVOKE ALL ON FUNCTION public.append_statement_transactions_chunk(uuid, uuid, text, jsonb, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.append_statement_transactions_chunk(uuid, uuid, text, jsonb, integer) TO service_role;
