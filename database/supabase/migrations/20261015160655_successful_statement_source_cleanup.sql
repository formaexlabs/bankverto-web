-- Finalization and cleanup intent commit together. Object bytes are removed
-- through Storage's API, never by deleting storage.objects metadata directly.
alter table public.documents add column source_deleted_at timestamptz;

create table public.statement_source_cleanup (
  document_id uuid primary key,
  job_id uuid not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);
alter table public.statement_source_cleanup enable row level security;
revoke all on public.statement_source_cleanup from public, anon, authenticated;
grant select, insert, delete on public.statement_source_cleanup to service_role;

create function public.schedule_successful_source_cleanup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status::text = 'completed' then
    insert into public.statement_source_cleanup(document_id, job_id, storage_path)
      select d.id, new.id, d.storage_path from public.documents d
      where d.id = new.document_id and d.source_deleted_at is null
      on conflict (document_id) do nothing;
    -- Raw OCR text and encrypted model intermediates are no longer needed
    -- once the canonical financial transaction has committed successfully.
    delete from public.processing_chunks where job_id = new.id;
    delete from public.processing_enrichment_batches where job_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.schedule_successful_source_cleanup() from public, anon, authenticated;
create trigger successful_source_cleanup after insert or update of status on public.processing_jobs
  for each row execute function public.schedule_successful_source_cleanup();

create function public.pending_statement_source_cleanup(p_job_id uuid default null)
returns table(document_id uuid, storage_path text)
language sql security definer set search_path = '' as $$
  select c.document_id, c.storage_path from public.statement_source_cleanup c
  where p_job_id is null or c.job_id = p_job_id
  order by c.created_at, c.document_id limit 10;
$$;
revoke all on function public.pending_statement_source_cleanup(uuid) from public, anon, authenticated;
grant execute on function public.pending_statement_source_cleanup(uuid) to service_role;

create function public.complete_statement_source_cleanup(p_document_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare target public.statement_source_cleanup;
begin
  select * into target from public.statement_source_cleanup
    where document_id = p_document_id for update;
  if not found then return true; end if;
  if exists(select 1 from storage.objects where bucket_id = 'bank-statements'
            and name = target.storage_path) then
    raise exception 'statement_source_cleanup_not_verified';
  end if;
  update public.documents set source_deleted_at = now() where id = p_document_id;
  delete from public.statement_source_cleanup where document_id = p_document_id;
  return true;
end;
$$;
revoke all on function public.complete_statement_source_cleanup(uuid) from public, anon, authenticated;
grant execute on function public.complete_statement_source_cleanup(uuid) to service_role;

-- Reconcile expired, unreferenced uploads without reading their file contents.
-- Normal preparation commits a document before transfer and expires in 24h;
-- a live or failed document always protects its recovery source from this sweep.
create function public.pending_orphan_statement_sources()
returns table(storage_path text)
language sql security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'bank-statements' and o.created_at < now() - interval '24 hours'
    and not exists(select 1 from public.documents d where d.storage_path = o.name)
    and not exists(select 1 from public.statement_source_cleanup c where c.storage_path = o.name)
  order by o.created_at, o.id limit 10;
$$;
revoke all on function public.pending_orphan_statement_sources() from public, anon, authenticated;
grant execute on function public.pending_orphan_statement_sources() to service_role;

create function public.statement_source_absent(p_storage_path text)
returns boolean language sql security definer set search_path = '' as $$
  select not exists(select 1 from storage.objects
                    where bucket_id = 'bank-statements' and name = p_storage_path);
$$;
revoke all on function public.statement_source_absent(text) from public, anon, authenticated;
grant execute on function public.statement_source_absent(text) to service_role;

-- Existing successful records use the same idempotent cleanup path.
insert into public.statement_source_cleanup(document_id, job_id, storage_path)
  select distinct on (d.id) d.id, j.id, d.storage_path
  from public.documents d join public.processing_jobs j on j.document_id = d.id
  where d.status = 'completed' and j.status = 'completed'
  order by d.id, j.created_at desc
  on conflict do nothing;
delete from public.processing_chunks c using public.processing_jobs j
  where c.job_id = j.id and j.status = 'completed';
delete from public.processing_enrichment_batches b using public.processing_jobs j
  where b.job_id = j.id and j.status = 'completed';
