-- Auto-pair opposite-direction transfers (0-2 days) across linked Personal
-- financial accounts, exclude internal/self-transfers from consolidated gross
-- Income/Expense totals, support unassigned statement duplicate detection,
-- exclude duplicate_candidate rows from search & exports, and align scheduled
-- export windows with Asia/Kolkata (+05:30).

-- 1. Support unassigned (p_account_id IS NULL) duplicate detection as well as
--    account-scoped duplicate detection.
CREATE OR REPLACE FUNCTION public.detect_account_duplicate_transactions(
  p_document_id uuid,
  p_account_id uuid
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_workspace uuid;
  v_flagged integer := 0;
BEGIN
  SELECT workspace_id INTO v_workspace
  FROM public.documents
  WHERE id = p_document_id;

  IF v_workspace IS NULL THEN
    RETURN 0;
  END IF;

  -- Reset existing duplicate flags for this document so reassignment is idempotent.
  UPDATE public.transactions
  SET duplicate_candidate = false
  WHERE document_id = p_document_id
    AND workspace_id = v_workspace
    AND duplicate_candidate IS TRUE;

  WITH current_rows AS (
    SELECT
      t.id,
      t.transaction_date,
      t.amount,
      t.direction,
      coalesce(t.currency::text, 'XXX') AS currency,
      nullif(regexp_replace(upper(btrim(coalesce(t.bank_reference, ''))), '[^A-Z0-9]+', '', 'g'), '') AS norm_ref,
      nullif(
        regexp_replace(
          lower(btrim(coalesce(nullif(btrim(t.merchant_name), ''), nullif(btrim(t.description), ''), nullif(btrim(t.merchant_raw), ''), ''))),
          '[^a-z0-9]+',
          '',
          'g'
        ),
        ''
      ) AS norm_merchant,
      row_number() OVER (
        PARTITION BY
          t.transaction_date,
          t.amount,
          t.direction,
          coalesce(t.currency::text, 'XXX'),
          coalesce(
            nullif(regexp_replace(upper(btrim(coalesce(t.bank_reference, ''))), '[^A-Z0-9]+', '', 'g'), ''),
            nullif(
              regexp_replace(
                lower(btrim(coalesce(nullif(btrim(t.merchant_name), ''), nullif(btrim(t.description), ''), nullif(btrim(t.merchant_raw), ''), ''))),
                '[^a-z0-9]+',
                '',
                'g'
              ),
              ''
            ),
            ''
          )
        ORDER BY t.statement_sequence NULLS LAST, t.id
      ) AS rn
    FROM public.transactions t
    WHERE t.document_id = p_document_id
      AND t.workspace_id = v_workspace
  ),
  existing_rows AS (
    SELECT
      t.id,
      t.transaction_date,
      t.amount,
      t.direction,
      coalesce(t.currency::text, 'XXX') AS currency,
      nullif(regexp_replace(upper(btrim(coalesce(t.bank_reference, ''))), '[^A-Z0-9]+', '', 'g'), '') AS norm_ref,
      nullif(
        regexp_replace(
          lower(btrim(coalesce(nullif(btrim(t.merchant_name), ''), nullif(btrim(t.description), ''), nullif(btrim(t.merchant_raw), ''), ''))),
          '[^a-z0-9]+',
          '',
          'g'
        ),
        ''
      ) AS norm_merchant
    FROM public.transactions t
    JOIN public.documents d ON d.id = t.document_id
    WHERE t.workspace_id = v_workspace
      AND d.workspace_id = v_workspace
      AND (
        (p_account_id IS NOT NULL AND d.financial_account_id = p_account_id)
        OR (p_account_id IS NULL AND d.financial_account_id IS NULL)
      )
      AND d.id <> p_document_id
      AND d.status = 'completed'
      AND NOT coalesce(t.duplicate_candidate, false)
  ),
  matched AS (
    SELECT c.id
    FROM current_rows c
    WHERE EXISTS (
      SELECT 1
      FROM existing_rows e
      WHERE e.transaction_date = c.transaction_date
        AND e.amount = c.amount
        AND e.direction = c.direction
        AND e.currency = c.currency
        AND (
          (c.norm_ref IS NOT NULL AND e.norm_ref IS NOT NULL AND c.norm_ref = e.norm_ref)
          OR (
            (c.norm_ref IS NULL OR e.norm_ref IS NULL)
            AND c.norm_merchant IS NOT NULL
            AND e.norm_merchant IS NOT NULL
            AND c.norm_merchant = e.norm_merchant
          )
        )
    )
    AND c.rn <= (
      SELECT count(*)
      FROM existing_rows e
      WHERE e.transaction_date = c.transaction_date
        AND e.amount = c.amount
        AND e.direction = c.direction
        AND e.currency = c.currency
        AND (
          (c.norm_ref IS NOT NULL AND e.norm_ref IS NOT NULL AND c.norm_ref = e.norm_ref)
          OR (
            (c.norm_ref IS NULL OR e.norm_ref IS NULL)
            AND c.norm_merchant IS NOT NULL
            AND e.norm_merchant IS NOT NULL
            AND c.norm_merchant = e.norm_merchant
          )
        )
    )
  )
  UPDATE public.transactions t
  SET duplicate_candidate = true
  FROM matched m
  WHERE t.id = m.id
    AND t.workspace_id = v_workspace;

  GET DIAGNOSTICS v_flagged = ROW_COUNT;
  RETURN v_flagged;
END;
$function$;

REVOKE ALL ON FUNCTION public.detect_account_duplicate_transactions(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.detect_account_duplicate_transactions(uuid, uuid) TO service_role;

-- 2. Auto-detect and pair matching opposite-direction transfers (same amount
--    within 0 to 2 days) across the user's linked financial accounts.
CREATE OR REPLACE FUNCTION public.auto_pair_personal_transfers(
  p_workspace_id uuid,
  p_window_days integer DEFAULT 2
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_owner uuid;
  v_window integer := greatest(0, least(coalesce(p_window_days, 2), 7));
  v_paired integer := 0;
BEGIN
  SELECT owner_id INTO v_owner
  FROM public.workspaces
  WHERE id = p_workspace_id
    AND workspace_type = 'personal'
    AND deleted_at IS NULL;

  IF v_owner IS NULL THEN
    RETURN 0;
  END IF;

  IF auth.uid() IS NOT NULL AND auth.uid() <> v_owner THEN
    RAISE EXCEPTION 'transfer_access_denied';
  END IF;

  WITH eligible AS (
    SELECT
      t.id,
      t.transaction_date,
      t.currency::text AS currency,
      t.amount,
      t.direction::text AS direction,
      nullif(regexp_replace(upper(btrim(coalesce(t.bank_reference, ''))), '[^A-Z0-9]+', '', 'g'), '') AS norm_ref,
      a.id AS account_id,
      a.account_type
    FROM public.transactions t
    JOIN public.documents d
      ON d.id = t.document_id
     AND d.workspace_id = p_workspace_id
     AND d.status = 'completed'
    JOIN public.financial_accounts a
      ON a.id = d.financial_account_id
     AND a.workspace_id = p_workspace_id
    WHERE t.workspace_id = p_workspace_id
      AND NOT coalesce(t.duplicate_candidate, false)
      AND t.amount > 0
      AND coalesce(t.currency::text, 'XXX') <> 'XXX'
      AND NOT EXISTS (
        SELECT 1
        FROM public.transaction_links l
        WHERE l.workspace_id = p_workspace_id
          AND (l.debit_id = t.id OR l.credit_id = t.id)
      )
  ),
  raw_pairs AS (
    SELECT
      d.id AS debit_id,
      c.id AS credit_id,
      CASE
        WHEN d.account_type = 'credit_card' OR c.account_type = 'credit_card' THEN 'card_settlement'
        ELSE 'transfer'
      END AS kind,
      (d.norm_ref IS NOT NULL AND length(d.norm_ref) >= 6 AND d.norm_ref = c.norm_ref) AS ref_match,
      abs(d.transaction_date - c.transaction_date) AS day_diff,
      count(*) OVER (PARTITION BY d.id) AS debit_candidates,
      count(*) OVER (PARTITION BY c.id) AS credit_candidates
    FROM eligible d
    JOIN eligible c
      ON d.account_id <> c.account_id
     AND d.currency = c.currency
     AND d.amount = c.amount
     AND abs(d.transaction_date - c.transaction_date) <= v_window
    WHERE d.direction = 'debit'
      AND c.direction = 'credit'
  ),
  ranked_pairs AS (
    SELECT
      debit_id,
      credit_id,
      kind,
      row_number() OVER (PARTITION BY debit_id ORDER BY ref_match DESC, day_diff ASC, credit_id ASC) AS d_rn,
      row_number() OVER (PARTITION BY credit_id ORDER BY ref_match DESC, day_diff ASC, debit_id ASC) AS c_rn
    FROM raw_pairs
    WHERE ref_match OR (debit_candidates = 1 AND credit_candidates = 1)
  ),
  inserted AS (
    INSERT INTO public.transaction_links (workspace_id, debit_id, credit_id, kind, created_by)
    SELECT p_workspace_id, debit_id, credit_id, kind, v_owner
    FROM ranked_pairs
    WHERE d_rn = 1 AND c_rn = 1
    ON CONFLICT DO NOTHING
    RETURNING id
  )
  SELECT count(*) INTO v_paired FROM inserted;

  RETURN v_paired;
END;
$function$;

REVOKE ALL ON FUNCTION public.auto_pair_personal_transfers(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.auto_pair_personal_transfers(uuid, integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.run_personal_auto_transfer_pairing()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_workspace uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication_required';
  END IF;
  SELECT id INTO v_workspace
  FROM public.workspaces
  WHERE owner_id = auth.uid()
    AND workspace_type = 'personal'
    AND deleted_at IS NULL
  ORDER BY created_at, id
  LIMIT 1;
  IF v_workspace IS NULL THEN
    RETURN 0;
  END IF;
  RETURN public.auto_pair_personal_transfers(v_workspace, 2);
END;
$function$;

REVOKE ALL ON FUNCTION public.run_personal_auto_transfer_pairing() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.run_personal_auto_transfer_pairing() TO authenticated;

-- 3. Run auto-transfer pairing when assigning a statement to a financial account.
CREATE OR REPLACE FUNCTION public.set_document_financial_account(p_document_id uuid, p_account_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_workspace uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
  SELECT d.workspace_id INTO v_workspace
  FROM public.documents d
  JOIN public.workspaces w ON w.id = d.workspace_id
  WHERE d.id = p_document_id
    AND w.workspace_type = 'personal'
    AND w.owner_id = auth.uid();
  IF v_workspace IS NULL THEN RAISE EXCEPTION 'document_not_found'; END IF;
  IF p_account_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.financial_accounts a
    WHERE a.id = p_account_id AND a.workspace_id = v_workspace AND a.active
  ) THEN
    RAISE EXCEPTION 'account_not_found';
  END IF;
  UPDATE public.documents SET financial_account_id = p_account_id WHERE id = p_document_id;
  PERFORM public.detect_account_duplicate_transactions(p_document_id, p_account_id);
  IF p_account_id IS NOT NULL THEN
    PERFORM public.auto_pair_personal_transfers(v_workspace, 2);
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_document_financial_account(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_document_financial_account(uuid, uuid) TO authenticated;

-- 4. Exclude internal/self-transfers (paired opposite-direction transfers and
--    explicit self-transfers) from consolidated gross Income/Expense totals on
--    /overview, /dashboard, /analytics, and /reports.
CREATE OR REPLACE FUNCTION public.personal_analytics_for_account(
  p_account_id uuid,
  p_from date DEFAULT NULL,
  p_to date DEFAULT NULL,
  p_currency text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  ws uuid;
  ccy text;
  currencies jsonb;
  result jsonb;
  advanced boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
  SELECT id INTO ws FROM public.workspaces
  WHERE owner_id = auth.uid() AND workspace_type = 'personal'
  ORDER BY created_at, id LIMIT 1;
  IF ws IS NULL THEN RAISE EXCEPTION 'workspace_not_found'; END IF;
  IF p_account_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.financial_accounts a WHERE a.id = p_account_id AND a.workspace_id = ws
  ) THEN
    RAISE EXCEPTION 'account_access_denied';
  END IF;
  IF NOT public.has_plan_feature(auth.uid(), ws, 'basic_analytics') THEN
    RAISE EXCEPTION 'analytics_plan_required';
  END IF;
  advanced := public.has_plan_feature(auth.uid(), ws, 'advanced_analytics');
  IF p_from > p_to THEN RAISE EXCEPTION 'invalid_date_range'; END IF;

  SELECT coalesce(jsonb_agg(currency ORDER BY currency), '[]'::jsonb)
  INTO currencies
  FROM (
    SELECT DISTINCT coalesce(t.currency, 'XXX') AS currency
    FROM public.transactions t
    WHERE t.workspace_id = ws
      AND NOT coalesce(t.duplicate_candidate, false)
      AND (p_account_id IS NULL OR EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.id = t.document_id AND d.workspace_id = ws AND d.financial_account_id = p_account_id
      ))
      AND (p_from IS NULL OR t.transaction_date >= p_from)
      AND (p_to IS NULL OR t.transaction_date <= p_to)
  ) c;

  ccy := coalesce(p_currency, currencies->>0, 'XXX');
  IF ccy !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'invalid_currency'; END IF;

  WITH selected AS MATERIALIZED (
    SELECT
      t.*,
      (
        p_account_id IS NULL
        AND (
          EXISTS (
            SELECT 1 FROM public.transaction_links l
            WHERE (l.debit_id = t.id OR l.credit_id = t.id)
              AND l.kind IN ('transfer', 'card_settlement')
          )
          OR coalesce(t.transaction_type, '') = 'self_transfer'
          OR coalesce(t.identity_type, '') = 'self_transfer'
          OR coalesce(t.merchant_raw, '') ~* '\m(?:self[- ]?transfer|own[- ]?account|internal[- ]?transfer)\M'
          OR coalesce(t.description, '') ~* '\m(?:self[- ]?transfer|own[- ]?account|internal[- ]?transfer)\M'
          OR coalesce(t.merchant_name, '') ~* '\m(?:self[- ]?transfer|own[- ]?account|internal[- ]?transfer)\M'
        )
      ) AS is_internal_transfer
    FROM public.transactions t
    WHERE t.workspace_id = ws
      AND NOT coalesce(t.duplicate_candidate, false)
      AND (p_account_id IS NULL OR EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.id = t.document_id AND d.workspace_id = ws AND d.financial_account_id = p_account_id
      ))
      AND coalesce(t.currency, 'XXX') = ccy
      AND (p_from IS NULL OR t.transaction_date >= p_from)
      AND (p_to IS NULL OR t.transaction_date <= p_to)
  ),
  events AS MATERIALIZED (
    SELECT e.*
    FROM public.personal_spending_events e
    JOIN selected s ON s.id = e.id
    WHERE e.workspace_id = ws
      AND e.currency = ccy
      AND (p_from IS NULL OR e.transaction_date >= p_from)
      AND (p_to IS NULL OR e.transaction_date <= p_to)
  ),
  totals AS (
    SELECT
      count(*) AS count,
      count(*) FILTER (WHERE direction = 'credit' AND NOT is_internal_transfer) AS credits,
      count(*) FILTER (WHERE direction = 'debit' AND NOT is_internal_transfer) AS debits,
      coalesce(sum(amount) FILTER (WHERE direction = 'credit' AND NOT is_internal_transfer), 0) AS inflow,
      coalesce(sum(amount) FILTER (WHERE direction = 'debit' AND NOT is_internal_transfer), 0) AS outflow,
      min(transaction_date) AS first_date,
      max(transaction_date) AS last_date,
      coalesce(sum(amount) FILTER (
        WHERE direction = 'credit'
          AND NOT is_internal_transfer
          AND NOT EXISTS (SELECT 1 FROM public.transaction_links l WHERE l.credit_id = selected.id)
      ), 0) AS adjusted_income
    FROM selected
  ),
  event_totals AS (
    SELECT coalesce(sum(amount), 0) AS spending, count(*) FILTER (WHERE amount > 0) AS spending_count
    FROM events
  ),
  gross_months AS (
    SELECT
      to_char(transaction_date, 'YYYY-MM') AS key,
      coalesce(sum(amount) FILTER (WHERE direction = 'credit' AND NOT is_internal_transfer), 0)::text AS inflow,
      coalesce(sum(amount) FILTER (WHERE direction = 'debit' AND NOT is_internal_transfer), 0)::text AS outflow,
      count(*) AS count
    FROM selected
    GROUP BY 1
  ),
  months AS (
    SELECT
      m.*,
      coalesce((SELECT sum(e.amount) FROM events e WHERE to_char(e.transaction_date, 'YYYY-MM') = m.key), 0)::text AS spending
    FROM gross_months m
    ORDER BY key DESC
    LIMIT CASE WHEN advanced THEN 8 ELSE 3 END
  ),
  merchants AS (
    SELECT
      coalesce(nullif(trim(t.merchant_name), ''), t.description, 'Unidentified transaction') AS name,
      sum(e.amount) AS amount,
      count(*) AS count
    FROM events e
    JOIN public.transactions t
      ON t.id = coalesce((SELECT l.debit_id FROM public.transaction_links l WHERE l.credit_id = e.id AND l.kind = 'refund'), e.id)
    GROUP BY 1
    ORDER BY 2 DESC
    LIMIT CASE WHEN advanced THEN 8 ELSE 3 END
  ),
  cats AS (
    SELECT
      coalesce(c.name, 'Uncategorized') AS name,
      sum(e.amount) AS amount,
      count(*) AS count
    FROM events e
    LEFT JOIN public.categories c ON c.id = e.category_id
    GROUP BY 1
    ORDER BY 2 DESC
    LIMIT CASE WHEN advanced THEN 8 ELSE 3 END
  )
  SELECT jsonb_build_object(
    'currency', ccy,
    'currencies', currencies,
    'count', t.count,
    'credits', t.credits,
    'debits', t.debits,
    'spending_count', e.spending_count,
    'inflow', t.inflow::text,
    'outflow', t.outflow::text,
    'spending', e.spending::text,
    'adjusted_income', t.adjusted_income::text,
    'linked_transfer_count', (
      SELECT count(*) FROM selected s
      WHERE EXISTS (
        SELECT 1 FROM public.transaction_links l
        WHERE (l.debit_id = s.id OR l.credit_id = s.id) AND l.kind IN ('transfer', 'card_settlement')
      )
    ),
    'non_spending_outflow', (t.outflow - coalesce((SELECT sum(amount) FROM events WHERE amount > 0), 0))::text,
    'net_movement', (t.inflow - t.outflow)::text,
    'income', t.inflow::text,
    'expenses', t.outflow::text,
    'net', (t.inflow - t.outflow)::text,
    'advanced_analytics', advanced,
    'history_months', CASE WHEN advanced THEN 8 ELSE 3 END,
    'annualized_spending', CASE
      WHEN advanced AND t.first_date IS NOT NULL
        THEN round(e.spending * 365 / greatest(1, (t.last_date - t.first_date) + 1), 2)::text
      ELSE NULL
    END,
    'months', coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY key) FROM months m), '[]'::jsonb),
    'merchants', coalesce((SELECT jsonb_agg(jsonb_build_object('name', name, 'amount', amount::text, 'count', count) ORDER BY amount DESC) FROM merchants), '[]'::jsonb),
    'categories', coalesce((SELECT jsonb_agg(jsonb_build_object('name', name, 'amount', amount::text, 'count', count) ORDER BY amount DESC) FROM cats), '[]'::jsonb)
  )
  INTO result
  FROM totals t
  CROSS JOIN event_totals e;

  RETURN result;
END;
$function$;

REVOKE ALL ON FUNCTION public.personal_analytics_for_account(uuid, date, date, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.personal_analytics_for_account(uuid, date, date, text) TO authenticated;

-- 5. Exclude duplicate_candidate = true rows from search_personal_transactions.
CREATE OR REPLACE FUNCTION public.search_personal_transactions(
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 100,
  p_query text DEFAULT NULL::text,
  p_review_only boolean DEFAULT false,
  p_direction text DEFAULT NULL::text,
  p_from date DEFAULT NULL::date,
  p_to date DEFAULT NULL::date,
  p_min_amount numeric DEFAULT NULL::numeric,
  p_max_amount numeric DEFAULT NULL::numeric
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_workspace uuid;
  v_page integer := greatest(1,least(coalesce(p_page,1),10000));
  v_size integer := greatest(1,least(coalesce(p_page_size,100),100));
  v_query text := nullif(trim(coalesce(p_query,'')),'');
  v_result jsonb;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501';
  END IF;
  IF v_query IS NOT NULL AND length(v_query)>200 THEN
    RAISE EXCEPTION 'invalid_transaction_query';
  END IF;
  IF p_direction IS NOT NULL AND p_direction NOT IN ('credit','debit') THEN
    RAISE EXCEPTION 'invalid_transaction_direction';
  END IF;
  IF p_from IS NOT NULL AND p_to IS NOT NULL AND p_from>p_to THEN
    RAISE EXCEPTION 'invalid_transaction_date_range';
  END IF;
  IF (p_min_amount IS NOT NULL AND p_min_amount<0)
     OR (p_max_amount IS NOT NULL AND p_max_amount<0)
     OR (p_min_amount IS NOT NULL AND p_max_amount IS NOT NULL AND p_min_amount>p_max_amount) THEN
    RAISE EXCEPTION 'invalid_transaction_amount_range';
  END IF;

  SELECT w.id INTO v_workspace
  FROM public.workspaces w
  WHERE w.owner_id=v_user AND w.workspace_type='personal'
  ORDER BY w.created_at,w.id
  LIMIT 1;

  IF v_workspace IS NULL THEN
    RETURN jsonb_build_object('count',0,'rows','[]'::jsonb);
  END IF;

  WITH filtered AS (
    SELECT
      t.id,t.transaction_date,t.value_date,t.transaction_time,t.bank_reference,
      t.running_balance,t.statement_sequence,t.source_page,t.source_row,
      t.merchant_name,t.merchant_name_source,t.merchant_name_confidence,
      t.merchant_name_incomplete,t.merchant_raw,t.description,t.manual_description,t.amount,t.currency,
      t.direction,t.confidence,t.review_required,t.category_id,t.category_source,
      t.category_confidence,t.category_review_required,t.category_rationale,
      t.transaction_label,t.semantic_model,t.semantic_counterparty,t.transaction_type,t.payment_rail,t.identity_type
    FROM public.transactions t
    WHERE t.workspace_id=v_workspace
      AND NOT coalesce(t.duplicate_candidate, false)
      AND (
        v_query IS NULL
        OR coalesce(t.merchant_name,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.merchant_raw,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.description,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.manual_description,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.transaction_label,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.semantic_counterparty,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.bank_reference,'') ILIKE '%'||v_query||'%'
      )
      AND (
        NOT coalesce(p_review_only,false)
        OR t.review_required
        OR t.category_review_required
        OR t.merchant_name_incomplete
      )
      AND (p_direction IS NULL OR t.direction::text=p_direction)
      AND (p_from IS NULL OR t.transaction_date>=p_from)
      AND (p_to IS NULL OR t.transaction_date<=p_to)
      AND (p_min_amount IS NULL OR abs(t.amount)>=p_min_amount)
      AND (p_max_amount IS NULL OR abs(t.amount)<=p_max_amount)
  ),
  page_rows AS (
    SELECT *
    FROM filtered
    ORDER BY transaction_date DESC,statement_sequence DESC NULLS LAST,id DESC
    OFFSET (v_page-1)*v_size
    LIMIT v_size
  )
  SELECT jsonb_build_object(
    'count',(SELECT count(*) FROM filtered),
    'rows',coalesce(
      (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.transaction_date DESC,p.statement_sequence DESC NULLS LAST,p.id DESC)
       FROM page_rows p),
      '[]'::jsonb
    )
  )
  INTO v_result;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.search_personal_transactions(integer,integer,text,boolean,text,date,date,numeric,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.search_personal_transactions(integer,integer,text,boolean,text,date,date,numeric,numeric) TO authenticated,service_role;

-- 6. Exclude duplicate_candidate = true rows from export snapshots and
--    background export preparation.
CREATE OR REPLACE FUNCTION public.export_transaction_snapshot(
  p_workspace_id uuid,
  p_feature text,
  p_from date DEFAULT NULL,
  p_to date DEFAULT NULL,
  p_client_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  result jsonb;
BEGIN
  IF p_feature NOT IN ('csv_export','xlsx_export','json_export') OR NOT public.has_plan_feature(auth.uid(),p_workspace_id,p_feature) THEN
    RAISE EXCEPTION 'export_access_denied';
  END IF;
  IF p_from > p_to THEN
    RAISE EXCEPTION 'invalid_date_range';
  END IF;
  SELECT coalesce(jsonb_agg(
    to_jsonb(t) || jsonb_build_object(
      'amount', t.amount::text,
      'running_balance', t.running_balance::text,
      'category_name', c.name,
      'ledger_account', l.ledger_account,
      'tax_code', l.tax_code,
      'splits', coalesce((
        SELECT jsonb_agg(jsonb_build_object('label', a.label, 'amount', a.amount::text, 'ledger_account', a.ledger_account) ORDER BY a.position)
        FROM public.transaction_allocations a
        WHERE a.transaction_id = t.id
      ), '[]'::jsonb)
    )
    ORDER BY t.transaction_date DESC, t.statement_sequence DESC NULLS LAST, t.id
  ), '[]'::jsonb)
  INTO result
  FROM (
    SELECT *
    FROM public.transactions t
    WHERE workspace_id = p_workspace_id
      AND NOT coalesce(t.duplicate_candidate, false)
      AND (p_from IS NULL OR transaction_date >= p_from)
      AND (p_to IS NULL OR transaction_date <= p_to)
      AND (p_client_id IS NULL OR EXISTS (
        SELECT 1
        FROM public.client_documents d
        JOIN public.ca_clients cl ON cl.id = d.client_id
        WHERE d.document_id = t.document_id AND cl.id = p_client_id AND cl.workspace_id = p_workspace_id
      ))
    ORDER BY transaction_date DESC, statement_sequence DESC NULLS LAST, id
    LIMIT 25001
  ) t
  LEFT JOIN public.categories c ON c.id = t.category_id
  LEFT JOIN public.ca_ledger_mappings l ON l.workspace_id = t.workspace_id AND l.category_id = t.category_id;
  IF jsonb_array_length(result) > 25000 THEN
    RAISE EXCEPTION 'export_row_limit';
  END IF;
  RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.export_statement_transaction_snapshot(p_document_id uuid, p_feature text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $function$
DECLARE
  v_workspace uuid;
  result jsonb;
BEGIN
  SELECT workspace_id INTO v_workspace FROM public.documents WHERE id = p_document_id AND status = 'completed';
  IF auth.uid() IS NULL OR v_workspace IS NULL OR p_feature IS NULL OR p_feature NOT IN ('csv_export', 'xlsx_export', 'json_export')
     OR public.has_plan_feature(auth.uid(), v_workspace, p_feature) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'export_access_denied';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'statement_sequence', t.statement_sequence,
    'transaction_date', t.transaction_date,
    'transaction_time', t.transaction_time,
    'transaction_label', coalesce(t.humanized_description, t.transaction_label),
    'manual_description', t.manual_description,
    'merchant_name', t.merchant_name,
    'merchant_name_source', t.merchant_name_source,
    'semantic_model', t.semantic_model,
    'semantic_counterparty', t.semantic_counterparty,
    'category_source', t.category_source,
    'payment_rail', t.payment_rail,
    'merchant_raw', t.merchant_raw,
    'amount', t.amount::text,
    'transaction_type', coalesce(t.transaction_type, c.name),
    'currency', t.currency,
    'direction', t.direction
  ) ORDER BY t.transaction_date DESC, t.statement_sequence DESC NULLS LAST, t.id), '[]'::jsonb) INTO result
  FROM (
    SELECT * FROM public.transactions
    WHERE document_id = p_document_id
      AND workspace_id = v_workspace
      AND NOT coalesce(duplicate_candidate, false)
    ORDER BY transaction_date DESC, statement_sequence DESC NULLS LAST, id
    LIMIT 25001
  ) t
  LEFT JOIN public.categories c ON c.id = t.category_id;
  IF jsonb_array_length(result) > 25000 THEN RAISE EXCEPTION 'export_row_limit'; END IF;
  RETURN result;
END;
$function$;

REVOKE ALL ON FUNCTION public.export_statement_transaction_snapshot(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.export_statement_transaction_snapshot(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.prepare_transaction_export(
  p_workspace_id uuid,
  p_format text,
  p_from date DEFAULT NULL::date,
  p_to date DEFAULT NULL::date,
  p_client_id uuid DEFAULT NULL::uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_feature text;
  v_type text;
  v_owner uuid;
  v_client uuid;
  v_export uuid;
  v_count integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
  IF NOT public.consume_api_quota('export') THEN RAISE EXCEPTION 'api_rate_limited'; END IF;
  v_feature := CASE p_format WHEN 'csv' THEN 'csv_export' WHEN 'xlsx' THEN 'xlsx_export' WHEN 'json' THEN 'json_export' ELSE NULL END;
  IF v_feature IS NULL THEN RAISE EXCEPTION 'invalid_export_format'; END IF;
  IF p_from IS NOT NULL AND p_to IS NOT NULL AND p_from > p_to THEN RAISE EXCEPTION 'invalid_date_range'; END IF;
  SELECT workspace_type, owner_id INTO v_type, v_owner FROM public.workspaces WHERE id = p_workspace_id;
  IF v_type IS NULL THEN RAISE EXCEPTION 'workspace_not_found'; END IF;
  IF NOT public.has_plan_feature(v_user, p_workspace_id, v_feature) THEN RAISE EXCEPTION 'export_access_denied'; END IF;

  IF v_type = 'personal' THEN
    IF v_owner <> v_user AND NOT public.is_admin() THEN RAISE EXCEPTION 'export_access_denied'; END IF;
    IF p_client_id IS NOT NULL THEN RAISE EXCEPTION 'invalid_client'; END IF;
  ELSIF v_type = 'ca' THEN
    IF public.is_ca_workspace_manager(p_workspace_id) OR public.is_admin() THEN
      IF p_client_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.ca_clients WHERE id = p_client_id AND workspace_id = p_workspace_id) THEN RAISE EXCEPTION 'invalid_client'; END IF;
      v_client := p_client_id;
    ELSE
      SELECT client_id INTO v_client FROM public.workspace_members WHERE workspace_id = p_workspace_id AND user_id = v_user;
      IF v_client IS NULL THEN RAISE EXCEPTION 'client_access_required'; END IF;
      IF p_client_id IS NOT NULL AND p_client_id <> v_client THEN RAISE EXCEPTION 'client_access_denied'; END IF;
    END IF;
  ELSE
    RAISE EXCEPTION 'workspace_not_found';
  END IF;

  INSERT INTO public.exports(workspace_id, requested_by, format, status, from_date, to_date, client_id, expires_at)
  VALUES(p_workspace_id, v_user, p_format, 'queued', p_from, p_to, v_client, now() + interval '7 days')
  RETURNING id INTO v_export;

  INSERT INTO public.export_snapshot_rows(export_id, ordinal, payload)
  SELECT v_export, row_number() OVER(ORDER BY t.transaction_date DESC, t.statement_sequence DESC NULLS LAST, t.id),
    to_jsonb(t) || jsonb_build_object(
      'transaction_label', coalesce(t.manual_description, t.transaction_label),
      'amount', t.amount::text,
      'running_balance', t.running_balance::text,
      'category_name', c.name,
      'ledger_account', l.ledger_account,
      'tax_code', l.tax_code
    )
  FROM public.transactions t
  LEFT JOIN public.categories c ON c.id = t.category_id
  LEFT JOIN public.ca_ledger_mappings l ON l.workspace_id = t.workspace_id AND l.category_id = t.category_id
  WHERE t.workspace_id = p_workspace_id
    AND NOT coalesce(t.duplicate_candidate, false)
    AND (p_from IS NULL OR t.transaction_date >= p_from)
    AND (p_to IS NULL OR t.transaction_date <= p_to)
    AND (v_client IS NULL OR EXISTS(
      SELECT 1 FROM public.client_documents d JOIN public.ca_clients cl ON cl.id = d.client_id
      WHERE d.document_id = t.document_id AND cl.id = v_client AND cl.workspace_id = p_workspace_id
    ))
  ORDER BY t.transaction_date DESC, t.statement_sequence DESC NULLS LAST, t.id
  LIMIT 100001;
  GET DIAGNOSTICS v_count = row_count;
  IF v_count > 100000 THEN RAISE EXCEPTION 'export_row_limit'; END IF;
  UPDATE public.exports SET row_count = v_count WHERE id = v_export;
  RETURN v_export;
END;
$function$;

REVOKE ALL ON FUNCTION public.prepare_transaction_export(uuid, text, date, date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prepare_transaction_export(uuid, text, date, date, uuid) TO authenticated, service_role;

-- 7. Use Asia/Kolkata (+05:30) calendar dates for scheduled export windows.
CREATE OR REPLACE FUNCTION public.export_schedule_next_utc(p_frequency text, p_today date)
RETURNS timestamptz
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO ''
AS $$
BEGIN
  IF p_frequency = 'daily' THEN RETURN ((p_today + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'); END IF;
  IF p_frequency = 'weekly' THEN RETURN ((date_trunc('week', p_today::timestamp) + interval '7 days') AT TIME ZONE 'Asia/Kolkata'); END IF;
  IF p_frequency = 'monthly' THEN RETURN ((date_trunc('month', p_today::timestamp) + interval '1 month') AT TIME ZONE 'Asia/Kolkata'); END IF;
  RAISE EXCEPTION 'invalid_export_frequency';
END;
$$;

REVOKE ALL ON FUNCTION public.export_schedule_next_utc(text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.export_schedule_next_utc(text, date) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.save_export_schedule(
  p_workspace uuid,
  p_frequency text,
  p_format text,
  p_client uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_kind text;
  v_owner uuid;
  v_id uuid;
  v_pending uuid;
  v_feature text;
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'scheduled_export_access_denied'; END IF;
  SELECT workspace_type, owner_id INTO v_kind, v_owner FROM public.workspaces
  WHERE id = p_workspace AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT (v_kind = 'personal' AND v_owner = v_user
  OR v_kind = 'ca' AND public.is_ca_workspace_manager(p_workspace)) THEN
    RAISE EXCEPTION 'scheduled_export_access_denied';
  END IF;
  IF p_frequency NOT IN ('daily','weekly','monthly') OR p_frequency IS NULL
  OR p_format NOT IN ('csv','xlsx','json') OR p_format IS NULL
  OR (v_kind = 'personal' AND p_client IS NOT NULL)
  OR (p_client IS NOT NULL AND NOT EXISTS(
    SELECT 1 FROM public.ca_clients c WHERE c.id = p_client AND c.workspace_id = p_workspace AND c.status = 'active'
  )) THEN RAISE EXCEPTION 'invalid_scheduled_export'; END IF;
  v_feature := p_format || '_export';
  IF NOT public.has_plan_feature(v_user, p_workspace, v_feature) THEN
    RAISE EXCEPTION 'scheduled_export_feature_unavailable';
  END IF;
  SELECT pending_export_id INTO v_pending FROM public.export_schedules WHERE workspace_id = p_workspace;
  IF v_pending IS NOT NULL THEN RAISE EXCEPTION 'scheduled_export_dispatch_pending'; END IF;
  INSERT INTO public.export_schedules(workspace_id, requested_by, client_id, format, frequency, next_run_at)
  VALUES(p_workspace, v_user, p_client, p_format, p_frequency, public.export_schedule_next_utc(p_frequency, v_today))
  ON CONFLICT (workspace_id) DO UPDATE SET requested_by = excluded.requested_by,
  client_id = excluded.client_id, format = excluded.format, frequency = excluded.frequency,
  next_run_at = excluded.next_run_at, enabled = true, last_error_code = null, last_attempt_on = null, updated_at = now()
  RETURNING id INTO v_id;
  INSERT INTO public.audit_logs(workspace_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES(p_workspace, v_user, 'export_schedule_saved', 'export_schedule', v_id,
  jsonb_build_object('frequency', p_frequency, 'format', p_format));
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_export_schedule(uuid, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_export_schedule(uuid, text, text, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_due_export_schedule()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_item public.export_schedules%ROWTYPE;
  v_today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_start date;
  v_end date;
  v_export uuid;
  v_old_sub text;
  v_old_role text;
BEGIN
  IF (SELECT auth.role()) IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'scheduled_export_service_only'; END IF;
  SELECT * INTO v_item FROM public.export_schedules
  WHERE enabled AND (pending_export_id IS NOT NULL
      OR (next_run_at <= now() AND last_attempt_on IS DISTINCT FROM v_today))
  ORDER BY (pending_export_id IS NOT NULL) DESC, next_run_at, id
  FOR UPDATE SKIP LOCKED LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'idle'); END IF;
  IF v_item.pending_export_id IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'ready', 'exportId', v_item.pending_export_id);
  END IF;
  IF v_item.frequency = 'daily' THEN
    v_start := v_today - 1; v_end := v_today - 1;
  ELSIF v_item.frequency = 'weekly' THEN
    v_start := date_trunc('week', v_today::timestamp)::date - 7;
    v_end := date_trunc('week', v_today::timestamp)::date - 1;
  ELSE
    v_start := (date_trunc('month', v_today::timestamp) - interval '1 month')::date;
    v_end := date_trunc('month', v_today::timestamp)::date - 1;
  END IF;
  UPDATE public.export_schedules SET last_attempt_on = v_today, updated_at = now()
  WHERE id = v_item.id;
  v_old_sub := current_setting('request.jwt.claim.sub', true);
  v_old_role := current_setting('request.jwt.claim.role', true);
  PERFORM set_config('request.jwt.claim.sub', v_item.requested_by::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  BEGIN
    v_export := public.prepare_transaction_export(v_item.workspace_id, v_item.format, v_start, v_end, v_item.client_id);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('request.jwt.claim.sub', coalesce(v_old_sub, ''), true);
    PERFORM set_config('request.jwt.claim.role', coalesce(v_old_role, ''), true);
    UPDATE public.export_schedules SET last_error_code = 'snapshot_unavailable', updated_at = now()
     WHERE id = v_item.id;
    RETURN jsonb_build_object('status', 'skipped');
  END;
  PERFORM set_config('request.jwt.claim.sub', coalesce(v_old_sub, ''), true);
  PERFORM set_config('request.jwt.claim.role', coalesce(v_old_role, ''), true);
  UPDATE public.export_schedules
  SET pending_export_id = v_export, last_export_id = v_export, last_error_code = null,
  next_run_at = public.export_schedule_next_utc(v_item.frequency, v_today), updated_at = now()
  WHERE id = v_item.id;
  INSERT INTO public.audit_logs(workspace_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES(v_item.workspace_id, v_item.requested_by, 'scheduled_export_prepared', 'export', v_export,
  jsonb_build_object('schedule_id', v_item.id, 'period_start', v_start, 'period_end', v_end));
  RETURN jsonb_build_object('status', 'ready', 'exportId', v_export);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_due_export_schedule() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_export_schedule() TO service_role;
