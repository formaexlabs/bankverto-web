create extension if not exists pgcrypto;

create type public.app_role as enum ('user','admin');
create type public.document_status as enum ('uploaded','queued','processing','awaiting_input','completed','partial','failed');
create type public.transaction_direction as enum ('credit','debit');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role public.app_role not null default 'user',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null default 'user',
  created_at timestamptz not null default now(),
  primary key (workspace_id,user_id)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  storage_path text not null unique,
  original_filename text not null,
  mime_type text not null,
  byte_size bigint not null check (byte_size > 0),
  status public.document_status not null default 'uploaded',
  password_required boolean not null default false,
  password_supplied_at timestamptz,
  error_code text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.processing_jobs (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null unique references public.documents(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  status public.document_status not null default 'queued',
  attempts int not null default 0 check (attempts >= 0),
  progress int not null default 0 check (progress between 0 and 100),
  stage text,
  idempotency_key text not null unique,
  error_code text,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  name text not null,
  kind text not null default 'expense',
  created_at timestamptz not null default now(),
  unique(workspace_id,name)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  transaction_date date not null,
  merchant_raw text,
  merchant_name text,
  description text,
  amount numeric(20,4) not null,
  currency char(3) not null default 'INR',
  direction public.transaction_direction not null,
  category_id uuid references public.categories(id) on delete set null,
  confidence numeric(5,4) check (confidence is null or (confidence between 0 and 1)),
  source_page int,
  source_row int,
  review_required boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.merchant_memory (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  merchant_key text not null,
  canonical_name text not null,
  category_id uuid references public.categories(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(workspace_id,merchant_key)
);

create table public.exports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete restrict,
  format text not null,
  status text not null default 'queued',
  storage_path text,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  workspace_id uuid references public.workspaces(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index documents_workspace_created_idx on public.documents(workspace_id,created_at desc);
create index jobs_workspace_status_idx on public.processing_jobs(workspace_id,status);
create index transactions_workspace_date_idx on public.transactions(workspace_id,transaction_date desc);
create index transactions_document_idx on public.transactions(document_id);
create index audit_workspace_created_idx on public.audit_logs(workspace_id,created_at desc);

create or replace function public.is_workspace_member(wid uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.workspace_members wm where wm.workspace_id=wid and wm.user_id=auth.uid());
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin');
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  wid uuid;
begin
  insert into public.profiles(id,full_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''));
  insert into public.workspaces(name,owner_id) values('Personal',new.id) returning id into wid;
  insert into public.workspace_members(workspace_id,user_id,role) values(wid,new.id,'user');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.documents enable row level security;
alter table public.processing_jobs enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.merchant_memory enable row level security;
alter table public.exports enable row level security;
alter table public.audit_logs enable row level security;

create policy profiles_self on public.profiles for select using (id=auth.uid() or public.is_admin());
create policy workspaces_member_select on public.workspaces for select using (owner_id=auth.uid() or public.is_workspace_member(id) or public.is_admin());
create policy workspace_members_select on public.workspace_members for select using (user_id=auth.uid() or public.is_workspace_member(workspace_id) or public.is_admin());

create policy documents_member_all on public.documents for all using (public.is_workspace_member(workspace_id) or public.is_admin()) with check (public.is_workspace_member(workspace_id) or public.is_admin());
create policy jobs_member_all on public.processing_jobs for all using (public.is_workspace_member(workspace_id) or public.is_admin()) with check (public.is_workspace_member(workspace_id) or public.is_admin());
create policy categories_member_all on public.categories for all using (public.is_workspace_member(workspace_id) or public.is_admin()) with check (public.is_workspace_member(workspace_id) or public.is_admin());
create policy transactions_member_all on public.transactions for all using (public.is_workspace_member(workspace_id) or public.is_admin()) with check (public.is_workspace_member(workspace_id) or public.is_admin());
create policy merchant_memory_member_all on public.merchant_memory for all using (public.is_workspace_member(workspace_id) or public.is_admin()) with check (public.is_workspace_member(workspace_id) or public.is_admin());
create policy exports_member_all on public.exports for all using (public.is_workspace_member(workspace_id) or public.is_admin()) with check (public.is_workspace_member(workspace_id) or public.is_admin());
create policy audit_member_select on public.audit_logs for select using (public.is_workspace_member(workspace_id) or public.is_admin());

insert into storage.buckets(id,name,public) values ('bank-statements','bank-statements',false)
on conflict (id) do update set public=false;

create policy bank_statements_select on storage.objects for select to authenticated
using (bucket_id='bank-statements' and public.is_workspace_member((storage.foldername(name))[1]::uuid));

create policy bank_statements_insert on storage.objects for insert to authenticated
with check (bucket_id='bank-statements' and public.is_workspace_member((storage.foldername(name))[1]::uuid));

create policy bank_statements_delete on storage.objects for delete to authenticated
using (bucket_id='bank-statements' and public.is_workspace_member((storage.foldername(name))[1]::uuid));
