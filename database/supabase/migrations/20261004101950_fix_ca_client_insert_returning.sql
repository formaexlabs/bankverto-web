alter policy ca_clients_select_scoped on public.ca_clients using ((select public.is_ca_workspace_manager(ca_clients.workspace_id)) or (select public.can_access_ca_client(ca_clients.id)));
