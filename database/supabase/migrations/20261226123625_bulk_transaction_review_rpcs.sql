-- DRAFT MIGRATION (DO NOT APPLY AUTOMATICALLY WITHOUT REVIEW)
-- Purpose:
--   1. `authenticated` intentionally has SELECT-only privileges on `public.transactions`.
--   2. Existing `public.update_transaction_review(uuid, jsonb)` only accepts `review_required`
--      and does NOT allow clearing `category_review_required` or `merchant_name_incomplete`.
--   3. Trigger `zz_require_category_before_review` (`keep_uncategorized_transactions_under_review`)
--      forces `review_required := non_category_review_required OR category_review_required`.
--      So calling `update_transaction_review({ review_required: false })` leaves
--      `review_required = true` on every row where `category_review_required = true`.
--   4. Calling a single-row RPC 819 times sequentially from a Server Action also risks timeouts.
--
-- These SECURITY DEFINER RPCs provide a safe, workspace-scoped, set-based bulk write path
-- without granting direct UPDATE on `public.transactions` to `authenticated`.
-- They NEVER modify financial amounts, bank narration, descriptions, or existing categories.

CREATE OR REPLACE FUNCTION public.bulk_mark_transactions_reviewed(
  p_workspace_id uuid,
  p_transaction_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_workspace_type text;
  v_owner uuid;
  v_ids uuid[];
  v_updated_ids uuid[] := '{}'::uuid[];
  v_updated_count integer := 0;
  v_failed_count integer := 0;
  v_locked_count integer := 0;
  v_tx_id uuid;
  v_row_count integer;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING errcode = '42501';
  END IF;

  IF p_workspace_id IS NULL THEN
    RAISE EXCEPTION 'invalid_workspace';
  END IF;

  SELECT workspace_type, owner_id
    INTO v_workspace_type, v_owner
  FROM public.workspaces
  WHERE id = p_workspace_id;

  IF v_workspace_type = 'personal' THEN
    IF v_owner IS DISTINCT FROM v_user AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'transaction_access_denied' USING errcode = '42501';
    END IF;
  ELSIF v_workspace_type = 'ca' THEN
    IF NOT public.is_ca_workspace_manager(p_workspace_id) AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'transaction_access_denied' USING errcode = '42501';
    END IF;
  ELSE
    RAISE EXCEPTION 'transaction_access_denied' USING errcode = '42501';
  END IF;

  SELECT coalesce(array_agg(DISTINCT id), '{}'::uuid[])
    INTO v_ids
  FROM unnest(coalesce(p_transaction_ids, '{}'::uuid[])) AS id
  WHERE id IS NOT NULL;

  IF cardinality(v_ids) = 0 THEN
    RETURN jsonb_build_object(
      'updated_count', 0,
      'failed_count', 0,
      'locked_count', 0,
      'updated_ids', '[]'::jsonb
    );
  END IF;

  IF cardinality(v_ids) > 5000 THEN
    RAISE EXCEPTION 'bulk_limit_exceeded';
  END IF;

  -- Fast path: single set-based update clears all three review flags together so
  -- trigger `zz_require_category_before_review` evaluates false OR false = false.
  BEGIN
    WITH updated AS (
      UPDATE public.transactions t
      SET
        category_review_required = false,
        merchant_name_incomplete = false,
        non_category_review_required = false,
        review_required = false,
        reviewed_at = coalesce(t.reviewed_at, now()),
        reviewed_by = coalesce(t.reviewed_by, v_user)
      WHERE t.workspace_id = p_workspace_id
        AND t.id = ANY(v_ids)
      RETURNING t.id
    )
    SELECT coalesce(array_agg(id), '{}'::uuid[]), count(*)::integer
      INTO v_updated_ids, v_updated_count
    FROM updated;

    v_failed_count := greatest(cardinality(v_ids) - v_updated_count, 0);
  EXCEPTION WHEN OTHERS THEN
    -- Slow path: if any single row belongs to a locked review period, update row by row
    -- so unlocked rows still succeed and locked rows are accurately counted.
    v_updated_ids := '{}'::uuid[];
    v_updated_count := 0;
    v_failed_count := 0;
    v_locked_count := 0;

    FOREACH v_tx_id IN ARRAY v_ids LOOP
      BEGIN
        UPDATE public.transactions t
        SET
          category_review_required = false,
          merchant_name_incomplete = false,
          non_category_review_required = false,
          review_required = false,
          reviewed_at = coalesce(t.reviewed_at, now()),
          reviewed_by = coalesce(t.reviewed_by, v_user)
        WHERE t.workspace_id = p_workspace_id
          AND t.id = v_tx_id;

        GET DIAGNOSTICS v_row_count = ROW_COUNT;
        IF v_row_count > 0 THEN
          v_updated_ids := array_append(v_updated_ids, v_tx_id);
          v_updated_count := v_updated_count + 1;
        ELSE
          v_failed_count := v_failed_count + 1;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        v_failed_count := v_failed_count + 1;
        IF SQLERRM LIKE '%review_period_locked%' OR SQLERRM LIKE '%document_locked%' THEN
          v_locked_count := v_locked_count + 1;
        END IF;
      END;
    END LOOP;
  END;

  RETURN jsonb_build_object(
    'updated_count', v_updated_count,
    'failed_count', v_failed_count,
    'locked_count', v_locked_count,
    'updated_ids', to_jsonb(v_updated_ids)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.bulk_mark_transactions_reviewed(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_mark_transactions_reviewed(uuid, uuid[]) TO authenticated;


CREATE OR REPLACE FUNCTION public.bulk_apply_transaction_category(
  p_workspace_id uuid,
  p_transaction_ids uuid[],
  p_category_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_workspace_type text;
  v_owner uuid;
  v_ids uuid[];
  v_updated_ids uuid[] := '{}'::uuid[];
  v_updated_count integer := 0;
  v_failed_count integer := 0;
  v_locked_count integer := 0;
  v_tx_id uuid;
  v_row_count integer;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING errcode = '42501';
  END IF;

  IF p_workspace_id IS NULL OR p_category_id IS NULL THEN
    RAISE EXCEPTION 'invalid_bulk_category_request';
  END IF;

  SELECT workspace_type, owner_id
    INTO v_workspace_type, v_owner
  FROM public.workspaces
  WHERE id = p_workspace_id;

  IF v_workspace_type = 'personal' THEN
    IF v_owner IS DISTINCT FROM v_user AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'transaction_access_denied' USING errcode = '42501';
    END IF;
  ELSIF v_workspace_type = 'ca' THEN
    IF NOT public.is_ca_workspace_manager(p_workspace_id) AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'transaction_access_denied' USING errcode = '42501';
    END IF;
  ELSE
    RAISE EXCEPTION 'transaction_access_denied' USING errcode = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.categories c
    WHERE c.id = p_category_id
      AND (c.workspace_id IS NULL OR c.workspace_id = p_workspace_id)
  ) THEN
    RAISE EXCEPTION 'category_not_available';
  END IF;

  SELECT coalesce(array_agg(DISTINCT id), '{}'::uuid[])
    INTO v_ids
  FROM unnest(coalesce(p_transaction_ids, '{}'::uuid[])) AS id
  WHERE id IS NOT NULL;

  IF cardinality(v_ids) = 0 THEN
    RETURN jsonb_build_object(
      'updated_count', 0,
      'failed_count', 0,
      'locked_count', 0,
      'updated_ids', '[]'::jsonb
    );
  END IF;

  IF cardinality(v_ids) > 5000 THEN
    RAISE EXCEPTION 'bulk_limit_exceeded';
  END IF;

  BEGIN
    WITH updated AS (
      UPDATE public.transactions t
      SET
        category_id = p_category_id,
        category_source = 'manual',
        category_confidence = 1,
        category_review_required = false,
        category_rationale = 'Confirmed manually in bulk from the transaction ledger'
      WHERE t.workspace_id = p_workspace_id
        AND t.id = ANY(v_ids)
      RETURNING t.id
    )
    SELECT coalesce(array_agg(id), '{}'::uuid[]), count(*)::integer
      INTO v_updated_ids, v_updated_count
    FROM updated;

    v_failed_count := greatest(cardinality(v_ids) - v_updated_count, 0);
  EXCEPTION WHEN OTHERS THEN
    v_updated_ids := '{}'::uuid[];
    v_updated_count := 0;
    v_failed_count := 0;
    v_locked_count := 0;

    FOREACH v_tx_id IN ARRAY v_ids LOOP
      BEGIN
        UPDATE public.transactions t
        SET
          category_id = p_category_id,
          category_source = 'manual',
          category_confidence = 1,
          category_review_required = false,
          category_rationale = 'Confirmed manually in bulk from the transaction ledger'
        WHERE t.workspace_id = p_workspace_id
          AND t.id = v_tx_id;

        GET DIAGNOSTICS v_row_count = ROW_COUNT;
        IF v_row_count > 0 THEN
          v_updated_ids := array_append(v_updated_ids, v_tx_id);
          v_updated_count := v_updated_count + 1;
        ELSE
          v_failed_count := v_failed_count + 1;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        v_failed_count := v_failed_count + 1;
        IF SQLERRM LIKE '%review_period_locked%' OR SQLERRM LIKE '%document_locked%' THEN
          v_locked_count := v_locked_count + 1;
        END IF;
      END;
    END LOOP;
  END;

  RETURN jsonb_build_object(
    'updated_count', v_updated_count,
    'failed_count', v_failed_count,
    'locked_count', v_locked_count,
    'updated_ids', to_jsonb(v_updated_ids)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.bulk_apply_transaction_category(uuid, uuid[], uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_apply_transaction_category(uuid, uuid[], uuid) TO authenticated;
