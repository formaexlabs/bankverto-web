CREATE OR REPLACE FUNCTION public.create_personal_financial_account(
 p_name text,p_institution text DEFAULT NULL::text,
 p_account_type text DEFAULT 'bank'::text,p_currency text DEFAULT 'INR'::text,
 p_last4 text DEFAULT NULL::text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE v_workspace uuid;v_count integer;v_limit integer;v_id uuid;v_code text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
 SELECT id INTO v_workspace FROM public.workspaces
 WHERE owner_id=auth.uid() AND workspace_type='personal' AND deleted_at IS NULL
 ORDER BY created_at LIMIT 1;
 IF v_workspace IS NULL THEN RAISE EXCEPTION 'personal_workspace_required'; END IF;
 IF length(trim(coalesce(p_name,''))) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'invalid_account_name'; END IF;
 IF p_account_type NOT IN ('bank','credit_card','cash','wallet','investment','other') THEN RAISE EXCEPTION 'invalid_account_type'; END IF;
 p_currency:=upper(trim(coalesce(p_currency,'')));
 IF p_currency !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'invalid_currency'; END IF;
 IF p_last4 IS NOT NULL AND trim(p_last4) !~ '^[A-Za-z0-9]{2,8}$' THEN RAISE EXCEPTION 'invalid_account_suffix'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(v_workspace::text,79));
 SELECT code INTO v_code FROM public.billing_plans
 WHERE id=public.effective_workspace_plan(v_workspace);
 v_limit:=CASE
  WHEN public.is_admin() THEN NULL
  WHEN v_code IN ('personal_plus','personal_plus_annual') THEN 3
  WHEN v_code IN ('personal_pro','personal_pro_annual') THEN 6
  ELSE 1 END;
 SELECT count(*) INTO v_count FROM public.financial_accounts
 WHERE workspace_id=v_workspace AND active;
 IF v_limit IS NOT NULL AND v_count>=v_limit THEN
  RAISE EXCEPTION 'multiple_accounts_plan_required';
 END IF;
 INSERT INTO public.financial_accounts(workspace_id,name,institution,account_type,currency,last4,created_by)
 VALUES(v_workspace,trim(p_name),nullif(trim(coalesce(p_institution,'')),''),
  p_account_type,p_currency,nullif(trim(coalesce(p_last4,'')),''),auth.uid())
 RETURNING id INTO v_id;
 RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.create_personal_financial_account(text,text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_personal_financial_account(text,text,text,text,text) TO authenticated;


-- Prevent archive/reactivation from bypassing the active-account limit.
CREATE OR REPLACE FUNCTION public.update_personal_financial_account(
 p_account_id uuid,p_name text,p_institution text,p_account_type text,
 p_currency text,p_last4 text,p_active boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE v_workspace uuid;v_was_active boolean;v_limit integer;v_count integer;v_code text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
 SELECT a.workspace_id,a.active INTO v_workspace,v_was_active
 FROM public.financial_accounts a JOIN public.workspaces w ON w.id=a.workspace_id
 WHERE a.id=p_account_id AND w.owner_id=auth.uid() AND w.workspace_type='personal'
 AND w.deleted_at IS NULL;
 IF v_workspace IS NULL THEN RAISE EXCEPTION 'account_not_found'; END IF;
 IF length(trim(coalesce(p_name,''))) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'invalid_account_name'; END IF;
 IF p_account_type NOT IN ('bank','credit_card','cash','wallet','investment','other') THEN RAISE EXCEPTION 'invalid_account_type'; END IF;
 p_currency:=upper(trim(coalesce(p_currency,'')));
 IF p_currency !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'invalid_currency'; END IF;
 IF p_last4 IS NOT NULL AND trim(p_last4) !~ '^[A-Za-z0-9]{2,8}$' THEN RAISE EXCEPTION 'invalid_account_suffix'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(v_workspace::text,79));
 IF coalesce(p_active,true) AND NOT coalesce(v_was_active,false) THEN
  SELECT code INTO v_code FROM public.billing_plans
    WHERE id=public.effective_workspace_plan(v_workspace);
  v_limit:=CASE WHEN public.is_admin() THEN NULL
   WHEN v_code IN ('personal_plus','personal_plus_annual') THEN 3
   WHEN v_code IN ('personal_pro','personal_pro_annual') THEN 6
   ELSE 1 END;
  SELECT count(*) INTO v_count FROM public.financial_accounts
    WHERE workspace_id=v_workspace AND active;
  IF v_limit IS NOT NULL AND v_count>=v_limit THEN
   RAISE EXCEPTION 'multiple_accounts_plan_required'; END IF;
 END IF;
 UPDATE public.financial_accounts SET name=trim(p_name),
  institution=nullif(trim(coalesce(p_institution,'')),''),
  account_type=p_account_type,currency=p_currency,
  last4=nullif(trim(coalesce(p_last4,'')),''),
  active=coalesce(p_active,true),updated_at=now()
 WHERE id=p_account_id;
END; $$;
REVOKE ALL ON FUNCTION public.update_personal_financial_account(uuid,text,text,text,text,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_personal_financial_account(uuid,text,text,text,text,text,boolean) TO authenticated;
