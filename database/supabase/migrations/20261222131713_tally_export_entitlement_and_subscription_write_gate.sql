-- 1. Tally export entitlement.
-- The export routes and prepare_tally_statement_export require tally_compatible_exports, which no plan carried.
-- ca_solo_annual, ca_practice and ca_firm inherit it through all_solo / all_practice. tally_exports is kept.
UPDATE public.billing_plans
SET features = coalesce(features, '[]'::jsonb) || '["tally_compatible_exports"]'::jsonb,
    updated_at = now()
WHERE code = 'ca_solo' AND NOT (coalesce(features, '[]'::jsonb) ? 'tally_compatible_exports');

-- 2. Personal subscription writes.
-- Users hold SELECT only on these tables, so writes go through SECURITY DEFINER functions that check
-- identity, ownership of the Personal workspace and the subscription_calendar entitlement.

-- Production already has these columns; the repository history does not create them.
ALTER TABLE public.user_subscription_suppressions
  ADD COLUMN IF NOT EXISTS display_name text,
  ADD COLUMN IF NOT EXISTS reason text,
  ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.stop_personal_subscription(
  p_workspace_id uuid,
  p_subscription_id uuid DEFAULT NULL,
  p_merchant_key text DEFAULT NULL,
  p_display_name text DEFAULT NULL,
  p_amount numeric DEFAULT 0,
  p_currency text DEFAULT 'INR',
  p_last_charged_at date DEFAULT NULL,
  p_payment_rail text DEFAULT NULL,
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
  -- Suppression keys are limited to 120 characters.
  v_key text := btrim(left(btrim(coalesce(p_merchant_key, '')), 120));
  v_name text := btrim(left(btrim(coalesce(p_display_name, '')), 200));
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
    UPDATE public.recurring_subscriptions
    SET status = 'revoked', revoked_at = now(), revoke_reason = v_reason, updated_at = now()
    WHERE id = p_subscription_id AND user_id = v_user AND workspace_id = p_workspace_id
    RETURNING * INTO v_sub;
  ELSE
    -- A detected subscription that has never been stored.
    IF v_key = '' OR v_name = '' OR p_last_charged_at IS NULL
      OR p_amount IS NULL OR NOT (p_amount >= 0 AND p_amount < 1000000000000)
      OR coalesce(p_currency, '') !~ '^[A-Z]{3}$' THEN
      RAISE EXCEPTION 'invalid_subscription' USING errcode = '22023';
    END IF;
    INSERT INTO public.recurring_subscriptions AS r (
      user_id, workspace_id, merchant_pattern_key, display_name, average_amount, currency,
      last_charged_at, payment_rail, status, revoked_at, revoke_reason
    ) VALUES (
      v_user, p_workspace_id, v_key, v_name, p_amount, p_currency,
      p_last_charged_at, left(nullif(btrim(coalesce(p_payment_rail, '')), ''), 60), 'revoked', now(), v_reason
    )
    ON CONFLICT (user_id, merchant_pattern_key) DO UPDATE
      SET status = 'revoked', revoked_at = now(), revoke_reason = excluded.revoke_reason, updated_at = now()
      WHERE r.workspace_id = excluded.workspace_id
    RETURNING * INTO v_sub;
  END IF;
  IF v_sub.id IS NULL THEN RAISE EXCEPTION 'subscription_not_found' USING errcode = 'P0002'; END IF;

  INSERT INTO public.user_subscription_suppressions AS s (user_id, merchant_pattern_key, display_name, reason, active)
  VALUES (v_user, left(v_sub.merchant_pattern_key, 120), left(v_sub.display_name, 120), v_reason, true)
  ON CONFLICT (user_id, merchant_pattern_key) DO UPDATE
    SET active = true, suppressed_at = now(), display_name = excluded.display_name, reason = excluded.reason;

  INSERT INTO public.audit_logs (workspace_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (p_workspace_id, v_user, 'personal_subscription_revoked', 'recurring_subscription', v_sub.id,
          jsonb_build_object('merchant_pattern_key', v_sub.merchant_pattern_key, 'reason', v_reason));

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
  SET status = 'active', revoked_at = NULL, revoke_reason = NULL, updated_at = now()
  WHERE id = p_subscription_id AND user_id = v_user AND workspace_id = p_workspace_id
  RETURNING merchant_pattern_key INTO v_key;
  IF v_key IS NULL THEN RAISE EXCEPTION 'subscription_not_found' USING errcode = 'P0002'; END IF;

  -- get_personal_recurring_insights hides any suppression row, so the row is removed.
  DELETE FROM public.user_subscription_suppressions
  WHERE user_id = v_user AND merchant_pattern_key = left(v_key, 120);

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.stop_personal_subscription(uuid, uuid, text, text, numeric, text, date, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stop_personal_subscription(uuid, uuid, text, text, numeric, text, date, text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.resume_personal_subscription(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resume_personal_subscription(uuid, uuid) TO authenticated;

-- 3. Close the ungated functions. The two text overloads exist only in production, hence the guard.
DO $block$
DECLARE
  v_signature text;
BEGIN
  FOREACH v_signature IN ARRAY ARRAY[
    'public.revoke_personal_subscription(uuid,text)',
    'public.restore_personal_subscription(uuid)',
    'public.revoke_personal_subscription(text,text)',
    'public.restore_personal_subscription(text)'
  ] LOOP
    IF to_regprocedure(v_signature) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_signature);
    END IF;
  END LOOP;
END;
$block$;
