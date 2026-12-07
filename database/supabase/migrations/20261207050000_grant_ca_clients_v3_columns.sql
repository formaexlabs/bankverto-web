-- Restore authenticated column-level insert/update privileges for v3 ca_clients columns
-- while keeping deletion_started_at owned by deletion lifecycle RPCs.
grant insert (pan_gstin, default_fy_start)
  on table public.ca_clients to authenticated;
grant update (pan_gstin, default_fy_start)
  on table public.ca_clients to authenticated;
