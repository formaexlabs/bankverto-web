-- Forward migration: Allow PAYG extra page packs on Free Personal & Free CA plans,
-- and fix validate_billing_integrity() so payment_transactions accepts kind='payg'
-- for both personal and ca workspaces (strictly matching pack workspace_type when set).
--
-- Built directly from live pg_get_functiondef on efauuvcfhevoqwzuwhvo, preserving
-- exact signatures, SECURITY DEFINER, volatility, search_path, and EXECUTE grants.
-- Does NOT alter has_plan_feature, apply_billing_webhook, get_ca_workspace_usage,
-- or payg_credit_ledger schema.

-- 1. public.validate_billing_integrity()
CREATE OR REPLACE FUNCTION public.validate_billing_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_family text;
  v_workspace_type text;
  v_pack_workspace_type text;
  v_sub_user uuid;
  v_sub_workspace uuid;
begin
  if tg_table_name='subscriptions' then
    select family into v_family from public.billing_plans where id=new.plan_id;
    if v_family is null then raise exception 'billing_plan_not_found'; end if;
    if v_family='ca' then
      if new.workspace_id is null then raise exception 'ca_subscription_requires_workspace'; end if;
      select workspace_type into v_workspace_type from public.workspaces where id=new.workspace_id;
      if v_workspace_type<>'ca' then raise exception 'ca_subscription_requires_ca_workspace'; end if;
    elsif v_family='personal' then
      if new.workspace_id is not null then raise exception 'personal_subscription_cannot_use_ca_workspace'; end if;
    end if;
    if new.billing_interval not in ('monthly','yearly') then raise exception 'invalid_billing_interval'; end if;
  elsif tg_table_name='payment_transactions' then
    if new.kind='subscription' then
      if new.subscription_id is null or new.plan_id is null then raise exception 'subscription_payment_requires_subscription_and_plan'; end if;
      select s.user_id,s.workspace_id,p.family into v_sub_user,v_sub_workspace,v_family
      from public.subscriptions s join public.billing_plans p on p.id=s.plan_id
      where s.id=new.subscription_id;
      if v_sub_user is null or v_sub_user<>new.user_id then raise exception 'subscription_payment_user_mismatch'; end if;
      if new.workspace_id is distinct from v_sub_workspace then raise exception 'subscription_payment_workspace_mismatch'; end if;
      if new.plan_id is distinct from (select plan_id from public.subscriptions where id=new.subscription_id) then raise exception 'subscription_payment_plan_mismatch'; end if;
    elsif new.kind='payg' then
      if new.workspace_id is null or new.plan_id is not null or new.subscription_id is not null then raise exception 'invalid_payg_payment_scope'; end if;
      select workspace_type into v_workspace_type from public.workspaces where id=new.workspace_id;
      if v_workspace_type is null or v_workspace_type not in ('personal','ca') then
        raise exception 'invalid_payg_workspace';
      end if;
      if coalesce(new.metadata->>'pack_code','') <> '' then
        select workspace_type into v_pack_workspace_type
        from public.payg_packs
        where code = new.metadata->>'pack_code';
        if v_pack_workspace_type is not null and v_pack_workspace_type <> v_workspace_type then
          raise exception 'payg_pack_workspace_mismatch';
        end if;
      end if;
    end if;
  end if;
  return new;
end;
$function$;

REVOKE ALL ON FUNCTION public.validate_billing_integrity() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_billing_integrity() TO postgres, service_role;

