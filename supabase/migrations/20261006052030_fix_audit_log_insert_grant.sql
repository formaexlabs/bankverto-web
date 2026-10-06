-- Audit writes already pass through audit_scoped_insert RLS, which validates
-- actor_id against auth.uid() and workspace access. Restore the table-level
-- privilege needed for authenticated requests to reach that policy.
revoke insert on table public.audit_logs from anon;
grant insert on table public.audit_logs to authenticated;
