-- A STABLE helper looking up ca_clients cannot see a row being inserted in
-- INSERT ... RETURNING. Check existing workspace authority directly first.
alter policy ca_clients_select_scoped on public.ca_clients
using (
 (select public.is_ca_workspace_manager(ca_clients.workspace_id))
 or (select public.can_access_ca_client(ca_clients.id))
);
