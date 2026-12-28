-- Pricing v4 ladder, strict entitlement alignment, DB-driven Personal account caps,
-- workspace-scoped Personal + CA PAYG packs, 12-month lot expiry, FIFO deduction,
-- and idempotent failed-extraction PAYG refunds.
-- Forward-only migration: does NOT delete inactive legacy/v3 rows.

BEGIN;

-- ============================================================================
-- 1. Schema additions: billing_plans.account_limit, payg_packs.workspace_type,
--    payg_credit_ledger.remaining_pages, payg_credit_allocations
-- ============================================================================

ALTER TABLE public.billing_plans
  ADD COLUMN IF NOT EXISTS account_limit integer;

ALTER TABLE public.payg_packs
  ADD COLUMN IF NOT EXISTS workspace_type text;

UPDATE public.payg_packs
SET workspace_type = 'ca'
WHERE workspace_type IS NULL;

ALTER TABLE public.payg_packs
  ALTER COLUMN workspace_type SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payg_packs_workspace_type_check'
      AND conrelid = 'public.payg_packs'::regclass
  ) THEN
    ALTER TABLE public.payg_packs
      ADD CONSTRAINT payg_packs_workspace_type_check
      CHECK (workspace_type IN ('personal', 'ca'));
  END IF;
END $$;

ALTER TABLE public.payg_credit_ledger
  ADD COLUMN IF NOT EXISTS remaining_pages integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payg_credit_ledger_remaining_pages_check'
      AND conrelid = 'public.payg_credit_ledger'::regclass
  ) THEN
    ALTER TABLE public.payg_credit_ledger
      ADD CONSTRAINT payg_credit_ledger_remaining_pages_check
      CHECK (remaining_pages IS NULL OR remaining_pages >= 0);
  END IF;
END $$;

-- Backfill any pre-existing positive purchase lots that have NULL remaining_pages.
UPDATE public.payg_credit_ledger
SET remaining_pages = GREATEST(0, pages_delta)
WHERE reason = 'payg_purchase'
  AND pages_delta > 0
  AND remaining_pages IS NULL;

CREATE TABLE IF NOT EXISTS public.payg_credit_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  lot_id uuid NOT NULL REFERENCES public.payg_credit_ledger(id) ON DELETE RESTRICT,
  pages_allocated integer NOT NULL CHECK (pages_allocated > 0),
  refunded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS payg_credit_allocations_doc_idx
  ON public.payg_credit_allocations (document_id)
  WHERE refunded_at IS NULL;

CREATE INDEX IF NOT EXISTS payg_credit_allocations_workspace_idx
  ON public.payg_credit_allocations (workspace_id, created_at DESC);

CREATE INDEX IF NOT EXISTS payg_credit_allocations_lot_idx
  ON public.payg_credit_allocations (lot_id);

CREATE INDEX IF NOT EXISTS payg_credit_ledger_fifo_idx
  ON public.payg_credit_ledger (workspace_id, expires_at ASC, created_at ASC)
  WHERE pages_delta > 0 AND remaining_pages > 0;

ALTER TABLE public.payg_credit_allocations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.payg_credit_allocations FROM anon, authenticated;
GRANT SELECT ON TABLE public.payg_credit_allocations TO authenticated;
GRANT ALL ON TABLE public.payg_credit_allocations TO service_role;

DROP POLICY IF EXISTS payg_credit_allocations_select ON public.payg_credit_allocations;
CREATE POLICY payg_credit_allocations_select
  ON public.payg_credit_allocations
  FOR SELECT
  TO authenticated
  USING (
    (SELECT public.is_admin())
    OR (SELECT public.is_workspace_member(payg_credit_allocations.workspace_id))
  );

-- ============================================================================
-- 2. Update active billing_plans to Pricing v4 ladder + explicit feature arrays
--    (No all_* markers on active rows => zero unintended inheritance leaks.)
-- ============================================================================

-- personal_free: ₹0, 10 pages, 2 uploads, 1 bank account; CSV only, no Money Assistant
UPDATE public.billing_plans
SET
  amount_inr_paise = 0,
  page_limit = 10,
  upload_limit = 2,
  account_limit = 1,
  features = '["pdf_upload","csv_upload","jpg_upload","png_upload","encrypted_pdf","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","recurring_detection","subscription_detection","duplicate_detection","basic_dashboard","basic_analytics","basic_budgets","csv_export"]'::jsonb,
  updated_at = now()
WHERE code = 'personal_free';

