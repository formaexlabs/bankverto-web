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



CREATE OR REPLACE FUNCTION public.search_personal_transactions(
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 100,
  p_query text DEFAULT NULL,
  p_review_only boolean DEFAULT false,
  p_direction text DEFAULT NULL,
  p_from date DEFAULT NULL,
  p_to date DEFAULT NULL,
  p_min_amount numeric DEFAULT NULL,
  p_max_amount numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_workspace uuid;
  v_page integer := greatest(1,coalesce(p_page,1));
  v_size integer := greatest(25,least(100,coalesce(p_page_size,100)));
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
  IF p_min_amount IS NOT NULL AND p_min_amount<0
     OR p_max_amount IS NOT NULL AND p_max_amount<0
     OR p_min_amount IS NOT NULL AND p_max_amount IS NOT NULL AND p_min_amount>p_max_amount THEN
    RAISE EXCEPTION 'invalid_transaction_amount_range';
  END IF;

  SELECT w.id INTO v_workspace
  FROM public.workspaces w
  WHERE w.owner_id=v_user AND w.workspace_type='personal'
  ORDER BY w.created_at
  LIMIT 1;

  IF v_workspace IS NULL THEN
    RETURN jsonb_build_object('count',0,'rows','[]'::jsonb);
  END IF;

  WITH filtered AS (
    SELECT
      t.id,t.transaction_date,t.value_date,t.transaction_time,t.bank_reference,
      t.running_balance,t.statement_sequence,t.source_page,t.source_row,
      t.merchant_name,t.merchant_name_source,t.merchant_name_confidence,
      t.merchant_name_incomplete,t.merchant_raw,t.description,t.amount,t.currency,
      t.direction,t.confidence,t.review_required,t.category_id,t.category_source,
      t.category_confidence,t.category_review_required,t.category_rationale,
      t.transaction_label,t.transaction_type,t.payment_rail,t.identity_type
    FROM public.transactions t
    WHERE t.workspace_id=v_workspace
      AND (
        v_query IS NULL
        OR lower(concat_ws(' ',t.merchant_name,t.merchant_raw,t.description,t.bank_reference))
           LIKE '%'||lower(v_query)||'%'
      )
      AND (NOT coalesce(p_review_only,false)
           OR t.review_required OR t.category_review_required OR t.merchant_name_incomplete)
      AND (p_direction IS NULL OR t.direction::text=p_direction)
      AND (p_from IS NULL OR t.transaction_date>=p_from)
      AND (p_to IS NULL OR t.transaction_date<=p_to)
      AND (p_min_amount IS NULL OR t.amount>=p_min_amount)
      AND (p_max_amount IS NULL OR t.amount<=p_max_amount)
  ),
  page_rows AS (
    SELECT *
    FROM filtered
    ORDER BY transaction_date DESC, statement_sequence DESC NULLS LAST, id DESC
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
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.search_personal_transactions(integer,integer,text,boolean,text,date,date,numeric,numeric)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_personal_transactions(integer,integer,text,boolean,text,date,date,numeric,numeric)
  TO authenticated, service_role;



CREATE OR REPLACE FUNCTION public.record_workspace_audit(
  p_workspace_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501';
  END IF;
  IF p_workspace_id IS NULL
     OR NOT (
       public.is_admin()
       OR public.is_workspace_member(p_workspace_id)
       OR EXISTS (
         SELECT 1 FROM public.workspaces w
         WHERE w.id=p_workspace_id AND w.owner_id=v_user
       )
     ) THEN
    RAISE EXCEPTION 'workspace_access_denied' USING ERRCODE='42501';
  END IF;
  IF p_action IS NULL OR p_action !~ '^[a-z0-9_.:-]{1,120}  public.audit_logs,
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

GRANT INSERT, DELETE ON TABLE public.workspace_invites TO authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;


DROP POLICY IF EXISTS bank_statements_select ON storage.objects;
CREATE POLICY bank_statements_select
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id='bank-statements'
  AND EXISTS (
    SELECT 1
    FROM public.documents d
    WHERE d.storage_path=storage.objects.name
      AND (
        public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.workspaces w
          WHERE w.id=d.workspace_id
            AND w.workspace_type='personal'
            AND w.owner_id=(SELECT auth.uid())
        )
        OR (
          EXISTS (
            SELECT 1 FROM public.workspaces w
            WHERE w.id=d.workspace_id AND w.workspace_type='ca'
          )
          AND public.can_access_ca_document(d.id)
        )
      )
  )
);

UPDATE storage.buckets
SET file_size_limit=26214400,
    allowed_mime_types=ARRAY[
      'application/pdf',
      'text/csv',
      'image/jpeg',
      'image/png'
    ]::text[]
WHERE id='bank-statements';

     OR p_entity_type IS NULL OR p_entity_type !~ '^[a-z0-9_.:-]{1,80}  public.audit_logs,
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


DROP POLICY IF EXISTS bank_statements_select ON storage.objects;
CREATE POLICY bank_statements_select
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id='bank-statements'
  AND EXISTS (
    SELECT 1
    FROM public.documents d
    WHERE d.storage_path=storage.objects.name
      AND (
        public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.workspaces w
          WHERE w.id=d.workspace_id
            AND w.workspace_type='personal'
            AND w.owner_id=(SELECT auth.uid())
        )
        OR (
          EXISTS (
            SELECT 1 FROM public.workspaces w
            WHERE w.id=d.workspace_id AND w.workspace_type='ca'
          )
          AND public.can_access_ca_document(d.id)
        )
      )
  )
);

UPDATE storage.buckets
SET file_size_limit=26214400,
    allowed_mime_types=ARRAY[
      'application/pdf',
      'text/csv',
      'image/jpeg',
      'image/png'
    ]::text[]
