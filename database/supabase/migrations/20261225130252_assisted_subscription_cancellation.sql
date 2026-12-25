-- Assisted cancellation workflow for Personal recurring subscriptions.
-- Pending review: DO NOT apply to live Supabase until explicitly approved.
-- Preserves all existing SECURITY DEFINER paywall checks (empty search_path, auth.uid(),
-- Personal workspace ownership, workspace membership, has_plan_feature('subscription_calendar')).

ALTER TABLE public.recurring_subscriptions
  ADD COLUMN IF NOT EXISTS cancel_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS expected_end_date date,
  ADD COLUMN IF NOT EXISTS verified_stopped_at timestamptz,
  ADD COLUMN IF NOT EXISTS charged_again_at date,
  ADD COLUMN IF NOT EXISTS classification text;

DO $block$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.recurring_subscriptions'::regclass
      AND conname = 'recurring_subscriptions_status_check'
  ) THEN
    ALTER TABLE public.recurring_subscriptions
      DROP CONSTRAINT recurring_subscriptions_status_check;
  END IF;

  ALTER TABLE public.recurring_subscriptions
    ADD CONSTRAINT recurring_subscriptions_status_check
    CHECK (status IN (
      'active',
      'cancel_requested',
      'verified_stopped',
      'charged_again',
      'stopped_tracking',
      'revoked',
      'cancelled'
    ));

  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.recurring_subscriptions'::regclass
      AND conname = 'recurring_subscriptions_classification_check'
  ) THEN
    ALTER TABLE public.recurring_subscriptions
      DROP CONSTRAINT recurring_subscriptions_classification_check;
  END IF;

  ALTER TABLE public.recurring_subscriptions
    ADD CONSTRAINT recurring_subscriptions_classification_check
    CHECK (
      classification IS NULL
      OR classification IN ('subscription', 'loan_emi', 'brokerage_transfer', 'unknown_recurring')
    );
END;
$block$;