-- 2. public.check_document_page_quota(uuid, integer)
CREATE OR REPLACE FUNCTION public.check_document_page_quota(p_document_id uuid, p_page_count integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  u public.document_usage%rowtype;
  doc public.documents%rowtype;
  p public.billing_plans%rowtype;
  v_owner uuid;
  v_used bigint := 0;
  v_pending bigint := 0;
  v_limit integer;
  v_available bigint := 0;
  v_overage bigint := 0;
  v_is_admin boolean := false;
BEGIN
  IF p_page_count IS NULL OR p_page_count < 1 THEN
    RAISE EXCEPTION 'invalid_page_count';
  END IF;

  SELECT * INTO doc FROM public.documents WHERE id = p_document_id;
  IF doc.id IS NULL THEN
    RAISE EXCEPTION 'document_not_found';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(doc.workspace_id::text, 0));
  SELECT owner_id INTO v_owner FROM public.workspaces WHERE id = doc.workspace_id FOR UPDATE;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'document_not_found';
  END IF;

  SELECT * INTO u FROM public.document_usage WHERE document_id = p_document_id;
  IF u.document_id IS NOT NULL AND u.quota_reset_at IS NOT NULL THEN
    RETURN jsonb_build_object('allowed', true, 'remaining', null);
  END IF;

  SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id = v_owner AND role = 'admin') INTO v_is_admin;
  SELECT * INTO p FROM public.billing_plans WHERE id = public.effective_workspace_plan(doc.workspace_id);
  IF p.id IS NULL THEN
    RAISE EXCEPTION 'plan_unavailable';
  END IF;

  v_limit := CASE
    WHEN p.code IN ('personal_free', 'ca_free') AND coalesce(p.page_limit, 0) <= 0 THEN 10
    ELSE p.page_limit
  END;

  IF v_is_admin OR v_limit IS NULL THEN
    RETURN jsonb_build_object('allowed', true, 'remaining', null);
  END IF;

  IF p.code = 'ca_free' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_owner::text, 20261213));
    SELECT coalesce(sum(du.pages), 0) INTO v_used
    FROM public.document_usage du
    JOIN public.workspaces wu ON wu.id = du.workspace_id
    JOIN public.billing_plans bp ON bp.id = public.effective_workspace_plan(wu.id)
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.document_id <> p_document_id
      AND du.quota_reset_at IS NULL
      AND wu.owner_id = v_owner
      AND wu.workspace_type = 'ca'
      AND du.period_start = coalesce(u.period_start, date_trunc('month', now() at time zone 'UTC')::date)
      AND bp.code = 'ca_free'
      AND (d.id IS NULL OR d.status::text IN ('completed', 'processing'));

    SELECT coalesce(sum(d.page_count), 0) INTO v_pending
    FROM public.documents d
    JOIN public.workspaces wu ON wu.id = d.workspace_id
    JOIN public.billing_plans bp ON bp.id = public.effective_workspace_plan(wu.id)
    WHERE d.id <> p_document_id
      AND wu.owner_id = v_owner
      AND wu.workspace_type = 'ca'
      AND bp.code = 'ca_free'
      AND d.status::text IN ('uploaded', 'queued')
      AND d.page_count IS NOT NULL;
  ELSE
    SELECT coalesce(sum(du.pages), 0) INTO v_used
    FROM public.document_usage du
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.document_id <> p_document_id
      AND du.quota_reset_at IS NULL
      AND du.workspace_id = doc.workspace_id
      AND du.period_start = coalesce(u.period_start, date_trunc('month', now() at time zone 'UTC')::date)
      AND (d.id IS NULL OR d.status::text IN ('completed', 'processing'));

    SELECT coalesce(sum(d.page_count), 0) INTO v_pending
    FROM public.documents d
    WHERE d.id <> p_document_id
      AND d.workspace_id = doc.workspace_id
      AND d.status::text IN ('uploaded', 'queued')
      AND d.page_count IS NOT NULL;
  END IF;
  v_used := v_used + v_pending;

  IF v_used + p_page_count > v_limit THEN
    v_overage := (v_used + p_page_count) - v_limit;
    SELECT coalesce(sum(remaining_pages), 0) INTO v_available
    FROM public.payg_credit_ledger
    WHERE workspace_id = doc.workspace_id
      AND pages_delta > 0
      AND remaining_pages > 0
      AND expires_at > clock_timestamp();
    IF v_available < v_overage THEN
      IF p.family = 'ca' THEN
        RAISE EXCEPTION 'ca_page_quota_reached';
      ELSE
        RAISE EXCEPTION 'monthly_page_limit_reached';
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'limit', v_limit,
    'used', v_used,
    'remaining', greatest(0, v_limit - (v_used + p_page_count))
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.check_document_page_quota(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_document_page_quota(uuid, integer) TO postgres, service_role;

-- 3. public.enforce_document_page_quota(uuid, integer)
CREATE OR REPLACE FUNCTION public.enforce_document_page_quota(p_document_id uuid, p_page_count integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  u public.document_usage%rowtype;
  p public.billing_plans%rowtype;
  v_used_others bigint := 0;
  v_existing_pages integer := 0;
  v_target_pages integer := 0;
  v_limit integer;
  v_overage integer := 0;
  v_available bigint := 0;
  v_needed integer := 0;
  v_take integer := 0;
  v_owner uuid;
  v_lot record;
BEGIN
  IF p_page_count IS NULL OR p_page_count < 1 THEN
    RAISE EXCEPTION 'invalid_page_count';
  END IF;

  SELECT * INTO u FROM public.document_usage WHERE document_id = p_document_id;
  IF u.document_id IS NULL THEN
    RAISE EXCEPTION 'usage_record_missing';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(u.workspace_id::text, 0));
  SELECT owner_id INTO v_owner FROM public.workspaces WHERE id = u.workspace_id FOR UPDATE;
  SELECT * INTO u FROM public.document_usage WHERE document_id = p_document_id FOR UPDATE;

  IF u.quota_reset_at IS NOT NULL THEN
    UPDATE public.document_usage
    SET pages = greatest(pages, p_page_count)
    WHERE document_id = p_document_id;
    RETURN;
  END IF;

  v_existing_pages := greatest(0, coalesce(u.pages, 0));
  v_target_pages := greatest(v_existing_pages, p_page_count);
  IF v_target_pages = v_existing_pages AND v_existing_pages >= p_page_count THEN
    RETURN;
  END IF;

  SELECT * INTO p FROM public.billing_plans WHERE id = public.effective_workspace_plan(u.workspace_id);
  IF p.id IS NULL THEN
    RAISE EXCEPTION 'plan_unavailable';
  END IF;

  v_limit := CASE
    WHEN p.code IN ('personal_free', 'ca_free') AND coalesce(p.page_limit, 0) <= 0 THEN 10
    ELSE p.page_limit
  END;

  IF p.code = 'ca_free' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_owner::text, 20261213));
    SELECT coalesce(sum(
      CASE
        WHEN d.id IS NULL OR d.status::text IN ('completed', 'processing') THEN coalesce(du.pages, 0)
        WHEN d.status::text IN ('uploaded', 'queued') THEN coalesce(d.page_count, 0)
        ELSE 0
      END
    ), 0) INTO v_used_others
    FROM public.document_usage du
    JOIN public.workspaces wu ON wu.id = du.workspace_id
    JOIN public.billing_plans bp ON bp.id = public.effective_workspace_plan(wu.id)
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.document_id <> p_document_id
      AND du.quota_reset_at IS NULL
      AND wu.owner_id = v_owner
      AND wu.workspace_type = 'ca'
      AND du.period_start = u.period_start
      AND bp.code = 'ca_free';
  ELSE
    SELECT coalesce(sum(
      CASE
        WHEN d.id IS NULL OR d.status::text IN ('completed', 'processing') THEN coalesce(du.pages, 0)
        WHEN d.status::text IN ('uploaded', 'queued') THEN coalesce(d.page_count, 0)
        ELSE 0
      END
    ), 0) INTO v_used_others
    FROM public.document_usage du
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.document_id <> p_document_id
      AND du.quota_reset_at IS NULL
      AND du.workspace_id = u.workspace_id
      AND du.period_start = u.period_start;
  END IF;

  IF exists(SELECT 1 FROM public.profiles WHERE id = v_owner AND role = 'admin') OR v_limit IS NULL THEN
    v_overage := 0;
  ELSE
    v_overage := greatest(0, (v_used_others + v_target_pages) - v_limit)
      - greatest(0, (v_used_others + v_existing_pages) - v_limit);
  END IF;

  IF v_overage > 0 THEN
    -- Lock eligible unexpired lots for this workspace in FIFO order (earliest expires_at first).
    SELECT coalesce(sum(lot.remaining_pages), 0) INTO v_available
    FROM (
      SELECT remaining_pages
      FROM public.payg_credit_ledger
      WHERE workspace_id = u.workspace_id
        AND pages_delta > 0
        AND remaining_pages > 0
        AND expires_at > clock_timestamp()
      ORDER BY expires_at ASC, created_at ASC
      FOR UPDATE
    ) lot;

    IF v_available < v_overage THEN
      IF p.family = 'ca' THEN
        RAISE EXCEPTION 'ca_page_quota_reached';
      ELSE
        RAISE EXCEPTION 'monthly_page_limit_reached';
      END IF;
    END IF;

    v_needed := v_overage;
    FOR v_lot IN
      SELECT id, remaining_pages, expires_at, pack_id
      FROM public.payg_credit_ledger
      WHERE workspace_id = u.workspace_id
        AND pages_delta > 0
        AND remaining_pages > 0
        AND expires_at > clock_timestamp()
      ORDER BY expires_at ASC, created_at ASC
      FOR UPDATE
    LOOP
      EXIT WHEN v_needed <= 0;
      v_take := least(v_needed, v_lot.remaining_pages);

      UPDATE public.payg_credit_ledger
      SET remaining_pages = remaining_pages - v_take
      WHERE id = v_lot.id;

      INSERT INTO public.payg_credit_allocations (
        workspace_id, document_id, lot_id, pages_allocated
      )
      VALUES (
        u.workspace_id, p_document_id, v_lot.id, v_take
      );

      INSERT INTO public.payg_credit_ledger (
        user_id, workspace_id, pack_id, pages_delta, reason, expires_at
      )
      VALUES (
        v_owner, u.workspace_id, v_lot.pack_id, -v_take, 'processing_usage', v_lot.expires_at
      );

      v_needed := v_needed - v_take;
    END LOOP;
  END IF;

  UPDATE public.document_usage
  SET pages = v_target_pages, payg_pages = payg_pages + v_overage
  WHERE document_id = p_document_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_document_page_quota(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_document_page_quota(uuid, integer) TO postgres, service_role;

-- 4. public.get_statement_upload_allowance(uuid)
CREATE OR REPLACE FUNCTION public.get_statement_upload_allowance(p_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  w public.workspaces%rowtype;
  p public.billing_plans%rowtype;
  used bigint;
  pages_used bigint;
  payg_bal bigint := 0;
  cap integer;
  page_cap integer;
  is_admin_owner boolean := false;
  period date := date_trunc('month', now() at time zone 'UTC')::date;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
  SELECT * INTO w FROM public.workspaces WHERE id = p_workspace_id;
  IF w.id IS NULL OR NOT public.is_workspace_member(w.id)
     OR (w.workspace_type = 'personal' AND w.owner_id IS DISTINCT FROM auth.uid())
     OR w.workspace_type NOT IN ('personal', 'ca') THEN
    RAISE EXCEPTION 'workspace_access_denied';
  END IF;

  SELECT * INTO p FROM public.billing_plans WHERE id = public.effective_workspace_plan(w.id);
  IF p.id IS NULL OR p.family IS DISTINCT FROM w.workspace_type THEN RAISE EXCEPTION 'plan_unavailable'; END IF;

  IF p.code = 'personal_free' THEN
    SELECT count(*), coalesce(sum(du.pages) FILTER (WHERE d.id IS NULL OR d.status::text IN ('completed', 'processing')), 0)
    INTO used, pages_used
    FROM public.document_usage du
    JOIN public.workspaces wu ON wu.id = du.workspace_id
    JOIN public.billing_plans bp ON bp.id = public.effective_workspace_plan(wu.id)
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.quota_reset_at IS NULL AND du.period_start = period
      AND du.user_id = auth.uid() AND wu.owner_id = w.owner_id
      AND wu.workspace_type = 'personal' AND bp.code = 'personal_free';
  ELSIF p.code = 'ca_free' THEN
    SELECT count(*), coalesce(sum(du.pages) FILTER (WHERE d.id IS NULL OR d.status::text IN ('completed', 'processing')), 0)
    INTO used, pages_used
    FROM public.document_usage du
    JOIN public.workspaces wu ON wu.id = du.workspace_id
    JOIN public.billing_plans bp ON bp.id = public.effective_workspace_plan(wu.id)
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.quota_reset_at IS NULL AND du.period_start = period
      AND wu.owner_id = w.owner_id AND wu.workspace_type = 'ca' AND bp.code = 'ca_free';
  ELSE
    SELECT count(*), coalesce(sum(du.pages) FILTER (WHERE d.id IS NULL OR d.status::text IN ('completed', 'processing')), 0)
    INTO used, pages_used
    FROM public.document_usage du
    LEFT JOIN public.documents d ON d.id = du.document_id
    WHERE du.quota_reset_at IS NULL AND du.period_start = period AND du.workspace_id = w.id;
  END IF;

  SELECT exists(SELECT 1 FROM public.profiles WHERE id = w.owner_id AND role = 'admin') INTO is_admin_owner;
  cap := p.upload_limit;
  page_cap := CASE
    WHEN p.code IN ('personal_free', 'ca_free') AND coalesce(p.page_limit, 0) <= 0 THEN 10
    ELSE p.page_limit
  END;
  IF is_admin_owner THEN
    cap := null;
    page_cap := null;
  END IF;

  SELECT coalesce(sum(coalesce(l.remaining_pages, 0)), 0)::bigint INTO payg_bal
  FROM public.payg_credit_ledger l
  WHERE l.workspace_id = w.id
    AND l.pages_delta > 0
    AND l.remaining_pages > 0
    AND l.expires_at > clock_timestamp();

  RETURN jsonb_build_object(
    'workspaceId', w.id,
    'planName', p.name,
    'planCode', p.code,
    'uploadLimit', cap,
    'uploadsUsed', used,
    'uploadsRemaining', CASE WHEN cap IS NULL THEN NULL ELSE greatest(0, cap - used) END,
    'pageLimit', page_cap,
    'pagesUsed', pages_used,
    'pagesRemaining', CASE WHEN page_cap IS NULL THEN NULL ELSE greatest(0, page_cap - pages_used) END,
    'paygBalance', greatest(0, payg_bal)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_statement_upload_allowance(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_statement_upload_allowance(uuid) TO authenticated, postgres;
