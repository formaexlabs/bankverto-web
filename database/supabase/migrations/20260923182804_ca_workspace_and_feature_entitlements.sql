alter table public.workspaces add column if not exists workspace_type text not null default 'personal' check (workspace_type in ('personal','ca'));
alter table public.workspace_members add column if not exists client_id uuid;
create table if not exists public.ca_clients (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 name text not null,
 email text,
 status text not null default 'active',
 created_at timestamptz not null default now()
);
create index if not exists ca_clients_workspace_idx on public.ca_clients(workspace_id);
alter table public.ca_clients enable row level security;
create policy ca_clients_member_all on public.ca_clients for all using (public.is_workspace_member(workspace_id) or public.is_admin()) with check (public.is_workspace_member(workspace_id) or public.is_admin());

create table if not exists public.workspace_invites (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 email text not null,
 role text not null default 'member',
 token_hash text not null unique,
 expires_at timestamptz not null,
 accepted_at timestamptz,
 created_at timestamptz not null default now()
);
create index if not exists workspace_invites_workspace_idx on public.workspace_invites(workspace_id);
alter table public.workspace_invites enable row level security;
create policy workspace_invites_member_select on public.workspace_invites for select using (public.is_workspace_member(workspace_id) or public.is_admin());

create table if not exists public.client_documents (
 document_id uuid not null references public.documents(id) on delete cascade,
 client_id uuid not null references public.ca_clients(id) on delete cascade,
 primary key(document_id,client_id)
);
alter table public.client_documents enable row level security;
create policy client_documents_member_all on public.client_documents for all using (exists(select 1 from public.ca_clients c where c.id=client_id and (public.is_workspace_member(c.workspace_id) or public.is_admin()))) with check (exists(select 1 from public.ca_clients c where c.id=client_id and (public.is_workspace_member(c.workspace_id) or public.is_admin())));

create table if not exists public.plan_feature_entitlements (
 plan_id uuid not null references public.billing_plans(id) on delete cascade,
 feature_key text not null,
 enabled boolean not null default true,
 primary key(plan_id,feature_key)
);
alter table public.plan_feature_entitlements enable row level security;
create policy plan_feature_entitlements_select on public.plan_feature_entitlements for select using (true);

insert into public.plan_feature_entitlements(plan_id,feature_key)
select p.id,f.feature_key
from public.billing_plans p
cross join lateral (values
 ('statement_uploads'),('ocr'),('transaction_extraction'),('merchant_naming'),('categorization'),('dashboard'),('csv_export'),('xlsx_export')
) f(feature_key)
where p.family in ('personal','ca')
on conflict do nothing;