CREATE OR REPLACE FUNCTION public.mark_personal_subscription_cancel_started(
  p_workspace_id uuid,
  p_subscription_id uuid DEFAULT NULL,
  p_merchant_key text DEFAULT NULL,
  p_display_name text DEFAULT NULL,
  p_billing_cycle text DEFAULT 'monthly',
  p_amount numeric DEFAULT 0,
  p_currency text DEFAULT 'INR',
  p_last_charged_at date DEFAULT NULL,
  p_payment_rail text DEFAULT NULL,
  p_expected_end_date date DEFAULT NULL,
  p_classification text DEFAULT 'subscription',
  p_reason text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_reason text := left(nullif(btrim(coalesce(p_reason, '')), ''), 500);
  v_key text := btrim(left(btrim(coalesce(p_merchant_key, '')), 120));
  v_name text := btrim(left(btrim(coalesce(p_display_name, '')), 200));
  v_cycle text := CASE
    WHEN lower(coalesce(p_billing_cycle, 'monthly')) IN ('quarterly', 'yearly', 'custom') THEN lower(p_billing_cycle)
    ELSE 'monthly'
  END;
  v_class text := CASE
    WHEN p_classification IN ('subscription', 'loan_emi', 'brokerage_transfer', 'unknown_recurring') THEN p_classification
    ELSE NULL
  END;
  v_cycle_days integer := CASE
    WHEN v_cycle = 'yearly' THEN 365
    WHEN v_cycle = 'quarterly' THEN 90
    ELSE 30
  END;
  v_expected date;
  v_sub public.recurring_subscriptions%rowtype;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'authentication_required' USING errcode = '42501'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.workspaces w
    WHERE w.id = p_workspace_id AND w.owner_id = v_user AND w.workspace_type = 'personal'
  ) OR public.is_workspace_member(p_workspace_id) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'workspace_access_denied' USING errcode = '42501';
  END IF;
  IF public.has_plan_feature(v_user, p_workspace_id, 'subscription_calendar') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'plan_required' USING errcode = '42501';
  END IF;

  IF p_subscription_id IS NOT NULL THEN
    SELECT * INTO v_sub
    FROM public.recurring_subscriptions
    WHERE id = p_subscription_id AND user_id = v_user AND workspace_id = p_workspace_id
    FOR UPDATE;
    IF v_sub.id IS NULL THEN RAISE EXCEPTION 'subscription_not_found' USING errcode = 'P0002'; END IF;

    v_expected := coalesce(
      p_expected_end_date,
      v_sub.expected_end_date,
      v_sub.last_charged_at + CASE
        WHEN v_sub.billing_cycle = 'yearly' THEN 365
        WHEN v_sub.billing_cycle = 'quarterly' THEN 90
        ELSE 30
      END
    );

    UPDATE public.recurring_subscriptions
    SET status = 'cancel_requested',
        revoked_at = NULL,
        cancel_requested_at = now(),
        expected_end_date = v_expected,
        verified_stopped_at = NULL,
        charged_again_at = NULL,
        classification = coalesce(v_class, classification, 'subscription'),
        revoke_reason = coalesce(v_reason, revoke_reason),
        updated_at = now()
    WHERE id = v_sub.id
    RETURNING * INTO v_sub;
  ELSE
    IF v_key = '' OR v_name = '' OR p_last_charged_at IS NULL
      OR p_amount IS NULL OR NOT (p_amount >= 0 AND p_amount < 1000000000000)
      OR coalesce(p_currency, '') !~ '^[A-Z]{3}$' THEN
      RAISE EXCEPTION 'invalid_subscription' USING errcode = '22023';
    END IF;
    v_expected := coalesce(p_expected_end_date, p_last_charged_at + v_cycle_days);

    INSERT INTO public.recurring_subscriptions AS r (
      user_id, workspace_id, merchant_pattern_key, display_name, billing_cycle, average_amount,
      currency, last_charged_at, payment_rail, status, cancel_requested_at, expected_end_date,
      verified_stopped_at, charged_again_at, classification, revoke_reason
    ) VALUES (
      v_user, p_workspace_id, v_key, v_name, v_cycle, p_amount,
      p_currency, p_last_charged_at, left(nullif(btrim(coalesce(p_payment_rail, '')), ''), 60),
      'cancel_requested', now(), v_expected, NULL, NULL, coalesce(v_class, 'subscription'), v_reason
    )
    ON CONFLICT (user_id, merchant_pattern_key) DO UPDATE
      SET status = 'cancel_requested',
          revoked_at = NULL,
          cancel_requested_at = now(),
          expected_end_date = excluded.expected_end_date,
          verified_stopped_at = NULL,
          charged_again_at = NULL,
          classification = coalesce(v_class, r.classification, 'subscription'),
          revoke_reason = coalesce(excluded.revoke_reason, r.revoke_reason),
          updated_at = now()
      WHERE r.workspace_id = excluded.workspace_id
    RETURNING * INTO v_sub;
    IF v_sub.id IS NULL THEN RAISE EXCEPTION 'subscription_not_found' USING errcode = 'P0002'; END IF;
  END IF;

  -- Keep cancel_requested rows visible (do not suppress them).
  DELETE FROM public.user_subscription_suppressions
  WHERE user_id = v_user AND merchant_pattern_key = left(v_sub.merchant_pattern_key, 120);

  INSERT INTO public.audit_logs (workspace_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_workspace_id,
    v_user,
    'personal_subscription_cancel_requested',
    'recurring_subscription',
    v_sub.id,
    jsonb_build_object(
      'merchant_pattern_key', v_sub.merchant_pattern_key,
      'expected_end_date', v_sub.expected_end_date,
      'classification', v_sub.classification
    )
  );

  RETURN v_sub.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.resume_personal_subscription(p_workspace_id uuid, p_subscription_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_key text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'authentication_required' USING errcode = '42501'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.workspaces w
    WHERE w.id = p_workspace_id AND w.owner_id = v_user AND w.workspace_type = 'personal'
  ) OR public.is_workspace_member(p_workspace_id) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'workspace_access_denied' USING errcode = '42501';
  END IF;
  IF public.has_plan_feature(v_user, p_workspace_id, 'subscription_calendar') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'plan_required' USING errcode = '42501';
  END IF;

  UPDATE public.recurring_subscriptions
  SET status = 'active',
      revoked_at = NULL,
      revoke_reason = NULL,
      cancel_requested_at = NULL,
      expected_end_date = NULL,
      verified_stopped_at = NULL,
      charged_again_at = NULL,
      updated_at = now()
  WHERE id = p_subscription_id AND user_id = v_user AND workspace_id = p_workspace_id
  RETURNING merchant_pattern_key INTO v_key;
  IF v_key IS NULL THEN RAISE EXCEPTION 'subscription_not_found' USING errcode = 'P0002'; END IF;

  DELETE FROM public.user_subscription_suppressions
  WHERE user_id = v_user AND merchant_pattern_key = left(v_key, 120);

  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.reconcile_personal_subscription_statuses(p_workspace_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_latest_period_end date;
  v_active_accounts integer := 0;
  v_sub public.recurring_subscriptions%rowtype;
  v_norm_key text;
  v_latest_debit date;
  v_cycle_days integer;
  v_updated integer := 0;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'authentication_required' USING errcode = '42501'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.workspaces w
    WHERE w.id = p_workspace_id AND w.owner_id = v_user AND w.workspace_type = 'personal'
  ) OR public.is_workspace_member(p_workspace_id) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'workspace_access_denied' USING errcode = '42501';
  END IF;

  SELECT count(*)::integer
  INTO v_active_accounts
  FROM public.financial_accounts fa
  WHERE fa.workspace_id = p_workspace_id
    AND coalesce(fa.active, true) = true;

  FOR v_sub IN
    SELECT *
    FROM public.recurring_subscriptions r
    WHERE r.user_id = v_user
      AND r.workspace_id = p_workspace_id
      AND r.status = 'cancel_requested'
      AND r.cancel_requested_at IS NOT NULL
    FOR UPDATE
  LOOP
    v_norm_key := btrim(regexp_replace(upper(btrim(coalesce(v_sub.merchant_pattern_key, ''))), '[^A-Z0-9]+', '_', 'g'), '_');
    v_latest_debit := NULL;

    -- Require at least 3 normalized characters so empty/short keys cannot trigger false positives.
    IF length(v_norm_key) >= 3 THEN
      SELECT max(t.transaction_date)
      INTO v_latest_debit
      FROM public.transactions t
      WHERE t.workspace_id = p_workspace_id
        AND t.direction = 'debit'
        AND t.amount > 0
        AND t.currency::text = v_sub.currency
        AND t.transaction_date > (v_sub.cancel_requested_at AT TIME ZONE 'Asia/Kolkata')::date
        AND (
          position(
            '_' || v_norm_key || '_' IN '_' || btrim(
              regexp_replace(
                upper(concat_ws(' ', t.counterparty_name, t.merchant_name, t.description, t.merchant_raw)),
                '[^A-Z0-9]+',
                '_',
                'g'
              ),
              '_'
            ) || '_'
          ) > 0
          OR (
            length(btrim(coalesce(v_sub.display_name, ''))) >= 3
            AND upper(btrim(coalesce(t.counterparty_name, ''))) = upper(btrim(v_sub.display_name))
          )
        );
    END IF;

    IF v_latest_debit IS NOT NULL THEN
      UPDATE public.recurring_subscriptions
      SET status = 'charged_again',
          charged_again_at = v_latest_debit,
          last_charged_at = greatest(last_charged_at, v_latest_debit),
          updated_at = now()
      WHERE id = v_sub.id;
      v_updated := v_updated + 1;
      CONTINUE;
    END IF;

    v_cycle_days := CASE
      WHEN v_sub.billing_cycle = 'yearly' THEN 365
      WHEN v_sub.billing_cycle = 'quarterly' THEN 90
      ELSE 30
    END;

    -- Scope verified_stopped statement coverage to the subscription's linked account when present.
    -- If unlinked and the workspace has multiple active accounts, skip auto-promotion to avoid false stops.
    v_latest_period_end := NULL;
    IF v_sub.account_id IS NOT NULL THEN
      SELECT max(d.review_period_end)
      INTO v_latest_period_end
      FROM public.documents d
      WHERE d.workspace_id = p_workspace_id
        AND d.status::text = 'completed'
        AND d.financial_account_id = v_sub.account_id
        AND d.review_period_end IS NOT NULL;
    ELSIF v_active_accounts <= 1 THEN
      SELECT max(d.review_period_end)
      INTO v_latest_period_end
      FROM public.documents d
      WHERE d.workspace_id = p_workspace_id
        AND d.status::text = 'completed'
        AND d.review_period_end IS NOT NULL;
    END IF;

    IF v_latest_period_end IS NOT NULL
      AND v_sub.expected_end_date IS NOT NULL
      AND v_latest_period_end >= (v_sub.expected_end_date + v_cycle_days) THEN
      UPDATE public.recurring_subscriptions
      SET status = 'verified_stopped',
          verified_stopped_at = now(),
          updated_at = now()
      WHERE id = v_sub.id;
      v_updated := v_updated + 1;
    END IF;
  END LOOP;

  RETURN v_updated;
END;
$function$;

REVOKE ALL ON FUNCTION public.mark_personal_subscription_cancel_started(uuid, uuid, text, text, text, numeric, text, date, text, date, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_personal_subscription_cancel_started(uuid, uuid, text, text, text, numeric, text, date, text, date, text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.resume_personal_subscription(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resume_personal_subscription(uuid, uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.reconcile_personal_subscription_statuses(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_personal_subscription_statuses(uuid) TO authenticated;
