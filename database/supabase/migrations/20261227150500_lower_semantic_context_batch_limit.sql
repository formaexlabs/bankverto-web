-- Forward migration (DRAFT — do NOT apply automatically without review)
-- Lower semantic context batch claim size from 35 to 15 rows per dispatch tick.
-- Preserves exact live signature, INVOKER security (prosecdef = false),
-- SET search_path = '', grants, and selection/locking logic.

CREATE OR REPLACE FUNCTION public.claim_statement_semantic_context_batch(
  p_document_id uuid,
  p_dispatch_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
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
  IF workspace_kind IS NULL THEN RETURN NULL; END IF;
  PERFORM public.assert_financial_document_unlocked(doc.id);
  PERFORM 1 FROM public.statement_semantic_dispatch q WHERE q.document_id = doc.id AND q.dispatch_id = p_dispatch_id AND q.state = 'running' AND q.lease_until > clock_timestamp() FOR UPDATE;
  IF NOT FOUND OR NOT public.statement_semantic_consent_valid(doc.id) THEN
    RAISE EXCEPTION 'semantic_dispatch_or_consent_invalid';
  END IF;
  WITH reps AS (
    SELECT DISTINCT ON (e.grp) e.statement_sequence
    FROM public.semantic_eligible_rows(doc.id) e
    ORDER BY e.grp, e.statement_sequence
  ), eligible AS (
    SELECT statement_sequence FROM reps ORDER BY statement_sequence LIMIT 15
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
    ) ORDER BY t.statement_sequence
  ) INTO payload
  FROM claimed c
  JOIN public.transactions t
    ON t.document_id = doc.id AND t.workspace_id = doc.workspace_id AND t.statement_sequence = c.statement_sequence;

  IF payload IS NULL THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('source_sha256', doc.source_sha256, 'batch_id', b, 'workspace_type', workspace_kind, 'rows', payload);
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_statement_semantic_context_batch(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_statement_semantic_context_batch(uuid, uuid) TO service_role;
