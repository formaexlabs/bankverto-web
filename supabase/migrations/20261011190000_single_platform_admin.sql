-- Fail-closed single platform administrator.
-- No owner is assigned by this migration: the account holder must explicitly
-- identify their registered Bankverto login before a privileged DBA provisions it.
CREATE SCHEMA IF NOT EXISTS bankverto_internal;
REVOKE ALL ON SCHEMA bankverto_internal FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE bankverto_internal.platform_admin_owner (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton=true),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  designated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON bankverto_internal.platform_admin_owner FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE bankverto_internal.platform_admin_owner ENABLE ROW LEVEL SECURITY;

-- Even a direct privileged SQL update cannot assign two administrator roles.
CREATE UNIQUE INDEX one_platform_admin_role ON public.profiles ((true)) WHERE role='admin';

CREATE OR REPLACE FUNCTION bankverto_internal.enforce_platform_admin_identity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
  IF NEW.role='admin' AND NOT EXISTS(
    SELECT 1 FROM bankverto_internal.platform_admin_owner o WHERE o.user_id=NEW.id
  ) THEN
    RAISE EXCEPTION 'platform_admin_owner_not_designated';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION bankverto_internal.enforce_platform_admin_identity() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER enforce_platform_admin_identity
BEFORE INSERT OR UPDATE OF role ON public.profiles
FOR EACH ROW EXECUTE FUNCTION bankverto_internal.enforce_platform_admin_identity();

-- Existing RLS, policies, support RPCs and operation APIs depend on this
-- function. Admin requires BOTH the one approved auth UUID and the admin role.
-- A forged or mistakenly assigned role alone cannot grant platform access.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT EXISTS(
  SELECT 1 FROM bankverto_internal.platform_admin_owner o
  JOIN public.profiles p ON p.id=o.user_id
  WHERE o.user_id=(SELECT auth.uid()) AND p.role='admin'
 );
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated,service_role;

COMMENT ON TABLE bankverto_internal.platform_admin_owner IS
 'Internal singleton, provisioned only after verified owner authorization. No public/API management, no auto promotion.';
