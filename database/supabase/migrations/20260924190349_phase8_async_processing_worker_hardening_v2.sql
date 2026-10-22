alter table public.processing_jobs
  add column if not exists input_secret_ciphertext text,
  add column if not exists input_secret_nonce text,
  add column if not exists input_secret_expires_at timestamptz,
  add column if not exists worker_id text,
  add column if not exists lease_until timestamptz;

create index if not exists processing_jobs_worker_queue_idx
  on public.processing_jobs(status, created_at)
  where status in ('queued','failed');

create index if not exists processing_jobs_lease_idx
  on public.processing_jobs(lease_until)
  where lease_until is not null;

create table if not exists public.processing_chunks (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.processing_jobs(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  workspace_id uuid not null,
  chunk_index integer not null,
  page_start integer,
  page_end integer,
  status text not null default 'queued' check (status in ('queued','processing','completed','failed','retrying')),
  attempts integer not null default 0,
  progress integer not null default 0 check (progress between 0 and 100),
  error_code text,
  error_message text,
  checkpoint jsonb,
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(job_id, chunk_index)
);

create index if not exists processing_chunks_job_status_idx
  on public.processing_chunks(job_id, status, chunk_index);

alter table public.processing_chunks enable row level security;

drop policy if exists processing_chunks_select_scoped on public.processing_chunks;
create policy processing_chunks_select_scoped on public.processing_chunks
for select using (
  (select is_admin())
  or exists (
    select 1 from public.processing_jobs j
    where j.id = processing_chunks.job_id
      and (
        exists (
          select 1 from public.workspaces w
          join public.workspace_members wm on wm.workspace_id=w.id
          where w.id=j.workspace_id and w.workspace_type='personal' and wm.user_id=(select auth.uid())
        )
        or (
          exists (select 1 from public.workspaces w where w.id=j.workspace_id and w.workspace_type='ca')
          and (select can_access_ca_document(j.document_id))
        )
      )
  )
);

revoke all on public.processing_chunks from anon, authenticated;

create or replace function public.claim_processing_jobs(p_worker_id text, p_limit integer default 1)
returns setof public.processing_jobs
language plpgsql
security definer
set search_path=public
as $$
declare
  rec public.processing_jobs;
begin
  if p_worker_id is null or length(trim(p_worker_id)) < 1 or length(p_worker_id) > 128 then
    raise exception 'invalid_worker_id';
  end if;
  if p_limit < 1 or p_limit > 10 then
    raise exception 'invalid_limit';
  end if;

  for rec in
    select *
    from public.processing_jobs
    where status='queued'
       or (status='processing' and lease_until is not null and lease_until < now())
    order by created_at
    for update skip locked
    limit p_limit
  loop
    update public.processing_jobs
      set status='processing',
          attempts=attempts+1,
          stage='worker_claimed',
          progress=5,
          worker_id=p_worker_id,
          lease_until=now()+interval '10 minutes',
          started_at=coalesce(started_at,now()),
          updated_at=now()
    where id=rec.id
    returning * into rec;
    return next rec;
  end loop;
end;
$$;

revoke all on function public.claim_processing_jobs(text,integer) from public, anon, authenticated;