WHERE id='bank-statements';

     OR p_metadata IS NULL OR jsonb_typeof(p_metadata)<>'object'
     OR pg_column_size(p_metadata)>16384 THEN
    RAISE EXCEPTION 'invalid_audit_event';
  END IF;

  INSERT INTO public.audit_logs(
    workspace_id,actor_id,action,entity_type,entity_id,metadata
  ) VALUES (
    p_workspace_id,v_user,p_action,p_entity_type,p_entity_id,p_metadata
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.record_workspace_audit(uuid,text,text,uuid,jsonb)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_workspace_audit(uuid,text,text,uuid,jsonb)
  TO authenticated, service_role;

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


DROP POLICY IF EXISTS bank_statements_select ON storage.objects;
CREATE POLICY bank_statements_select
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id='bank-statements'
  AND EXISTS (
    SELECT 1
    FROM public.documents d
    WHERE d.storage_path=storage.objects.name
      AND (
        public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.workspaces w
          WHERE w.id=d.workspace_id
            AND w.workspace_type='personal'
            AND w.owner_id=(SELECT auth.uid())
        )
        OR (
          EXISTS (
            SELECT 1 FROM public.workspaces w
            WHERE w.id=d.workspace_id AND w.workspace_type='ca'
          )
          AND public.can_access_ca_document(d.id)
        )
      )
  )
);

UPDATE storage.buckets
SET file_size_limit=26214400,
    allowed_mime_types=ARRAY[
      'application/pdf',
      'text/csv',
      'image/jpeg',
      'image/png'
    ]::text[]
WHERE id='bank-statements';


CREATE OR REPLACE FUNCTION public.search_personal_transactions(
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 100,
  p_query text DEFAULT NULL,
  p_review_only boolean DEFAULT false,
  p_direction text DEFAULT NULL,
  p_from date DEFAULT NULL,
  p_to date DEFAULT NULL,
  p_min_amount numeric DEFAULT NULL,
  p_max_amount numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_workspace uuid;
  v_page integer := greatest(1,least(coalesce(p_page,1),10000));
  v_size integer := greatest(1,least(coalesce(p_page_size,100),100));
  v_query text := nullif(trim(coalesce(p_query,'')),'');
  v_count bigint;
  v_rows jsonb;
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
  IF coalesce(p_min_amount,0)<0 OR coalesce(p_max_amount,0)<0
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

  SELECT count(*) INTO v_count
  FROM public.transactions t
  WHERE t.workspace_id=v_workspace
    AND (v_query IS NULL OR
         coalesce(t.merchant_name,'') ILIKE '%'||v_query||'%' OR
         coalesce(t.merchant_raw,'') ILIKE '%'||v_query||'%' OR
         coalesce(t.description,'') ILIKE '%'||v_query||'%' OR
         coalesce(t.bank_reference,'') ILIKE '%'||v_query||'%')
    AND (NOT coalesce(p_review_only,false)
         OR t.review_required
         OR t.category_review_required
         OR t.merchant_name_incomplete)
    AND (p_direction IS NULL OR t.direction::text=p_direction)
    AND (p_from IS NULL OR t.transaction_date>=p_from)
    AND (p_to IS NULL OR t.transaction_date<=p_to)
    AND (p_min_amount IS NULL OR abs(t.amount)>=p_min_amount)
    AND (p_max_amount IS NULL OR abs(t.amount)<=p_max_amount);

  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.transaction_date DESC,q.statement_sequence DESC NULLS LAST,q.id DESC),'[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT
      t.id,t.transaction_date,t.value_date,t.transaction_time,t.bank_reference,
      t.running_balance,t.statement_sequence,t.source_page,t.source_row,
      t.merchant_name,t.merchant_name_source,t.merchant_name_confidence,
      t.merchant_name_incomplete,t.merchant_raw,t.description,t.amount,t.currency,
      t.direction,t.confidence,t.review_required,t.category_id,t.category_source,
      t.category_confidence,t.category_review_required,t.category_rationale,
      t.transaction_label,t.transaction_type,t.payment_rail,t.identity_type
    FROM public.transactions t
    WHERE t.workspace_id=v_workspace
      AND (v_query IS NULL OR
           coalesce(t.merchant_name,'') ILIKE '%'||v_query||'%' OR
           coalesce(t.merchant_raw,'') ILIKE '%'||v_query||'%' OR
           coalesce(t.description,'') ILIKE '%'||v_query||'%' OR
           coalesce(t.bank_reference,'') ILIKE '%'||v_query||'%')
      AND (NOT coalesce(p_review_only,false)
           OR t.review_required
           OR t.category_review_required
           OR t.merchant_name_incomplete)
      AND (p_direction IS NULL OR t.direction::text=p_direction)
      AND (p_from IS NULL OR t.transaction_date>=p_from)
      AND (p_to IS NULL OR t.transaction_date<=p_to)
      AND (p_min_amount IS NULL OR abs(t.amount)>=p_min_amount)
      AND (p_max_amount IS NULL OR abs(t.amount)<=p_max_amount)
    ORDER BY t.transaction_date DESC,t.statement_sequence DESC NULLS LAST,t.id DESC
    OFFSET (v_page-1)*v_size
    LIMIT v_size
  ) q;

  RETURN jsonb_build_object('count',v_count,'rows',v_rows);
END;
$function$;

REVOKE ALL ON FUNCTION public.search_personal_transactions(integer,integer,text,boolean,text,date,date,numeric,numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_personal_transactions(integer,integer,text,boolean,text,date,date,numeric,numeric) TO authenticated, service_role;
