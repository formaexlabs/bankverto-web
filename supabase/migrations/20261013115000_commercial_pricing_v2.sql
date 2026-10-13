-- Commercial catalog v2: CA-first economics. Paid checkout stays inactive
-- until explicit Razorpay sync + legal launch readiness. No historic billing rows change.
-- Existing data and usage ledger are preserved; monthly quotas apply prospectively.
DO $$
BEGIN
 IF EXISTS (
  SELECT 1 FROM public.subscriptions s JOIN public.billing_plans bp ON bp.id=s.plan_id
  WHERE bp.amount_inr_paise>0 AND s.status IN ('active','authenticated','pending')
 ) THEN
  RAISE EXCEPTION 'paid_subscriptions_require_price_migration_and_customer_notice';
 END IF;
END $$;

WITH proposal(code, amount, uploads, pages, seats, clients, explanation) AS (
 VALUES
 ('personal_free',0,2,50,NULL::int,NULL::int,'For your own finances. Limited statement imports, review and basic spending insights.'),
 ('personal_plus',19900,20,350,NULL::int,NULL::int,'For your own finances. Multiple personal accounts, budgeting and subscription insights.'),
 ('personal_pro',34900,40,800,NULL::int,NULL::int,'For your own finances. Extended reporting, exports and historical analysis.'),
 ('personal_plus_annual',199000,20,350,NULL::int,NULL::int,'Annual Personal Plus subscription; monthly processing limits reset every month.'),
 ('personal_pro_annual',349000,40,800,NULL::int,NULL::int,'Annual Personal Pro subscription; monthly processing limits reset every month.'),
 ('ca_free',0,2,40,1,1,'Single-client CA evaluation tier; no professional accounting exports.'),
 ('ca_solo',69900,50,800,1,20,'For an independent CA/bookkeeper. Tally voucher preparation, ledger mapping and source review.'),
 ('ca_practice',179900,200,3000,5,75,'For a small practice. Client-scoped reviews, reconciliation and larger processing allowances.'),
 ('ca_firm',399900,600,8000,12,250,'For a firm. Shared CA workflows, scheduled exports and greater review capacity.'),
 ('ca_solo_annual',699000,50,800,1,20,'Annual CA Solo subscription; monthly processing allowances still apply.'),
 ('ca_practice_annual',1799000,200,3000,5,75,'Annual CA Practice subscription; monthly processing allowances still apply.'),
 ('ca_firm_annual',3999000,600,8000,12,250,'Annual CA Firm subscription; monthly processing allowances still apply.')
)
UPDATE public.billing_plans bp
SET amount_inr_paise=p.amount,upload_limit=p.uploads,page_limit=p.pages,
 seat_limit=p.seats,client_limit=p.clients,description=p.explanation,updated_at=now()
FROM proposal p WHERE bp.code=p.code;

-- Explicitly avoid representing unbuilt, retired or separately agreed services
-- as already included entitlements. Preserve existing implemented feature keys.
UPDATE public.billing_plans SET
 features=features-'quickbooks_workflows'-'xero_workflows'
  -'quickbooks_integration'-'xero_integration'
  -'accounting_integrations'-'custom_integrations'
  -'dedicated_processing'-'regional_processing'-'data_residency'
  -'custom_data_residency'-'sso'-'sla'-'webhooks'
  -'document_requests',
 updated_at=now()
WHERE family='ca';

-- Enterprise has no published fixed capacity or a promise of on-premises
-- deployment. Scope must be agreed, priced and implemented before purchase.
UPDATE public.billing_plans SET description=
 'By agreement only: confirm processing volume, team access, support scope and deployment requirements before onboarding.',
 features='["all_firm","custom_quotas","enterprise_onboarding"]'::jsonb,
 active=false,razorpay_plan_id=null,updated_at=now()
WHERE code='ca_enterprise';

