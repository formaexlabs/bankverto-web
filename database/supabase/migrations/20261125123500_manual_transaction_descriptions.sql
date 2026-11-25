-- Keep user-entered descriptions distinct from all original bank evidence and historic descriptions.
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS manual_description text CHECK (manual_description IS NULL OR (char_length(btrim(manual_description)) BETWEEN 1 AND 2000 AND manual_description=btrim(manual_description)));

CREATE OR REPLACE FUNCTION public.update_transaction_review(p_transaction_id uuid, p_patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user uuid:=auth.uid();
  v_tx public.transactions%rowtype;
  v_workspace_type text;
  v_owner uuid;
  v_category uuid;
  v_merchant_name text;
  v_description text;
  v_manual_description text;
  v_review boolean;
  v_result jsonb;
begin
  if v_user is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if p_transaction_id is null
     or p_patch is null
     or jsonb_typeof(p_patch)<>'object'
     or not exists(select 1 from jsonb_object_keys(p_patch))
  then
    raise exception 'invalid_transaction_patch';
  end if;
  if exists(select 1 from jsonb_object_keys(p_patch) k where k not in ('merchant_name','description','manual_description','category_id','review_required')) then
    raise exception 'invalid_transaction_patch';
  end if;

  select * into v_tx from public.transactions where id=p_transaction_id for update;
  if v_tx.id is null then raise exception 'transaction_not_found' using errcode='P0002'; end if;

  select workspace_type,owner_id into v_workspace_type,v_owner from public.workspaces where id=v_tx.workspace_id;
  if v_workspace_type='personal' then
    if v_owner is distinct from v_user and not public.is_admin() then raise exception 'transaction_access_denied' using errcode='42501'; end if;
  elsif v_workspace_type='ca' then
    if not public.is_ca_workspace_manager(v_tx.workspace_id) and not public.is_admin() then raise exception 'transaction_access_denied' using errcode='42501'; end if;
  else
    raise exception 'transaction_access_denied' using errcode='42501';
  end if;

  if p_patch ? 'merchant_name' then
    if jsonb_typeof(p_patch->'merchant_name')<>'string' then raise exception 'invalid_merchant_name'; end if;
    v_merchant_name:=trim(p_patch->>'merchant_name');
    if length(v_merchant_name) not between 1 and 300 then raise exception 'invalid_merchant_name'; end if;
  end if;

  if p_patch ? 'description' then
    if jsonb_typeof(p_patch->'description')<>'string' then raise exception 'invalid_description'; end if;
    v_description:=p_patch->>'description';
    if length(v_description)>2000 then raise exception 'invalid_description'; end if;
  end if;

  if p_patch ? 'manual_description' then
    if jsonb_typeof(p_patch->'manual_description') not in ('string','null') then raise exception 'invalid_description'; end if;
    v_manual_description:=nullif(btrim(p_patch->>'manual_description'),'');
    if jsonb_typeof(p_patch->'manual_description')='string' and (v_manual_description is null or length(v_manual_description)>2000) then raise exception 'invalid_description'; end if;
  end if;

  if p_patch ? 'review_required' then
    if jsonb_typeof(p_patch->'review_required')<>'boolean' then raise exception 'invalid_review_flag'; end if;
    v_review:=(p_patch->>'review_required')::boolean;
  end if;

  if p_patch ? 'category_id' then
    if jsonb_typeof(p_patch->'category_id')='null' then
      v_category:=null;
    elsif jsonb_typeof(p_patch->'category_id')='string'
      and (p_patch->>'category_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    then
      v_category:=(p_patch->>'category_id')::uuid;
      if not exists(select 1 from public.categories c where c.id=v_category and (c.workspace_id is null or c.workspace_id=v_tx.workspace_id)) then
        raise exception 'category_not_available';
      end if;
    else
      raise exception 'invalid_category';
    end if;
  end if;

  update public.transactions t
  set
    merchant_name=case when p_patch ? 'merchant_name' then v_merchant_name else t.merchant_name end,
    merchant_name_source=case when p_patch ? 'merchant_name' then 'manual' else t.merchant_name_source end,
    merchant_name_confidence=case when p_patch ? 'merchant_name' then 1 else t.merchant_name_confidence end,
    merchant_name_incomplete=case when p_patch ? 'merchant_name' then false else t.merchant_name_incomplete end,
    description=case when p_patch ? 'description' then v_description else t.description end,
    manual_description=case when p_patch ? 'manual_description' then v_manual_description else t.manual_description end,
    category_id=case when p_patch ? 'category_id' then v_category else t.category_id end,
    category_source=case when p_patch ? 'category_id' then 'manual' else t.category_source end,
    category_confidence=case when p_patch ? 'category_id' and v_category is not null then 1 when p_patch ? 'category_id' then null else t.category_confidence end,
    category_review_required=case when p_patch ? 'category_id' then v_category is null else t.category_review_required end,
    category_rationale=case when p_patch ? 'category_id' and v_category is not null then 'Confirmed manually in the transaction ledger' when p_patch ? 'category_id' then 'Category cleared manually' else t.category_rationale end,
    review_required=case when p_patch ? 'review_required' then v_review else t.review_required end
  where t.id=v_tx.id;

  select jsonb_build_object(
    'id',t.id,'merchant_raw',t.merchant_raw,'merchant_name',t.merchant_name,
    'merchant_name_source',t.merchant_name_source,'merchant_name_confidence',t.merchant_name_confidence,
    'merchant_name_incomplete',t.merchant_name_incomplete,'description',t.description,
    'transaction_label',t.transaction_label,'manual_description',t.manual_description,
    'category_id',t.category_id,'category_source',t.category_source,
    'category_confidence',t.category_confidence,'category_review_required',t.category_review_required,
    'category_rationale',t.category_rationale,'review_required',t.review_required
  ) into v_result
  from public.transactions t where t.id=v_tx.id;

  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.search_personal_transactions(p_page integer DEFAULT 1, p_page_size integer DEFAULT 100, p_query text DEFAULT NULL::text, p_review_only boolean DEFAULT false, p_direction text DEFAULT NULL::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_min_amount numeric DEFAULT NULL::numeric, p_max_amount numeric DEFAULT NULL::numeric)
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
      t.transaction_label,t.transaction_type,t.payment_rail,t.identity_type
    FROM public.transactions t
    WHERE t.workspace_id=v_workspace
      AND (
        v_query IS NULL
        OR coalesce(t.merchant_name,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.merchant_raw,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.description,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.manual_description,'') ILIKE '%'||v_query||'%'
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

CREATE OR REPLACE FUNCTION public.export_statement_transaction_snapshot(p_document_id uuid, p_feature text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare v_workspace uuid; result jsonb;
begin
 select workspace_id into v_workspace from public.documents where id=p_document_id and status='completed';
 if auth.uid() is null or v_workspace is null or p_feature is null or p_feature not in ('csv_export','xlsx_export','json_export')
    or public.has_plan_feature(auth.uid(),v_workspace,p_feature) is distinct from true then
  raise exception 'export_access_denied';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'statement_sequence',t.statement_sequence,'transaction_date',t.transaction_date,
  'transaction_time',t.transaction_time,'transaction_label',t.transaction_label,'manual_description',t.manual_description,
  'merchant_raw',t.merchant_raw,'amount',t.amount::text,'transaction_type',t.transaction_type
 ) order by t.transaction_date desc,t.statement_sequence desc nulls last,t.id),'[]'::jsonb) into result
 from (select * from public.transactions where document_id=p_document_id and workspace_id=v_workspace
       order by transaction_date desc,statement_sequence desc nulls last,id limit 25001) t;
 if jsonb_array_length(result)>25000 then raise exception 'export_row_limit'; end if;
 return result;
end; $function$;

-- Preserve existing explicit execution grants and remove default public access.
REVOKE ALL ON FUNCTION public.update_transaction_review(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_transaction_review(uuid,jsonb) TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.search_personal_transactions(integer,integer,text,boolean,text,date,date,numeric,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.search_personal_transactions(integer,integer,text,boolean,text,date,date,numeric,numeric) TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.export_statement_transaction_snapshot(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.export_statement_transaction_snapshot(uuid,text) TO authenticated,service_role;
