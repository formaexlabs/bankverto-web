-- Deletion reservation changes are owned by the checked lifecycle RPCs.
revoke insert, update on table public.ca_clients from authenticated;
grant insert (id, workspace_id, name, email, status, created_at)
  on table public.ca_clients to authenticated;
grant update (id, workspace_id, name, email, status, created_at)
  on table public.ca_clients to authenticated;
