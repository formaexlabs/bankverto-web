-- Audit #3: Read-only cross-tenant isolation check for SECURITY DEFINER RPCs.
-- Intended to be run ONLY against a staging DB (or inside a rolled-back transaction)
-- with two synthetic test accounts (User A owns Workspace A; User B owns Workspace B).
-- Do NOT run writes against live production.

BEGIN;

-- 1. Inventory all SECURITY DEFINER functions in `public` callable by `authenticated`.
SELECT
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS args,
  (p.proconfig::text ILIKE '%search_path%') AS has_pinned_search_path
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.prosecdef = true
  AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
ORDER BY p.proname;

-- 2. Verify User B cannot read/authorize User A's workspace/client/document helpers.
-- Replace the synthetic UUID placeholders below with real staging fixture UUIDs.
DO $$
DECLARE
  v_user_b uuid := '00000000-0000-4000-8000-0000000000b2';
  v_ws_a   uuid := '00000000-0000-4000-8000-0000000000a1';
  v_doc_a  uuid := '00000000-0000-4000-8000-0000000000d1';
  v_cli_a  uuid := '00000000-0000-4000-8000-0000000000c1';
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_user_b::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  IF public.is_workspace_member(v_ws_a) THEN
    RAISE EXCEPTION 'ISOLATION FAIL: is_workspace_member leaked workspace A to user B';
  END IF;
  IF public.can_manage_financial_workspace(v_ws_a) THEN
    RAISE EXCEPTION 'ISOLATION FAIL: can_manage_financial_workspace leaked workspace A to user B';
  END IF;
  IF public.can_access_ca_document(v_doc_a) THEN
    RAISE EXCEPTION 'ISOLATION FAIL: can_access_ca_document leaked doc A to user B';
  END IF;
  IF public.can_access_ca_client(v_cli_a) THEN
    RAISE EXCEPTION 'ISOLATION FAIL: can_access_ca_client leaked client A to user B';
  END IF;
  IF public.is_ca_workspace_manager(v_ws_a) THEN
    RAISE EXCEPTION 'ISOLATION FAIL: is_ca_workspace_manager leaked workspace A to user B';
  END IF;
  IF public.ca_member_role(v_ws_a) IS NOT NULL THEN
    RAISE EXCEPTION 'ISOLATION FAIL: ca_member_role leaked workspace A role to user B';
  END IF;
END;
$$;

ROLLBACK;