-- personal_plus / personal_plus_annual: ₹199 (19900 paise) / ₹1,990 (199000 paise)
-- Price is UNCHANGED => keep existing razorpay_plan_id intact.
UPDATE public.billing_plans
SET
  amount_inr_paise = 19900,
  page_limit = 60,
  upload_limit = 10,
  account_limit = 3,
  features = '["pdf_upload","csv_upload","jpg_upload","png_upload","encrypted_pdf","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","recurring_detection","subscription_detection","duplicate_detection","basic_dashboard","basic_analytics","basic_budgets","csv_export","xlsx_export","advanced_analytics","advanced_budgeting","multiple_accounts","subscription_calendar","subscription_price_change_detection","annualized_spending","historical_comparisons","priority_processing"]'::jsonb,
  updated_at = now()
WHERE code = 'personal_plus';

UPDATE public.billing_plans
SET
  amount_inr_paise = 199000,
  page_limit = 60,
  upload_limit = 10,
  account_limit = 3,
  features = '["pdf_upload","csv_upload","jpg_upload","png_upload","encrypted_pdf","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","recurring_detection","subscription_detection","duplicate_detection","basic_dashboard","basic_analytics","basic_budgets","csv_export","xlsx_export","advanced_analytics","advanced_budgeting","multiple_accounts","subscription_calendar","subscription_price_change_detection","annualized_spending","historical_comparisons","priority_processing"]'::jsonb,
  updated_at = now()
WHERE code = 'personal_plus_annual';

-- personal_pro / personal_pro_annual: ₹399 (39900 paise) / ₹3,990 (399000 paise)
-- Price CHANGED from ₹349/₹3,490 => clear razorpay_plan_id until new real IDs are synced.
UPDATE public.billing_plans
SET
  amount_inr_paise = 39900,
  page_limit = 150,
  upload_limit = 25,
  account_limit = 8,
  razorpay_plan_id = NULL,
  features = '["pdf_upload","csv_upload","jpg_upload","png_upload","encrypted_pdf","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","recurring_detection","subscription_detection","duplicate_detection","basic_dashboard","basic_analytics","basic_budgets","csv_export","xlsx_export","advanced_analytics","advanced_budgeting","multiple_accounts","subscription_calendar","subscription_price_change_detection","annualized_spending","historical_comparisons","priority_processing","advanced_cashflow","advanced_reports","scheduled_exports","json_export","basic_money_assistant","advanced_money_assistant","long_range_money_assistant","higher_processing_priority"]'::jsonb,
  updated_at = now()
WHERE code = 'personal_pro';

UPDATE public.billing_plans
SET
  amount_inr_paise = 399000,
  page_limit = 150,
  upload_limit = 25,
  account_limit = 8,
  razorpay_plan_id = NULL,
  features = '["pdf_upload","csv_upload","jpg_upload","png_upload","encrypted_pdf","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","recurring_detection","subscription_detection","duplicate_detection","basic_dashboard","basic_analytics","basic_budgets","csv_export","xlsx_export","advanced_analytics","advanced_budgeting","multiple_accounts","subscription_calendar","subscription_price_change_detection","annualized_spending","historical_comparisons","priority_processing","advanced_cashflow","advanced_reports","scheduled_exports","json_export","basic_money_assistant","advanced_money_assistant","long_range_money_assistant","higher_processing_priority"]'::jsonb,
  updated_at = now()
WHERE code = 'personal_pro_annual';

-- ca_free: ₹0, 10 pages, 2 uploads, 1 client, 1 seat; CSV only
UPDATE public.billing_plans
SET
  amount_inr_paise = 0,
  page_limit = 10,
  upload_limit = 2,
  client_limit = 1,
  seat_limit = 1,
  features = '["pdf_upload","csv_upload","jpg_upload","png_upload","encrypted_pdf","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","subscription_detection","duplicate_detection","review_queues","provenance","reconciliation","csv_export"]'::jsonb,
  updated_at = now()
WHERE code = 'ca_free';

-- ca_solo / ca_solo_annual: ₹799 (79900 paise) / ₹7,990 (799000 paise)
UPDATE public.billing_plans
SET
  amount_inr_paise = 79900,
  page_limit = 300,
  upload_limit = 30,
  client_limit = 15,
  seat_limit = 1,
  razorpay_plan_id = NULL,
  features = '["bulk_processing","batch_processing","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","subscription_detection","duplicate_detection","reconciliation","review_queues","custom_rules","ledger_mapping","tally_exports","tally_compatible_exports","csv_export","xlsx_export","json_export","audit_trail","provenance","ca_bulk_upload","ca_multi_bank_accounts","ca_tally_masters_validation"]'::jsonb,
  updated_at = now()
WHERE code = 'ca_solo';

UPDATE public.billing_plans
SET
  amount_inr_paise = 799000,
  page_limit = 300,
  upload_limit = 30,
  client_limit = 15,
  seat_limit = 1,
  razorpay_plan_id = NULL,
  features = '["bulk_processing","batch_processing","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","subscription_detection","duplicate_detection","reconciliation","review_queues","custom_rules","ledger_mapping","tally_exports","tally_compatible_exports","csv_export","xlsx_export","json_export","audit_trail","provenance","ca_bulk_upload","ca_multi_bank_accounts","ca_tally_masters_validation"]'::jsonb,
  updated_at = now()
