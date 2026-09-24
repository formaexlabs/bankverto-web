create table if not exists public.ca_document_requests (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 client_id uuid not null references public.ca_clients(id) on delete cascade, requested_by uuid not null references auth.users(id) on delete restrict,
 title text not null check (length(title) between 1 and 200), description text, status text not null default 'open' check (status in ('open','submitted','completed','cancelled')),
 due_at timestamptz, created_at timestamptz not null default now(), completed_at timestamptz);
create index if not exists ca_document_requests_workspace_idx on public.ca_document_requests(workspace_id,created_at desc);

create table if not exists public.ca_rules (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 name text not null check (length(name) between 1 and 200), pattern text not null check (length(pattern) between 1 and 500),
 merchant_name text, category_id uuid references public.categories(id) on delete set null, enabled boolean not null default true,
 created_by uuid not null references auth.users(id) on delete restrict, created_at timestamptz not null default now());
create index if not exists ca_rules_workspace_idx on public.ca_rules(workspace_id,enabled);

create table if not exists public.ca_reconciliation_items (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 transaction_id uuid not null references public.transactions(id) on delete cascade,
 status text not null default 'open' check (status in ('open','matched','ignored')), note text,
 resolved_by uuid references auth.users(id) on delete set null, resolved_at timestamptz, created_at timestamptz not null default now(),
 unique(workspace_id,transaction_id));
create index if not exists ca_reconciliation_workspace_idx on public.ca_reconciliation_items(workspace_id,status);

create table if not exists public.ca_ledger_mappings (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 category_id uuid not null references public.categories(id) on delete cascade, ledger_account text not null check (length(ledger_account) between 1 and 200),
 tax_code text, created_by uuid not null references auth.users(id) on delete restrict, updated_at timestamptz not null default now(),
 unique(workspace_id,category_id));

alter table public.ca_document_requests enable row level security;
alter table public.ca_rules enable row level security;
alter table public.ca_reconciliation_items enable row level security;
alter table public.ca_ledger_mappings enable row level security;

drop policy if exists ca_document_requests_member on public.ca_document_requests;
create policy ca_document_requests_member on public.ca_document_requests for all to authenticated
 using (public.is_workspace_member(workspace_id) or public.is_admin())
 with check (public.is_workspace_member(workspace_id) or public.is_admin());

drop policy if exists ca_rules_member on public.ca_rules;
create policy ca_rules_member on public.ca_rules for all to authenticated
 using (public.is_workspace_member(workspace_id) or public.is_admin())
 with check (public.is_workspace_member(workspace_id) or public.is_admin());

drop policy if exists ca_reconciliation_member on public.ca_reconciliation_items;
create policy ca_reconciliation_member on public.ca_reconciliation_items for all to authenticated
 using (public.is_workspace_member(workspace_id) or public.is_admin())
 with check (public.is_workspace_member(workspace_id) or public.is_admin());

drop policy if exists ca_ledger_mappings_member on public.ca_ledger_mappings;
create policy ca_ledger_mappings_member on public.ca_ledger_mappings for all to authenticated
 using (public.is_workspace_member(workspace_id) or public.is_admin())
 with check (public.is_workspace_member(workspace_id) or public.is_admin());
