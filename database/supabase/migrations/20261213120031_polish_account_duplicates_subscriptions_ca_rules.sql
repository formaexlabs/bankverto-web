-- Personal Finance duplicate prevention on overlapping account statements,
-- counterparty normalization for recurring subscription detection, and
-- retroactive CA rule backfill including Tally ledger/voucher overrides.

CREATE OR REPLACE FUNCTION public.normalize_subscription_counterparty(p_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $function$
  SELECT coalesce(
    nullif(
      btrim(
        regexp_replace(
          regexp_replace(
            regexp_replace(
              regexp_replace(
                regexp_replace(
                  regexp_replace(
                    lower(btrim(coalesce(p_name, ''))),
                    '\s+', ' ', 'g'
                  ),
                  '^((?:upi|imps|neft|rtgs|ach|nach|ecs|pos|card|debit\s+card|credit\s+card|wallet|bank|auto\s*-?\s*pay|autopay|mandate|standing\s+instruction|si|bill)\s+(?:payment|transfer|purchase|debit|charge|settlement|autopay|mandate)?\s*(?:sent|received)?\s*(?:to|from|at|via|for|on)?|(?:spent\s+on|paid\s+to|paid\s+at|payment\s+to|payment\s+from|transfer\s+to|transfer\s+from|received\s+from))\s*[:\-/]*\s*',
                  '',
                  'i'
                ),
                '^((?:upi|imps|neft|rtgs|ach|nach|ecs|pos|card|debit\s+card|credit\s+card|wallet|bank|auto\s*-?\s*pay|autopay|mandate|standing\s+instruction|si|bill)\s+(?:payment|transfer|purchase|debit|charge|settlement|autopay|mandate)?\s*(?:sent|received)?\s*(?:to|from|at|via|for|on)?|(?:spent\s+on|paid\s+to|paid\s+at|payment\s+to|payment\s+from|transfer\s+to|transfer\s+from|received\s+from))\s*[:\-/]*\s*',
                '',
                'i'
              ),
              '\s*\([^)]*@[a-z0-9._-]+\)\s*$', '', 'i'
            ),
            '\s*@[a-z0-9._-]+\s*$', '', 'i'
          ),
          '\.(?:com|in|co\.in|net|org|io|app|ai|biz|co|uk|us|me|dev)(?=$|[\s)/])', '', 'gi'
        ),
        ' /|-_'
      ),
      ''
    ),
    'unknown'
  );
$function$;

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

  IF p_account_id IS NULL THEN
    RETURN 0;
  END IF;

  WITH current_rows AS (
    SELECT
      t.id,
      t.transaction_date,
      t.amount,
      t.direction,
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
      AND d.financial_account_id = p_account_id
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
END;
$function$;

REVOKE ALL ON FUNCTION public.set_document_financial_account(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_document_financial_account(uuid, uuid) TO authenticated;

-- Exclude overlapping account duplicate_candidate rows from spending & analytics totals.
CREATE OR REPLACE VIEW public.personal_spending_events WITH (security_invoker = true) AS
  SELECT t.id, t.workspace_id, t.transaction_date, t.currency, t.category_id, t.amount AS amount
  FROM public.transactions t
  LEFT JOIN public.categories c ON c.id = t.category_id
  WHERE t.direction = 'debit'
    AND NOT coalesce(t.duplicate_candidate, false)
    AND NOT EXISTS (
      SELECT 1 FROM public.transaction_links l
      WHERE l.debit_id = t.id AND l.kind IN ('transfer', 'card_settlement')
    )
    AND CASE
      WHEN c.name IS NOT NULL THEN c.name NOT IN ('Transfers', 'Investments', 'Cash & ATM', 'Refunds & Reversals')
      ELSE coalesce(t.transaction_type, '') NOT IN ('transfer', 'cash_withdrawal', 'cash_deposit', 'refund')
    END
  UNION ALL
  SELECT credit.id, credit.workspace_id, credit.transaction_date, credit.currency, debit.category_id, -credit.amount
  FROM public.transaction_links l
  JOIN public.transactions credit ON credit.id = l.credit_id
  JOIN public.transactions debit ON debit.id = l.debit_id
  LEFT JOIN public.categories c ON c.id = debit.category_id
  WHERE l.kind = 'refund'
    AND NOT coalesce(credit.duplicate_candidate, false)
    AND NOT coalesce(debit.duplicate_candidate, false)
    AND CASE
      WHEN c.name IS NOT NULL THEN c.name NOT IN ('Transfers', 'Investments', 'Cash & ATM', 'Refunds & Reversals')
      ELSE coalesce(debit.transaction_type, '') NOT IN ('transfer', 'cash_withdrawal', 'cash_deposit', 'refund')
    END;

GRANT SELECT ON public.personal_spending_events TO authenticated, service_role;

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
    SELECT *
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
      count(*) FILTER (WHERE direction = 'credit') AS credits,
      count(*) FILTER (WHERE direction = 'debit') AS debits,
      coalesce(sum(amount) FILTER (WHERE direction = 'credit'), 0) AS inflow,
      coalesce(sum(amount) FILTER (WHERE direction = 'debit'), 0) AS outflow,
      min(transaction_date) AS first_date,
      max(transaction_date) AS last_date,
      coalesce(sum(amount) FILTER (
        WHERE direction = 'credit'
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
      coalesce(sum(amount) FILTER (WHERE direction = 'credit'), 0)::text AS inflow,
      coalesce(sum(amount) FILTER (WHERE direction = 'debit'), 0)::text AS outflow,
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

CREATE OR REPLACE FUNCTION public.personal_financial_account_analytics(p_account_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
  v_workspace uuid;
  v_result jsonb;
BEGIN
  SELECT a.workspace_id INTO v_workspace
  FROM public.financial_accounts a
  JOIN public.workspaces w ON w.id = a.workspace_id
  WHERE a.id = p_account_id
    AND w.workspace_type = 'personal'
    AND w.owner_id = (SELECT auth.uid())
    AND w.deleted_at IS NULL;
  IF v_workspace IS NULL THEN RAISE EXCEPTION 'account_not_found'; END IF;

  WITH statement_scope AS (
    SELECT id FROM public.documents WHERE workspace_id = v_workspace AND financial_account_id = p_account_id
  ),
  tx AS (
    SELECT
      t.id,
      t.transaction_date,
      t.direction::text AS direction,
      t.amount,
      coalesce(nullif(t.currency::text, ''), 'XXX') AS currency,
      coalesce(nullif(t.merchant_name, ''), nullif(t.description, ''), 'Statement transaction') AS merchant
    FROM public.transactions t
    JOIN statement_scope d ON d.id = t.document_id
    WHERE t.workspace_id = v_workspace
      AND NOT coalesce(t.duplicate_candidate, false)
  ),
  totals AS (
    SELECT count(*) AS n, min(transaction_date) AS first_date, max(transaction_date) AS last_date FROM tx
  ),
  currency_totals AS (
    SELECT
      currency,
      count(*) AS entries,
      coalesce(sum(amount) FILTER (WHERE direction = 'credit'), 0) AS money_in,
      coalesce(sum(amount) FILTER (WHERE direction = 'debit'), 0) AS money_out
    FROM tx
    GROUP BY currency
  ),
  latest_months AS (
    SELECT DISTINCT date_trunc('month', transaction_date::timestamp) AS month
    FROM tx
    ORDER BY month DESC
    LIMIT 12
  ),
  monthly AS (
    SELECT
      to_char(date_trunc('month', transaction_date::timestamp), 'YYYY-MM') AS month,
      currency,
      coalesce(sum(amount) FILTER (WHERE direction = 'credit'), 0) AS money_in,
      coalesce(sum(amount) FILTER (WHERE direction = 'debit'), 0) AS money_out,
      count(*) AS entries
    FROM tx
    WHERE date_trunc('month', transaction_date::timestamp) IN (SELECT month FROM latest_months)
    GROUP BY 1, 2
  )
  SELECT jsonb_build_object(
    'statementCount', (SELECT count(*) FROM statement_scope),
    'transactionCount', (SELECT n FROM totals),
    'currency', (SELECT CASE WHEN count(*) = 1 THEN min(currency) END FROM currency_totals),
    'moneyIn', (SELECT CASE WHEN count(*) = 1 THEN min(money_in)::text END FROM currency_totals),
    'moneyOut', (SELECT CASE WHEN count(*) = 1 THEN min(money_out)::text END FROM currency_totals),
    'currencyTotals', coalesce((SELECT jsonb_agg(jsonb_build_object('currency', currency, 'moneyIn', money_in::text, 'moneyOut', money_out::text, 'count', entries) ORDER BY currency) FROM currency_totals), '[]'::jsonb),
    'firstDate', (SELECT first_date FROM totals),
    'lastDate', (SELECT last_date FROM totals),
    'monthly', coalesce((SELECT jsonb_agg(jsonb_build_object('month', month, 'currency', currency, 'moneyIn', money_in::text, 'moneyOut', money_out::text, 'count', entries) ORDER BY month ASC, currency) FROM monthly), '[]'::jsonb),
    'recent', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', id, 'date', transaction_date, 'name', merchant, 'direction', direction, 'amount', amount::text, 'currency', currency) ORDER BY transaction_date DESC, id DESC)
      FROM (SELECT * FROM tx ORDER BY transaction_date DESC, id DESC LIMIT 15) recent_tx
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.personal_financial_account_analytics(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.personal_financial_account_analytics(uuid) TO authenticated;

-- Normalize counterparty names across payment rails/domains and exclude duplicates in recurring insights.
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
    SELECT
      coalesce(nullif(trim(t.counterparty_name), ''), nullif(trim(t.merchant_name), ''), nullif(trim(t.description), ''), nullif(trim(t.merchant_raw), ''), 'Unknown') AS raw_merchant,
      public.normalize_subscription_counterparty(
        coalesce(nullif(trim(t.counterparty_name), ''), nullif(trim(t.merchant_name), ''), nullif(trim(t.description), ''), nullif(trim(t.merchant_raw), ''), 'Unknown')
      ) AS norm_key,
      t.currency::text AS currency,
      (CASE WHEN t.recurring_classification_manual THEN coalesce(t.subscription, false)
            ELSE (coalesce(t.subscription, false) OR lower(coalesce(t.transaction_type, '')) = 'subscription' OR lower(coalesce(t.transaction_label, '')) ~ '(^|[^a-z])(subscription|auto[ -]?renewal)([^a-z]|$)')
       END) AS subscription,
      coalesce(t.recurring, false) AS recurring,
      t.amount, t.transaction_date, t.statement_sequence, t.id
    FROM public.transactions t
    WHERE t.workspace_id = v_workspace AND t.direction = 'debit' AND t.amount > 0
      AND NOT coalesce(t.duplicate_candidate, false)
      AND (NOT t.recurring_classification_manual OR t.recurring OR t.subscription)
      AND t.transaction_date BETWEEN v_from AND v_to
      AND coalesce(t.transaction_type, '') NOT IN ('transfer', 'cash_withdrawal', 'cash_deposit', 'refund')
      AND NOT EXISTS (SELECT 1 FROM public.transaction_links l WHERE l.debit_id = t.id AND l.kind IN ('transfer', 'card_settlement'))
  ), cadence AS (
    SELECT s.*,
      lag(s.transaction_date) OVER (PARTITION BY s.norm_key, s.currency ORDER BY s.transaction_date, s.id) AS previous_day,
      lag(s.amount) OVER (PARTITION BY s.norm_key, s.currency ORDER BY s.transaction_date, s.id) AS preceding_amount
    FROM source s
  ), grouped AS (
    SELECT
      s.norm_key,
      coalesce(
        (array_agg(s.raw_merchant ORDER BY length(s.raw_merchant) ASC, s.transaction_date DESC, s.id DESC))[1],
        s.norm_key
      ) AS merchant,
      s.currency,
      bool_or(s.subscription) AS subscription,
      (bool_or(s.recurring) OR coalesce(bool_or(s.norm_key <> 'unknown' AND (s.transaction_date - s.previous_day BETWEEN 25 AND 35 OR s.transaction_date - s.previous_day BETWEEN 355 AND 375) AND abs(s.amount - s.preceding_amount) <= greatest(s.amount, s.preceding_amount) * 0.20), false)) AS recurring,
      count(*) AS tx_count,
      avg(s.amount) AS avg_amount, min(s.amount) AS min_amount, max(s.amount) AS max_amount,
      array_agg(s.amount ORDER BY s.transaction_date DESC, s.statement_sequence DESC NULLS LAST, s.id DESC) AS amounts,
      array_agg(s.transaction_date ORDER BY s.transaction_date DESC, s.statement_sequence DESC NULLS LAST, s.id DESC) AS dates
    FROM cadence s GROUP BY s.norm_key, s.currency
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
        AND sup.merchant_pattern_key IN (
          upper(regexp_replace(btrim(g.merchant), '[^A-Za-z0-9]+', '_', 'g')),
          upper(regexp_replace(btrim(g.norm_key), '[^A-Za-z0-9]+', '_', 'g'))
        )
    )
  ORDER BY g.dates[1] DESC, g.merchant;
END;
$function$;

-- Retroactively apply CA rules (including Tally ledger & voucher overrides) to existing unreviewed rows.
CREATE OR REPLACE FUNCTION public.apply_ca_rule_to_unreviewed(
  p_workspace_id uuid,
  p_rule_id uuid,
  p_client_id uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  r public.ca_rules%rowtype;
  updated integer := 0;
  override_count integer := 0;
  category_kind text;
BEGIN
  IF auth.uid() IS NULL
     OR public.is_ca_workspace_manager(p_workspace_id) IS DISTINCT FROM true
     OR public.has_plan_feature(auth.uid(), p_workspace_id, 'custom_rules') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'rule_access_denied';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_workspace_id::text, 915));
  SELECT * INTO r FROM public.ca_rules WHERE id = p_rule_id AND workspace_id = p_workspace_id AND enabled FOR SHARE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'rule_unavailable'; END IF;

  IF p_client_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.ca_clients WHERE id = p_client_id AND workspace_id = p_workspace_id
  ) THEN
    RAISE EXCEPTION 'rule_client_unavailable';
  END IF;

  SELECT kind::text INTO category_kind
  FROM public.categories
  WHERE id = r.category_id AND (workspace_id IS NULL OR workspace_id = p_workspace_id);

  WITH candidates AS (
    SELECT t.id, cd.client_id
    FROM public.transactions t
    JOIN public.documents d ON d.id = t.document_id
    LEFT JOIN public.client_documents cd ON cd.document_id = d.id
    WHERE t.workspace_id = p_workspace_id
      AND d.status = 'completed'
      AND (p_client_id IS NULL OR cd.client_id = p_client_id)
      AND (
        t.review_required
        OR t.review_status = 'unreviewed'
        OR (
          (r.ledger_account IS NOT NULL OR r.voucher_type_override IS NOT NULL)
          AND cd.client_id IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM public.ca_transaction_tally_overrides o
            WHERE o.client_id = cd.client_id AND o.transaction_id = t.id
          )
        )
      )
      AND NOT EXISTS (SELECT 1 FROM public.document_review_signoffs s WHERE s.document_id = d.id AND s.reopened_at IS NULL)
      AND NOT EXISTS (
        SELECT 1 FROM public.review_periods p
        WHERE p.workspace_id = p_workspace_id
          AND t.transaction_date BETWEEN p.period_start AND p.period_end
          AND p.reopened_at IS NULL
          AND cd.client_id = p.client_id
      )
      AND position(lower(trim(r.pattern)) IN lower(coalesce(t.merchant_raw, t.description, ''))) > 0
      AND (
        SELECT count(*) FROM public.ca_rules x
        WHERE x.workspace_id = p_workspace_id AND x.enabled
          AND position(lower(trim(x.pattern)) IN lower(coalesce(t.merchant_raw, t.description, ''))) > 0
      ) = 1
      AND (
        r.ledger_account IS NOT NULL
        OR r.voucher_type_override IS NOT NULL
        OR (r.merchant_name IS NOT NULL AND coalesce(t.merchant_name_source, '') NOT IN ('manual', 'merchant_memory'))
        OR (category_kind IS NOT NULL AND t.category_source IS DISTINCT FROM 'manual'
            AND (category_kind = 'transfer' OR (category_kind = 'income' AND t.direction = 'credit') OR (category_kind = 'expense' AND t.direction = 'debit')))
      )
    ORDER BY t.id
    LIMIT 10000
  ),
  inserted_overrides AS (
    INSERT INTO public.ca_transaction_tally_overrides (client_id, transaction_id, workspace_id, ledger_account, voucher_type_override, updated_by)
    SELECT c.client_id, c.id, p_workspace_id, r.ledger_account, r.voucher_type_override, auth.uid()
    FROM candidates c
    WHERE c.client_id IS NOT NULL
      AND (r.ledger_account IS NOT NULL OR r.voucher_type_override IS NOT NULL)
    ON CONFLICT (client_id, transaction_id) DO NOTHING
    RETURNING transaction_id
  ),
  updated_tx AS (
    UPDATE public.transactions t
    SET
      merchant_name = CASE
        WHEN r.merchant_name IS NOT NULL AND coalesce(t.merchant_name_source, '') NOT IN ('manual', 'merchant_memory') THEN r.merchant_name
        ELSE t.merchant_name
      END,
      merchant_name_source = CASE
        WHEN r.merchant_name IS NOT NULL AND coalesce(t.merchant_name_source, '') NOT IN ('manual', 'merchant_memory') THEN 'workspace_rule'
        ELSE t.merchant_name_source
      END,
      merchant_name_confidence = CASE
        WHEN r.merchant_name IS NOT NULL AND coalesce(t.merchant_name_source, '') NOT IN ('manual', 'merchant_memory') THEN NULL
        ELSE t.merchant_name_confidence
      END,
      merchant_name_incomplete = CASE
        WHEN r.merchant_name IS NOT NULL AND coalesce(t.merchant_name_source, '') NOT IN ('manual', 'merchant_memory') THEN false
        ELSE t.merchant_name_incomplete
      END,
      category_id = CASE
        WHEN category_kind IS NOT NULL AND t.category_source IS DISTINCT FROM 'manual'
             AND (category_kind = 'transfer' OR (category_kind = 'income' AND t.direction = 'credit') OR (category_kind = 'expense' AND t.direction = 'debit'))
          THEN r.category_id
        ELSE t.category_id
      END,
      category_source = CASE
        WHEN category_kind IS NOT NULL AND t.category_source IS DISTINCT FROM 'manual'
             AND (category_kind = 'transfer' OR (category_kind = 'income' AND t.direction = 'credit') OR (category_kind = 'expense' AND t.direction = 'debit'))
          THEN 'workspace_rule'
        ELSE t.category_source
      END,
      category_review_required = CASE
        WHEN category_kind IS NOT NULL AND t.category_source IS DISTINCT FROM 'manual'
             AND (category_kind = 'transfer' OR (category_kind = 'income' AND t.direction = 'credit') OR (category_kind = 'expense' AND t.direction = 'debit'))
          THEN true
        ELSE t.category_review_required
      END,
      ca_voucher_type = CASE
        WHEN r.voucher_type_override IN ('Payment', 'Receipt', 'Contra') THEN r.voucher_type_override
        ELSE t.ca_voucher_type
      END,
      voucher_type = CASE
        WHEN r.voucher_type_override IN ('Payment', 'Receipt', 'Contra') AND t.exported_at IS NULL THEN r.voucher_type_override
        ELSE t.voucher_type
      END,
      review_status = CASE
        WHEN r.ledger_account IS NOT NULL AND t.review_status = 'unreviewed' THEN 'categorized'
        ELSE t.review_status
      END,
      review_required = CASE
        WHEN r.ledger_account IS NOT NULL AND t.review_required THEN t.review_required
        ELSE true
      END
    FROM candidates c
    WHERE t.id = c.id
    RETURNING t.id
  )
  SELECT
    (SELECT count(*) FROM updated_tx),
    (SELECT count(*) FROM inserted_overrides)
  INTO updated, override_count;

  updated := greatest(updated, override_count);

  INSERT INTO public.audit_logs(workspace_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES(p_workspace_id, auth.uid(), 'ca_rule_applied', 'ca_rule', p_rule_id, jsonb_build_object('client_id', p_client_id, 'updated_count', updated));

  RETURN updated;
END;
$function$;

REVOKE ALL ON FUNCTION public.apply_ca_rule_to_unreviewed(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_ca_rule_to_unreviewed(uuid, uuid, uuid) TO authenticated;
