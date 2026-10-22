alter table public.transactions drop constraint if exists transactions_document_id_fkey;
alter table public.transactions add constraint transactions_document_id_fkey
  foreign key (document_id) references public.documents(id) on delete cascade;

create index if not exists transactions_workspace_date_idx
  on public.transactions(workspace_id, transaction_date desc);

create index if not exists transactions_workspace_review_idx
  on public.transactions(workspace_id, review_required)
  where review_required = true;

create index if not exists documents_workspace_created_idx
  on public.documents(workspace_id, created_at desc);

create or replace function public.set_documents_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at=now(); return new; end $$;

drop trigger if exists documents_updated_at on public.documents;
create trigger documents_updated_at
before update on public.documents
for each row execute function public.set_documents_updated_at();

create or replace function public.set_merchant_memory_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at=now(); return new; end $$;

drop trigger if exists merchant_memory_updated_at on public.merchant_memory;
create trigger merchant_memory_updated_at
before update on public.merchant_memory
for each row execute function public.set_merchant_memory_updated_at();