WHERE code = 'ca_solo_annual';

-- ca_practice / ca_practice_annual: ₹1,999 (199900 paise) / ₹19,990 (1999000 paise)
UPDATE public.billing_plans
SET
  amount_inr_paise = 199900,
  page_limit = 1000,
  upload_limit = 100,
  client_limit = 50,
  seat_limit = 5,
  razorpay_plan_id = NULL,
  features = '["bulk_processing","batch_processing","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","subscription_detection","duplicate_detection","reconciliation","review_queues","custom_rules","ledger_mapping","tally_exports","tally_compatible_exports","csv_export","xlsx_export","json_export","audit_trail","provenance","ca_bulk_upload","ca_multi_bank_accounts","ca_tally_masters_validation","ca_split_vouchers","ca_contra_auto_pairing","ca_suspense_roundtrip","bulk_operations","firm_rule_library","priority_processing","client_portal","team_roles","client_assignment","advanced_review_workflows","advanced_reconciliation","invoice_matching","approval_workflows","advanced_reports","tally_workflows","priority_support"]'::jsonb,
  updated_at = now()
WHERE code = 'ca_practice';

UPDATE public.billing_plans
SET
  amount_inr_paise = 1999000,
  page_limit = 1000,
  upload_limit = 100,
  client_limit = 50,
  seat_limit = 5,
  razorpay_plan_id = NULL,
  features = '["bulk_processing","batch_processing","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","subscription_detection","duplicate_detection","reconciliation","review_queues","custom_rules","ledger_mapping","tally_exports","tally_compatible_exports","csv_export","xlsx_export","json_export","audit_trail","provenance","ca_bulk_upload","ca_multi_bank_accounts","ca_tally_masters_validation","ca_split_vouchers","ca_contra_auto_pairing","ca_suspense_roundtrip","bulk_operations","firm_rule_library","priority_processing","client_portal","team_roles","client_assignment","advanced_review_workflows","advanced_reconciliation","invoice_matching","approval_workflows","advanced_reports","tally_workflows","priority_support"]'::jsonb,
  updated_at = now()
WHERE code = 'ca_practice_annual';

-- ca_firm / ca_firm_annual: ₹4,499 (449900 paise) / ₹44,990 (4499000 paise)
UPDATE public.billing_plans
SET
  amount_inr_paise = 449900,
  page_limit = 3000,
  upload_limit = 300,
  client_limit = 200,
  seat_limit = 12,
  razorpay_plan_id = NULL,
  features = '["bulk_processing","batch_processing","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","subscription_detection","duplicate_detection","reconciliation","review_queues","custom_rules","ledger_mapping","tally_exports","tally_compatible_exports","csv_export","xlsx_export","json_export","audit_trail","provenance","ca_bulk_upload","ca_multi_bank_accounts","ca_tally_masters_validation","ca_split_vouchers","ca_contra_auto_pairing","ca_suspense_roundtrip","bulk_operations","firm_rule_library","priority_processing","client_portal","team_roles","client_assignment","advanced_review_workflows","advanced_reconciliation","invoice_matching","approval_workflows","advanced_reports","tally_workflows","priority_support","ca_maker_reviewer_workflow","scheduled_exports","higher_processing_priority","ca_invoice_bill_allocations","advanced_client_portal","advanced_approval_workflows","firm_automation","firm_rule_management","advanced_audit_controls","high_volume_processing","advanced_onboarding"]'::jsonb,
  updated_at = now()
WHERE code = 'ca_firm';

UPDATE public.billing_plans
SET
  amount_inr_paise = 4499000,
  page_limit = 3000,
  upload_limit = 300,
  client_limit = 200,
  seat_limit = 12,
  razorpay_plan_id = NULL,
  features = '["bulk_processing","batch_processing","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","subscription_detection","duplicate_detection","reconciliation","review_queues","custom_rules","ledger_mapping","tally_exports","tally_compatible_exports","csv_export","xlsx_export","json_export","audit_trail","provenance","ca_bulk_upload","ca_multi_bank_accounts","ca_tally_masters_validation","ca_split_vouchers","ca_contra_auto_pairing","ca_suspense_roundtrip","bulk_operations","firm_rule_library","priority_processing","client_portal","team_roles","client_assignment","advanced_review_workflows","advanced_reconciliation","invoice_matching","approval_workflows","advanced_reports","tally_workflows","priority_support","ca_maker_reviewer_workflow","scheduled_exports","higher_processing_priority","ca_invoice_bill_allocations","advanced_client_portal","advanced_approval_workflows","firm_automation","firm_rule_management","advanced_audit_controls","high_volume_processing","advanced_onboarding"]'::jsonb,
  updated_at = now()
