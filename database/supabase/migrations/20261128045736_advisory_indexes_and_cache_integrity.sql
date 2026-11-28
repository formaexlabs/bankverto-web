-- Add covering indexes for the six verified foreign-key advisor findings.
-- Bounded lock wait: a busy production table should fail, not block indefinitely.
set local lock_timeout = '5s';
create index if not exists bv_documents_owner_idx on public.bv_documents(owner_id);
create index if not exists ca_client_ledger_mappings_category_idx on public.ca_client_ledger_mappings(category_id);
create index if not exists ca_client_ledger_mappings_workspace_idx on public.ca_client_ledger_mappings(workspace_id);
create index if not exists ca_tally_profiles_workspace_idx on public.ca_tally_profiles(workspace_id);
create index if not exists ca_transaction_tally_overrides_transaction_idx on public.ca_transaction_tally_overrides(transaction_id);
create index if not exists ca_transaction_tally_overrides_workspace_idx on public.ca_transaction_tally_overrides(workspace_id);

-- Preserve the exact existing CA manager, entitlement, category, client and
-- ledger predicates; only evaluate the caller UUID once per statement.
alter policy ca_client_ledger_manager on public.ca_client_ledger_mappings
  using ((is_ca_workspace_manager(workspace_id) AND has_plan_feature((select auth.uid()), workspace_id, 'ledger_mapping'::text)))
  with check ((is_ca_workspace_manager(workspace_id) AND has_plan_feature((select auth.uid()), workspace_id, 'ledger_mapping'::text) AND (EXISTS ( SELECT 1
   FROM ca_clients c
  WHERE ((c.id = ca_client_ledger_mappings.client_id) AND (c.workspace_id = ca_client_ledger_mappings.workspace_id)))) AND (EXISTS ( SELECT 1
   FROM categories c
  WHERE ((c.id = ca_client_ledger_mappings.category_id) AND ((c.workspace_id IS NULL) OR (c.workspace_id = ca_client_ledger_mappings.workspace_id))))) AND (NOT (EXISTS ( SELECT 1
   FROM ca_tally_profiles p
  WHERE ((p.client_id = ca_client_ledger_mappings.client_id) AND (jsonb_array_length(p.ledgers) > 0) AND (NOT (EXISTS ( SELECT 1
           FROM jsonb_array_elements(p.ledgers) x(value)
          WHERE ((x.value ->> 'name'::text) = ca_client_ledger_mappings.ledger_account))))))))));

-- A cache entry needs a non-null primary key while preserving NULLS NOT
-- DISTINCT scope uniqueness (Personal entries have a nullable client_id).
alter table public.semantic_signature_cache add column id uuid not null default gen_random_uuid();
alter table public.semantic_signature_cache add constraint semantic_signature_cache_pkey primary key (id);
