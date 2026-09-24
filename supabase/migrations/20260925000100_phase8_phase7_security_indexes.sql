revoke execute on function public.enforce_monthly_upload_limit() from public, anon, authenticated;

create index if not exists ca_document_requests_client_id_idx on public.ca_document_requests(client_id);
create index if not exists ca_document_requests_requested_by_idx on public.ca_document_requests(requested_by);
create index if not exists ca_ledger_mappings_category_id_idx on public.ca_ledger_mappings(category_id);
create index if not exists ca_ledger_mappings_created_by_idx on public.ca_ledger_mappings(created_by);
create index if not exists ca_reconciliation_items_resolved_by_idx on public.ca_reconciliation_items(resolved_by);
create index if not exists ca_reconciliation_items_transaction_id_idx on public.ca_reconciliation_items(transaction_id);
create index if not exists ca_rules_category_id_idx on public.ca_rules(category_id);
create index if not exists ca_rules_created_by_idx on public.ca_rules(created_by);
