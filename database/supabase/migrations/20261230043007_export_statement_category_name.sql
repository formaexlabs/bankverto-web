-- Emit explicit category_name on single-statement exports so CSV/XLSX/JSON
-- match the website's category column (which reads transactions.category_id -> categories.name)
-- instead of relying solely on transaction_type.
-- Preserves exact signature, SECURITY INVOKER (caller RLS), search_path, grants,
-- duplicate_candidate filtering, and all fields added in 20261213145354 & 20261218034656.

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
    'category_name', c.name,
    'category_source', t.category_source,
    'payment_rail', t.payment_rail,
    'running_balance', t.running_balance::text,
    'bank_reference', t.bank_reference,
    'value_date', t.value_date,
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
