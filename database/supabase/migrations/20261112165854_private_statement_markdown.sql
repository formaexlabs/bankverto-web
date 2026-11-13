create table public.document_markdown (
  document_id uuid primary key references public.documents(id) on delete cascade,
  source_sha256 text not null,
  markdown text not null check (octet_length(markdown) between 1 and 4000000),
  expires_at timestamptz not null
);

alter table public.document_markdown enable row level security;

revoke all on public.document_markdown from public, anon, authenticated;
grant select on public.document_markdown to authenticated;
grant select, insert, update, delete on public.document_markdown to service_role;

create policy document_markdown_read on public.document_markdown
  for select to authenticated
  using (
    expires_at > now()
    and exists (
      select 1 from public.documents as d
      where d.id = document_markdown.document_id
        and d.source_sha256 = document_markdown.source_sha256
    )
  );

create index document_markdown_expiry_idx on public.document_markdown (expires_at);

create function public.save_document_markdown(
  p_job_id uuid, p_worker_id text, p_source_sha256 text, p_markdown text
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_document uuid;
begin
  if p_markdown is null or octet_length(p_markdown) not between 1 and 4000000 then
    return false;
  end if;

  select j.document_id into target_document
  from public.processing_jobs as j
  where j.id = p_job_id
    and j.worker_id = p_worker_id
    and j.status = 'processing'
    and j.lease_until > now()
  for update;

  if not found then
    return false;
  end if;

  perform 1 from public.documents as d
  where d.id = target_document
    and d.source_sha256 = p_source_sha256
    and d.source_deleted_at is null
  for update;

  if not found then
    return false;
  end if;

  insert into public.document_markdown (document_id, source_sha256, markdown, expires_at)
  values (target_document, p_source_sha256, p_markdown, now() + interval '24 hours')
  on conflict (document_id) do update
    set source_sha256 = excluded.source_sha256,
        markdown = excluded.markdown,
        expires_at = case when document_markdown.source_sha256 = excluded.source_sha256
          then document_markdown.expires_at else excluded.expires_at end;
  return true;
end;
$$;

revoke all on function public.save_document_markdown(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.save_document_markdown(uuid, text, text, text)
  to service_role;

select cron.schedule(
  'expire-statement-markdown',
  '17 * * * *',
  $job$delete from public.document_markdown where expires_at <= now()$job$
);
