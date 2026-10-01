-- Mobile/product audit database hardening:
-- 1) make transaction edits an explicit authenticated RPC instead of granting
--    direct UPDATE on the financial ledger;
-- 2) remove unnecessary anonymous SELECT grants from private user tables;
-- 3) stop future public functions from inheriting EXECUTE through PUBLIC.

CREATE OR REPLACE FUNCTION public.update_transaction_review(
  p_transaction_id uuid,
  p_patch jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_tx public.transactions%rowtype;
  v_workspace_type text;
  v_owner uuid;
  v_category uuid;
  v_merchant_name text;
  v_description text;
  v_review boolean;
  v_result jsonb;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501';
  END IF;
  IF p_transaction_id IS NULL OR p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object'
     OR jsonb_object_length(p_patch)=0 THEN
    RAISE EXCEPTION 'invalid_transaction_patch';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_object_keys(p_patch) k
    WHERE k NOT IN ('merchant_name','description','category_id','review_required')
  ) THEN
    RAISE EXCEPTION 'invalid_transaction_patch';
  END IF;

  SELECT * INTO v_tx
  FROM public.transactions
  WHERE id=p_transaction_id
  FOR UPDATE;
  IF v_tx.id IS NULL THEN
    RAISE EXCEPTION 'transaction_not_found' USING ERRCODE='P0002';
  END IF;

  SELECT workspace_type,owner_id INTO v_workspace_type,v_owner
  FROM public.workspaces
  WHERE id=v_tx.workspace_id;

  IF v_workspace_type='personal' THEN
    IF v_owner IS DISTINCT FROM v_user AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'transaction_access_denied' USING ERRCODE='42501';
    END IF;
  ELSIF v_workspace_type='ca' THEN
    IF NOT public.can_access_ca_document(v_tx.document_id) THEN
      RAISE EXCEPTION 'transaction_access_denied' USING ERRCODE='42501';
    END IF;
  ELSE
    RAISE EXCEPTION 'transaction_access_denied' USING ERRCODE='42501';
  END IF;

  IF p_patch ? 'merchant_name' THEN
    IF jsonb_typeof(p_patch->'merchant_name') <> 'string' THEN
      RAISE EXCEPTION 'invalid_merchant_name';
    END IF;
    v_merchant_name:=trim(p_patch->>'merchant_name');
    IF length(v_merchant_name) NOT BETWEEN 1 AND 300 THEN
      RAISE EXCEPTION 'invalid_merchant_name';
    END IF;
  END IF;

  IF p_patch ? 'description' THEN
    IF jsonb_typeof(p_patch->'description') <> 'string' THEN
      RAISE EXCEPTION 'invalid_description';
    END IF;
    v_description:=p_patch->>'description';
    IF length(v_description)>2000 THEN
      RAISE EXCEPTION 'invalid_description';
    END IF;
  END IF;

  IF p_patch ? 'review_required' THEN
    IF jsonb_typeof(p_patch->'review_required') <> 'boolean' THEN
      RAISE EXCEPTION 'invalid_review_flag';
    END IF;
    v_review:=(p_patch->>'review_required')::boolean;
  END IF;

  IF p_patch ? 'category_id' THEN
    IF jsonb_typeof(p_patch->'category_id')='null' THEN
      v_category:=NULL;
    ELSIF jsonb_typeof(p_patch->'category_id')='string'
      AND (p_patch->>'category_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    THEN
      v_category:=(p_patch->>'category_id')::uuid;
      IF NOT EXISTS (
        SELECT 1 FROM public.categories c
        WHERE c.id=v_category
          AND (c.workspace_id IS NULL OR c.workspace_id=v_tx.workspace_id)
      ) THEN
        RAISE EXCEPTION 'category_not_available';
      END IF;
    ELSE
      RAISE EXCEPTION 'invalid_category';
    END IF;
  END IF;

  UPDATE public.transactions t SET
    merchant_name = CASE WHEN p_patch ? 'merchant_name' THEN v_merchant_name ELSE t.merchant_name END,
    merchant_name_source = CASE
      WHEN p_patch ? 'merchant_name' AND v_merchant_name IS DISTINCT FROM t.merchant_name THEN 'manual'
      ELSE t.merchant_name_source END,
    merchant_name_confidence = CASE
      WHEN p_patch ? 'merchant_name' AND v_merchant_name IS DISTINCT FROM t.merchant_name THEN 1
      ELSE t.merchant_name_confidence END,
    merchant_name_incomplete = CASE
      WHEN p_patch ? 'merchant_name' AND v_merchant_name IS DISTINCT FROM t.merchant_name THEN false
      ELSE t.merchant_name_incomplete END,
    description = CASE WHEN p_patch ? 'description' THEN v_description ELSE t.description END,
    category_id = CASE WHEN p_patch ? 'category_id' THEN v_category ELSE t.category_id END,
    category_source = CASE WHEN p_patch ? 'category_id' THEN 'manual' ELSE t.category_source END,
    category_confidence = CASE
      WHEN p_patch ? 'category_id' AND v_category IS NOT NULL THEN 1
      WHEN p_patch ? 'category_id' THEN NULL
      ELSE t.category_confidence END,
    category_review_required = CASE
      WHEN p_patch ? 'category_id' THEN v_category IS NULL
      ELSE t.category_review_required END,
    category_rationale = CASE
      WHEN p_patch ? 'category_id' AND v_category IS NOT NULL THEN 'Confirmed manually in the transaction ledger'
      WHEN p_patch ? 'category_id' THEN 'Category cleared manually'
      ELSE t.category_rationale END,
    review_required = CASE WHEN p_patch ? 'review_required' THEN v_review ELSE t.review_required END
  WHERE t.id=v_tx.id;

  SELECT jsonb_build_object(
    'id',t.id,
    'merchant_raw',t.merchant_raw,
    'merchant_name',t.merchant_name,
    'merchant_name_source',t.merchant_name_source,
    'merchant_name_confidence',t.merchant_name_confidence,
    'merchant_name_incomplete',t.merchant_name_incomplete,
    'description',t.description,
    'category_id',t.category_id,
    'category_source',t.category_source,
    'category_confidence',t.category_confidence,
    'category_review_required',t.category_review_required,
    'category_rationale',t.category_rationale,
    'review_required',t.review_required
  ) INTO v_result
  FROM public.transactions t WHERE t.id=v_tx.id;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.update_transaction_review(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_transaction_review(uuid,jsonb) TO authenticated, service_role;

REVOKE SELECT ON TABLE
  public.audit_logs,
  public.billing_webhook_events,
  public.ca_clients,
  public.ca_document_requests,
  public.ca_ledger_mappings,
  public.ca_reconciliation_items,
  public.ca_rules,
  public.client_documents,
  public.documents,
  public.exports,
  public.financial_accounts,
  public.merchant_memory,
  public.payg_credit_ledger,
  public.payment_transactions,
  public.personal_budgets,
  public.processing_jobs,
  public.profiles,
  public.subscriptions,
  public.support_requests,
  public.transactions,
  public.workspace_invites,
  public.workspace_members,
  public.workspaces
FROM anon;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