-- The existing provider IDs are intentionally NOT generated or activated.
-- Personal account groupings are for the subscriber's own/household finances.
-- Bound active account count atomically; new clients require CA workspace.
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

-- Split allocations are useful for personal budgeting, but using ledger_account
-- is an accounting feature available solely to entitled CA workspaces.
-- A crafted API request must not bypass the UI's hidden ledger-account field.
CREATE OR REPLACE FUNCTION public.set_transaction_allocations(p_transaction uuid,p_allocations jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE t public.transactions%rowtype;v_total numeric;v_part jsonb;v_position integer:=0;
 v_allow_ledger boolean:=false;
BEGIN
 SELECT * INTO t FROM public.transactions WHERE id=p_transaction;
 IF t.id IS NULL OR NOT public.can_manage_financial_workspace(t.workspace_id) THEN
  RAISE EXCEPTION 'transaction_access_denied'; END IF;
 PERFORM public.assert_financial_document_unlocked(t.document_id,t.transaction_date);
 IF p_allocations IS NULL OR jsonb_typeof(p_allocations)<>'array'
 OR jsonb_array_length(p_allocations)>30 OR jsonb_array_length(p_allocations)=1
 THEN RAISE EXCEPTION 'invalid_allocations'; END IF;
 SELECT EXISTS(SELECT 1 FROM public.workspaces w WHERE w.id=t.workspace_id
 AND w.workspace_type='ca') AND public.has_plan_feature(
 auth.uid(),t.workspace_id,'ledger_mapping') INTO v_allow_ledger;
 v_total:=0;
 FOR v_part IN SELECT value FROM jsonb_array_elements(p_allocations) LOOP
  IF jsonb_typeof(v_part)<>'object'
   OR length(trim(coalesce(v_part->>'label',''))) NOT BETWEEN 1 AND 160
   OR coalesce(v_part->>'amount','') !~ '^[0-9]{1,15}(\.[0-9]{1,4})?$'
   OR (v_part->>'amount')::numeric<=0
   OR (v_part->>'ledger_account' IS NOT NULL AND length(trim(v_part->>'ledger_account')) NOT BETWEEN 1 AND 160)
  THEN RAISE EXCEPTION 'invalid_allocations'; END IF;
  IF nullif(trim(coalesce(v_part->>'ledger_account','')),'') IS NOT NULL
    AND NOT v_allow_ledger THEN RAISE EXCEPTION 'ca_ledger_mapping_required'; END IF;
  v_total:=v_total+(v_part->>'amount')::numeric;
 END LOOP;
 IF jsonb_array_length(p_allocations)>0 AND v_total<>t.amount
 THEN RAISE EXCEPTION 'allocation_total_mismatch'; END IF;
 DELETE FROM public.transaction_allocations WHERE transaction_id=t.id;
 FOR v_part IN SELECT value FROM jsonb_array_elements(p_allocations) LOOP
  v_position:=v_position+1;
  INSERT INTO public.transaction_allocations
   (transaction_id,workspace_id,position,label,amount,ledger_account,created_by)
  VALUES(t.id,t.workspace_id,v_position,trim(v_part->>'label'),
   (v_part->>'amount')::numeric,nullif(trim(v_part->>'ledger_account'),''),auth.uid());
 END LOOP;
 INSERT INTO public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 VALUES(t.workspace_id,auth.uid(),'transaction.allocations_saved','transaction',t.id,
 jsonb_build_object('count',v_position));
END; $$;
REVOKE ALL ON FUNCTION public.set_transaction_allocations(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_transaction_allocations(uuid,jsonb) TO authenticated;

-- Synced reporting mirror: no stale features should imply the retired direct
-- accounting integrations exist. The active runtime feature gate uses plan.features.
DELETE FROM public.plan_feature_entitlements
WHERE feature_key IN ('quickbooks_integration','xero_integration','accounting_integrations',
 'custom_integrations','sso','data_residency','custom_data_residency','regional_processing',
 'dedicated_processing','sla','webhooks','document_requests');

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
