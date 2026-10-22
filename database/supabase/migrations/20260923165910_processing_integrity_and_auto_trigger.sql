create unique index if not exists merchant_memory_workspace_key_idx on public.merchant_memory(workspace_id, merchant_key);
create index if not exists transactions_document_date_idx on public.transactions(document_id, transaction_date);
create index if not exists processing_jobs_status_created_idx on public.processing_jobs(status, created_at);
create or replace function public.set_processing_job_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at=now(); return new; end $$;
drop trigger if exists processing_jobs_updated_at on public.processing_jobs;
create trigger processing_jobs_updated_at before update on public.processing_jobs for each row execute function public.set_processing_job_updated_at();