WHERE code = 'ca_firm_annual';

-- Keep plan_feature_entitlements aligned with active billing_plans.features for visibility.
DELETE FROM public.plan_feature_entitlements pfe
USING public.billing_plans bp
WHERE pfe.plan_id = bp.id
  AND bp.code IN (
    'personal_free', 'personal_plus', 'personal_plus_annual', 'personal_pro', 'personal_pro_annual',
    'ca_free', 'ca_solo', 'ca_solo_annual', 'ca_practice', 'ca_practice_annual', 'ca_firm', 'ca_firm_annual'
  );

INSERT INTO public.plan_feature_entitlements (plan_id, feature_key, enabled)
SELECT bp.id, elem.value, true
FROM public.billing_plans bp
CROSS JOIN LATERAL jsonb_array_elements_text(bp.features) AS elem(value)
WHERE bp.code IN (
    'personal_free', 'personal_plus', 'personal_plus_annual', 'personal_pro', 'personal_pro_annual',
    'ca_free', 'ca_solo', 'ca_solo_annual', 'ca_practice', 'ca_practice_annual', 'ca_firm', 'ca_firm_annual'
  )
  AND jsonb_typeof(bp.features) = 'array'
ON CONFLICT (plan_id, feature_key) DO UPDATE SET enabled = EXCLUDED.enabled;

-- ============================================================================
-- 3. Deactivate old PAYG packs & upsert 5 target workspace-scoped packs
-- ============================================================================

UPDATE public.payg_packs
SET active = false
WHERE code IN ('pages_500', 'pages_2000', 'pages_5000');

INSERT INTO public.payg_packs (code, name, pages, amount_inr_paise, workspace_type, active, sort_order)
VALUES
  ('personal_pages_50',   '50 Extra Pages',    50,   19900,  'personal', true, 1),
  ('personal_pages_150',  '150 Extra Pages',   150,  54900,  'personal', true, 2),
  ('ca_pages_250',        '250 Extra Pages',   250,  75000,  'ca',       true, 1),
  ('ca_pages_1000',       '1,000 Extra Pages', 1000, 250000, 'ca',       true, 2),
  ('ca_pages_2500',       '2,500 Extra Pages', 2500, 500000, 'ca',       true, 3)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  pages = EXCLUDED.pages,
  amount_inr_paise = EXCLUDED.amount_inr_paise,
  workspace_type = EXCLUDED.workspace_type,
  active = EXCLUDED.active,
  sort_order = EXCLUDED.sort_order;

-- ============================================================================
-- 4. Update create_personal_financial_account to read billing_plans.account_limit
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_personal_financial_account(
  p_name text,
  p_institution text DEFAULT NULL::text,
  p_account_type text DEFAULT 'bank'::text,
  p_currency text DEFAULT 'INR'::text,
  p_last4 text DEFAULT NULL::text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_workspace uuid;
  v_count integer;
  v_limit integer;
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
  SELECT id INTO v_workspace FROM public.workspaces
  WHERE owner_id = auth.uid() AND workspace_type = 'personal' AND deleted_at IS NULL
  ORDER BY created_at LIMIT 1;
  IF v_workspace IS NULL THEN RAISE EXCEPTION 'personal_workspace_required'; END IF;
  IF length(trim(coalesce(p_name, ''))) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'invalid_account_name'; END IF;
  IF p_account_type NOT IN ('bank', 'credit_card', 'cash', 'wallet', 'investment', 'other') THEN RAISE EXCEPTION 'invalid_account_type'; END IF;
  p_currency := upper(trim(coalesce(p_currency, '')));
  IF p_currency !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'invalid_currency'; END IF;
  IF p_last4 IS NOT NULL AND trim(p_last4) !~ '^[A-Za-z0-9]{2,8}$' THEN RAISE EXCEPTION 'invalid_account_suffix'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_workspace::text, 79));
  IF public.is_admin() THEN
    v_limit := NULL;
  ELSE
    SELECT bp.account_limit INTO v_limit
    FROM public.billing_plans bp
    WHERE bp.id = public.effective_workspace_plan(v_workspace);
  END IF;
  SELECT count(*) INTO v_count FROM public.financial_accounts WHERE workspace_id = v_workspace AND active;
  IF v_limit IS NOT NULL AND v_count >= v_limit THEN
    RAISE EXCEPTION 'multiple_accounts_plan_required';
  END IF;
  INSERT INTO public.financial_accounts(workspace_id, name, institution, account_type, currency, last4, created_by)
  VALUES(v_workspace, trim(p_name), nullif(trim(coalesce(p_institution, '')), ''), p_account_type, p_currency, nullif(trim(coalesce(p_last4, '')), ''), auth.uid())
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_personal_financial_account(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_personal_financial_account(text, text, text, text, text) TO authenticated;

-- ============================================================================
-- 5. Update apply_billing_webhook: 12-month expires_at & remaining_pages on PAYG
-- ============================================================================

CREATE OR REPLACE FUNCTION public.apply_billing_webhook(
  p_event_id text,
  p_event_name text,
  p_created_at bigint,
  p_payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
 event_row public.billing_webhook_events%rowtype;
 entity jsonb;
 payment jsonb;
 ord jsonb;
 refund jsonb;
 s public.subscriptions%rowtype;
 tx public.payment_transactions%rowtype;
 plan public.billing_plans%rowtype;
 next_status text;
 order_id text;
 v_pages integer;
 v_pack uuid;
 v_refund_id text;
 v_refund_payment_id text;
 v_refund_amount bigint;
 v_provider_refunded bigint;
 v_existing_refunded bigint;
 v_observed_refunded bigint;
 v_refunded_total bigint;
 v_refund_ids jsonb;
begin
 if length(p_event_id) not between 1 and 200 or p_created_at is null or p_created_at<0 then
  raise exception 'invalid_event';
 end if;

 insert into billing_webhook_events(razorpay_event_id,event_name,payload)
 values(p_event_id,p_event_name,p_payload)
 on conflict(razorpay_event_id) do nothing;

 select * into event_row
 from billing_webhook_events
 where razorpay_event_id=p_event_id
 for update;

 if event_row.processed_at is not null then
  return '{"received":true,"duplicate":true}'::jsonb;
 end if;

 entity:=p_payload->'subscription'->'entity';
 payment:=p_payload->'payment'->'entity';
 ord:=p_payload->'order'->'entity';
 refund:=p_payload->'refund'->'entity';

 if p_event_name like 'subscription.%' and entity->>'id' is not null then
  select * into s
  from subscriptions
  where razorpay_subscription_id=entity->>'id'
  for update;

  if s.id is null then raise exception 'subscription_not_synchronized'; end if;

  next_status:=case p_event_name
   when 'subscription.activated' then 'active'
   when 'subscription.charged' then 'active'
   when 'subscription.resumed' then 'active'
   when 'subscription.authenticated' then 'authenticated'
   when 'subscription.pending' then 'pending'
   when 'subscription.halted' then 'halted'
   when 'subscription.paused' then 'paused'
   when 'subscription.cancelled' then 'cancelled'
   when 'subscription.completed' then 'completed'
   when 'subscription.expired' then 'expired'
   else null
  end;

  if next_status='cancelled'
    and coalesce(entity->>'cancel_at_cycle_end','0') in ('1','true')
    and to_timestamp((entity->>'current_end')::double precision)>now()
  then
   next_status:='active';
  end if;

  if next_status is not null
    and not (next_status='authenticated' and s.status not in ('created','authenticated'))
    and p_created_at>=s.provider_event_at
    and not (
      p_created_at=s.provider_event_at
      and s.status in ('cancelled','completed','expired')
      and next_status not in ('cancelled','completed','expired')
    )
  then
   select * into plan
   from billing_plans
   where razorpay_plan_id=entity->>'plan_id';

   if plan.id is null or plan.family<>(select family from billing_plans where id=s.plan_id) then
    raise exception 'provider_plan_mismatch';
   end if;

   update subscriptions
   set status=next_status,
       plan_id=plan.id,
       billing_interval=plan.billing_interval,
       provider_event_at=p_created_at,
       current_period_start=to_timestamp((entity->>'current_start')::double precision),
       current_period_end=to_timestamp((entity->>'current_end')::double precision),
       cancel_at_period_end=coalesce(entity->>'cancel_at_cycle_end','0') in ('1','true'),
       razorpay_customer_id=entity->>'customer_id',
       metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object(
        'razorpay_event',p_event_name,
        'plan_change','reconciled'
       )
   where id=s.id;
  end if;

  if p_event_name='subscription.charged' and payment->>'id' is not null then
   insert into payment_transactions(
    user_id,workspace_id,plan_id,subscription_id,kind,status,
    amount_inr_paise,currency,razorpay_order_id,razorpay_payment_id,metadata
   )
   values(
    s.user_id,s.workspace_id,coalesce(plan.id,s.plan_id),s.id,'subscription',
    case when payment->>'status'='captured' then 'captured' else 'authorized' end,
    (payment->>'amount')::integer,payment->>'currency',payment->>'order_id',payment->>'id',
    jsonb_build_object('webhook_event',p_event_name)
   )
   on conflict(razorpay_payment_id) do update
   set status=case when payment_transactions.status in ('captured','partially_refunded','refunded')
     then payment_transactions.status else excluded.status end;
  end if;
 end if;

 if p_event_name in ('payment.captured','payment.authorized','payment.failed','order.paid') then
  order_id:=coalesce(payment->>'order_id',ord->>'id');

  select * into tx
  from payment_transactions
  where razorpay_order_id=order_id
  for update;

  if tx.id is not null then
   next_status:=case p_event_name
    when 'payment.failed' then 'failed'
    when 'payment.authorized' then 'authorized'
    else 'captured'
   end;

   if next_status='captured'
     and (
      coalesce(payment->>'currency',ord->>'currency') is distinct from tx.currency
      or coalesce(payment->>'amount',ord->>'amount_paid')::bigint is distinct from tx.amount_inr_paise::bigint
     )
   then
    raise exception 'payment_amount_mismatch';
   end if;

   if tx.status in ('captured','partially_refunded','refunded') then next_status:=tx.status; end if;

   update payment_transactions
   set status=next_status,
       razorpay_payment_id=case when tx.status in ('captured','partially_refunded','refunded')
        then coalesce(tx.razorpay_payment_id,payment->>'id')
        else coalesce(payment->>'id',razorpay_payment_id) end,
       metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('webhook_event',p_event_name)
   where id=tx.id;

   if p_event_name in ('payment.captured','order.paid')
     and next_status in ('captured','partially_refunded') and tx.kind='payg' then
    v_pages:=(tx.metadata->>'pages')::integer;
    select id into v_pack from payg_packs where code=tx.metadata->>'pack_code';

    if v_pages is null or v_pages<1 or v_pack is null or tx.workspace_id is null then
     raise exception 'invalid_payg_purchase';
    end if;

    insert into payg_credit_ledger(
     user_id,workspace_id,pack_id,payment_transaction_id,pages_delta,remaining_pages,reason,expires_at
    )
    values(
     tx.user_id,tx.workspace_id,v_pack,tx.id,v_pages,v_pages,'payg_purchase',
     clock_timestamp() + interval '12 months'
    )
    on conflict do nothing;
   end if;
  end if;
 end if;

 if p_event_name='refund.processed' then
  v_refund_id:=refund->>'id';
  v_refund_payment_id:=coalesce(refund->>'payment_id',payment->>'id');
  v_refund_amount:=nullif(refund->>'amount','')::bigint;

  if v_refund_id is null
     or v_refund_payment_id is null
     or v_refund_amount is null
     or v_refund_amount<=0
  then
   raise exception 'invalid_refund_payload';
  end if;

  select * into tx
  from payment_transactions
  where razorpay_payment_id=v_refund_payment_id
  for update;

  if tx.id is null then
   raise exception 'refund_payment_not_synchronized';
  end if;

  if coalesce(refund->>'currency',payment->>'currency',tx.currency) is distinct from tx.currency then
   raise exception 'refund_currency_mismatch';
  end if;

  v_refund_ids:=coalesce(tx.metadata->'refund_ids','[]'::jsonb);
  if jsonb_typeof(v_refund_ids)<>'array' then
   v_refund_ids:='[]'::jsonb;
  end if;

  if not (v_refund_ids ? v_refund_id) then
   v_existing_refunded:=coalesce(nullif(tx.metadata->>'refunded_amount_paise','')::bigint,0);
   v_provider_refunded:=coalesce(nullif(payment->>'amount_refunded','')::bigint,0);
   v_observed_refunded:=nullif(tx.metadata->>'refund_event_amount_paise','')::bigint;
   if v_observed_refunded is null then
    select coalesce(sum(receipt.amount),0) into v_observed_refunded
    from (
     select distinct on (e.payload->'refund'->'entity'->>'id')
      (e.payload->'refund'->'entity'->>'amount')::bigint as amount
     from billing_webhook_events e
     where e.event_name='refund.processed' and e.processed_at is not null
      and coalesce(e.payload->'refund'->'entity'->>'payment_id',e.payload->'payment'->'entity'->>'id')=v_refund_payment_id
      and v_refund_ids ? (e.payload->'refund'->'entity'->>'id')
     order by e.payload->'refund'->'entity'->>'id',e.created_at
    ) receipt;
   end if;
   v_observed_refunded:=v_observed_refunded+v_refund_amount;
   v_refunded_total:=greatest(v_provider_refunded,v_existing_refunded,v_observed_refunded);

   if v_refunded_total>tx.amount_inr_paise::bigint then
    raise exception 'refund_amount_mismatch';
   end if;

   next_status:=case
    when v_refunded_total=tx.amount_inr_paise::bigint then 'refunded'
    else 'partially_refunded'
   end;

   update payment_transactions
   set status=next_status,
       metadata=coalesce(metadata,'{}'::jsonb)
        ||jsonb_build_object(
          'webhook_event',p_event_name,
          'last_refund_id',v_refund_id,
          'refunded_amount_paise',v_refunded_total,
          'refund_event_amount_paise',v_observed_refunded,
          'refund_ids',v_refund_ids||to_jsonb(v_refund_id)
        )
        ||case
          when kind='payg' and next_status='partially_refunded'
          then jsonb_build_object('payg_partial_refund_review_required',true)
          else '{}'::jsonb
        end
   where id=tx.id;

   if tx.kind='payg' and next_status='refunded' and exists(
     select 1 from payg_credit_ledger where payment_transaction_id=tx.id and reason='payg_purchase'
   ) then
    v_pages:=(tx.metadata->>'pages')::integer;
    select id into v_pack from payg_packs where code=tx.metadata->>'pack_code';

    if v_pages is null or v_pages<1 or v_pack is null or tx.workspace_id is null then
     raise exception 'invalid_payg_refund';
    end if;

    update payg_credit_ledger
    set remaining_pages = 0
    where payment_transaction_id = tx.id
      and reason = 'payg_purchase';

    insert into payg_credit_ledger(
     user_id,workspace_id,pack_id,payment_transaction_id,pages_delta,reason
    )
    values(tx.user_id,tx.workspace_id,v_pack,tx.id,-v_pages,'payg_refund_reversal')
    on conflict do nothing;
   end if;
  end if;
 end if;

 update billing_webhook_events
 set processed_at=now(),processing_error=null
 where razorpay_event_id=p_event_id;

 return '{"received":true}'::jsonb;
end;
$function$;

REVOKE ALL ON FUNCTION public.apply_billing_webhook(text, text, bigint, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_billing_webhook(text, text, bigint, jsonb) TO service_role;

-- ============================================================================
-- 6. check_document_page_quota & enforce_document_page_quota:
--    Allow paid Personal AND paid CA workspaces to spend FIFO PAYG lots.
--    Block Free tiers (personal_free, ca_free). Strictly workspace-scoped.
-- ============================================================================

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
    IF p.code IN ('personal_free', 'ca_free') THEN
      RAISE EXCEPTION 'monthly_page_limit_reached';
    END IF;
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
    IF p.code IN ('personal_free', 'ca_free') THEN
      RAISE EXCEPTION 'monthly_page_limit_reached';
    END IF;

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

-- ============================================================================
-- 7. Idempotent failed-extraction PAYG refund RPC (service_role only)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.refund_document_payg_pages(p_document_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_alloc record;
  v_owner uuid;
  v_refunded integer := 0;
  v_pack uuid;
  v_expires timestamptz;
BEGIN
  IF p_document_id IS NULL THEN
    RETURN 0;
  END IF;

  FOR v_alloc IN
    SELECT a.id, a.workspace_id, a.lot_id, a.pages_allocated
    FROM public.payg_credit_allocations a
    WHERE a.document_id = p_document_id
      AND a.refunded_at IS NULL
    ORDER BY a.created_at ASC
    FOR UPDATE
  LOOP
    SELECT w.owner_id INTO v_owner
    FROM public.workspaces w
    WHERE w.id = v_alloc.workspace_id;

    SELECT l.pack_id, l.expires_at INTO v_pack, v_expires
    FROM public.payg_credit_ledger l
    WHERE l.id = v_alloc.lot_id
    FOR UPDATE;

    UPDATE public.payg_credit_ledger
    SET remaining_pages = coalesce(remaining_pages, 0) + v_alloc.pages_allocated
    WHERE id = v_alloc.lot_id;

    UPDATE public.payg_credit_allocations
    SET refunded_at = clock_timestamp()
    WHERE id = v_alloc.id;

    INSERT INTO public.payg_credit_ledger (
      user_id, workspace_id, pack_id, pages_delta, reason, expires_at
    )
    VALUES (
      v_owner, v_alloc.workspace_id, v_pack, v_alloc.pages_allocated, 'processing_refund', v_expires
    );

    v_refunded := v_refunded + v_alloc.pages_allocated;
  END LOOP;

  IF v_refunded > 0 THEN
    UPDATE public.document_usage
    SET payg_pages = GREATEST(0, payg_pages - v_refunded)
    WHERE document_id = p_document_id;
  END IF;

  RETURN v_refunded;
END;
$function$;

REVOKE ALL ON FUNCTION public.refund_document_payg_pages(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_document_payg_pages(uuid) TO service_role;

-- ============================================================================
-- 8. Align get_ca_workspace_usage, get_statement_upload_allowance, and
--    rollback_partial_statement_finalization with remaining_pages FIFO lots
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_ca_workspace_usage(p_workspace_id uuid)
RETURNS TABLE(
  workspace_id uuid,
  plan_code text,
  plan_name text,
  page_limit integer,
  pages_used bigint,
  payg_balance bigint,
  seat_limit integer,
  seats_used bigint,
  client_limit integer,
  clients_used bigint,
  subscription_status text,
  current_period_start timestamp with time zone,
  current_period_end timestamp with time zone,
  cancel_at_period_end boolean
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
begin
 if not public.is_ca_workspace_manager(p_workspace_id) then raise exception 'workspace_manager_required'; end if;
 if not exists(select 1 from public.workspaces where id=p_workspace_id and workspace_type='ca') then raise exception 'ca_workspace_required'; end if;
 return query
 select p_workspace_id,p.code,p.name,p.page_limit,
  (select coalesce(sum(u.pages),0)::bigint from public.document_usage u where u.quota_reset_at is null and u.workspace_id=p_workspace_id and u.period_start=date_trunc('month',now() at time zone 'UTC')::date),
  (select coalesce(sum(coalesce(l.remaining_pages,0)),0)::bigint
   from public.payg_credit_ledger l
   where l.workspace_id=p_workspace_id
     and l.pages_delta>0
     and l.remaining_pages>0
     and l.expires_at>clock_timestamp()),
  p.seat_limit,(select count(*) from public.workspace_members m where m.workspace_id=p_workspace_id and m.client_id is null),
  p.client_limit,(select count(*) from public.ca_clients c where c.workspace_id=p_workspace_id and c.status<>'archived'),
  coalesce(s.status,'free'),s.current_period_start,s.current_period_end,coalesce(s.cancel_at_period_end,false)
 from public.billing_plans p
 left join lateral(
  select * from public.subscriptions s
  where s.workspace_id=p_workspace_id and s.plan_id=p.id and s.status='active' and s.current_period_end>now()
  order by s.created_at desc limit 1
 ) s on true
 where p.id=public.effective_workspace_plan(p_workspace_id);
end; $function$;

REVOKE ALL ON FUNCTION public.get_ca_workspace_usage(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_ca_workspace_usage(uuid) TO authenticated, service_role;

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

  IF p.code NOT IN ('personal_free', 'ca_free') THEN
    SELECT coalesce(sum(coalesce(l.remaining_pages, 0)), 0)::bigint INTO payg_bal
    FROM public.payg_credit_ledger l
    WHERE l.workspace_id = w.id
      AND l.pages_delta > 0
      AND l.remaining_pages > 0
      AND l.expires_at > clock_timestamp();
  END IF;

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
GRANT EXECUTE ON FUNCTION public.get_statement_upload_allowance(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.rollback_partial_statement_finalization(
  p_document_id uuid,
  p_workspace_id uuid,
  p_source_sha256 text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  doc public.documents%rowtype;
  u public.document_usage%rowtype;
BEGIN
  IF p_document_id IS NULL OR p_workspace_id IS NULL THEN
    RETURN false;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_document_id::text));

  SELECT * INTO doc
  FROM public.documents
  WHERE id = p_document_id AND workspace_id = p_workspace_id
  FOR UPDATE;

  IF doc.id IS NULL OR doc.source_sha256 IS DISTINCT FROM p_source_sha256 THEN
    RETURN false;
  END IF;

  DELETE FROM public.ca_reconciliation_items
  WHERE workspace_id = p_workspace_id
    AND transaction_id IN (
      SELECT id FROM public.transactions
      WHERE document_id = p_document_id AND workspace_id = p_workspace_id
    );

  DELETE FROM public.transactions
  WHERE document_id = p_document_id AND workspace_id = p_workspace_id;

  SELECT * INTO u
  FROM public.document_usage
  WHERE document_id = p_document_id
  FOR UPDATE;

  IF u.document_id IS NOT NULL THEN
    PERFORM public.refund_document_payg_pages(p_document_id);
    UPDATE public.document_usage
    SET pages = 0, payg_pages = 0
    WHERE document_id = p_document_id;
  END IF;

  UPDATE public.documents
  SET
    status = 'failed',
    error_code = 'partial_finalization_failed',
    error_message = 'Statement finalization failed partway through; no partial transactions were saved.',
    extracted_at = NULL,
    page_count = NULL
  WHERE id = p_document_id AND workspace_id = p_workspace_id;

  UPDATE public.processing_jobs
  SET
    status = 'failed',
    stage = 'failed',
    completed_at = NULL,
    lease_until = NULL,
    worker_id = NULL,
    error_code = 'partial_finalization_failed',
    error_message = 'Statement finalization failed partway through; no partial transactions were saved.'
  WHERE document_id = p_document_id AND workspace_id = p_workspace_id;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.rollback_partial_statement_finalization(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rollback_partial_statement_finalization(uuid, uuid, text) TO service_role;

COMMIT;
