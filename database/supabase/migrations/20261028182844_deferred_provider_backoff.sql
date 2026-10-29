-- Durable provider backoff: no sleeping worker claim or new queue service.
alter table public.processing_jobs add column if not exists next_attempt_at timestamptz;
create index if not exists processing_jobs_ready_retry_idx on public.processing_jobs(next_attempt_at,created_at) where status='queued';
comment on column public.processing_jobs.next_attempt_at is 'Earliest provider retry time; only the service-owned job lifecycle can change it.';
CREATE OR REPLACE FUNCTION public.claim_processing_job(p_job_id uuid, p_worker_id text)
 RETURNS processing_jobs
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  j public.processing_jobs;
  d public.documents;
begin
  select *
    into j
  from public.processing_jobs
  where id = p_job_id
  for update skip locked;

  if not found then
    return null;
  end if;

  if j.status::text in ('completed','failed','awaiting_input','cancelled') then
    return j;
  end if;

  if j.next_attempt_at is not null and j.next_attempt_at > now() then
    return null;
  end if;

  if not (
    j.status = 'queued'
    or (j.status = 'processing' and j.lease_until < now())
  ) then
    return null;
  end if;

  select *
    into d
  from public.documents
  where id = j.document_id;

  if d.id is null then
    return null;
  end if;

  if d.source_sha256 is not null
     and not exists (
       select 1
       from storage.objects
       where bucket_id = 'bank-statements'
         and name = d.storage_path
     )
  then
    if d.upload_expires_at <= now() then
      update public.processing_jobs
      set status = 'failed',
          stage = 'failed',
          error_code = 'upload_incomplete',
          error_message = 'The file transfer did not complete within 24 hours',
          worker_id = null,
          lease_until = null
      where id = j.id
      returning * into j;

      update public.documents
      set status = 'failed',
          error_code = 'upload_incomplete',
          error_message = 'Choose the source file again to start a new upload'
      where id = d.id;

      return j;
    end if;

    return null;
  end if;

  if coalesce(j.attempts, 0) >= 5 then
    update public.processing_jobs
    set status = 'failed',
        stage = 'failed',
        progress = 100,
        error_code = 'max_processing_attempts',
        error_message = 'Processing retry limit reached',
        lease_until = null,
        worker_id = null,
        input_secret_ciphertext = null,
        input_secret_nonce = null,
        input_secret_expires_at = null
    where id = j.id
    returning * into j;

    update public.documents
    set status = 'failed',
        error_code = 'max_processing_attempts',
        error_message = 'Processing retry limit reached'
    where id = j.document_id;

    return j;
  end if;

  update public.documents
  set status = 'processing',
      error_code = null,
      error_message = null
  where id = d.id;

  if d.upload_request_id is not null then
    update public.ca_document_requests
    set status = 'submitted'
    where id = d.upload_request_id
      and workspace_id = d.workspace_id
      and status = 'open';
  end if;

  update public.processing_jobs
  set status = 'processing',
      next_attempt_at = null,
      stage = 'worker_claimed',
      progress = greatest(coalesce(progress, 0), 5),
      attempts = coalesce(attempts, 0) + 1,
      error_code = null,
      error_message = null,
      worker_id = p_worker_id,
      lease_until = now() + interval '6 minutes',
      started_at = coalesce(started_at, now()),
      updated_at = now()
  where id = j.id
  returning * into j;

  return j;
end;
$function$;

CREATE OR REPLACE FUNCTION public.claim_processing_jobs(p_worker_id text, p_limit integer DEFAULT 1)
 RETURNS SETOF processing_jobs
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare candidate record; claimed public.processing_jobs; taken integer:=0;
begin
 for candidate in
  select id from processing_jobs
  where (status='queued' or (status='processing' and lease_until<now()))
    and (next_attempt_at is null or next_attempt_at<=now())
  order by created_at for update skip locked limit 100
 loop
  claimed:=public.claim_processing_job(candidate.id,p_worker_id);
  if claimed.status='processing' and claimed.worker_id=p_worker_id then
   return next claimed;
   taken:=taken+1;
   if taken>=least(greatest(coalesce(p_limit,1),1),1) then exit; end if;
  end if;
 end loop;
end; $function$;

create or replace function public.defer_processing_job(p_job_id uuid,p_worker_id text,p_after_seconds integer,p_error_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
 if p_error_code not in ('ai_rate_limit_unavailable','ai_provider_http_429') then
  raise exception 'invalid_provider_backoff';
 end if;
 update public.processing_jobs set status='queued',stage='provider_backoff',
  next_attempt_at=now()+make_interval(secs=>least(greatest(coalesce(p_after_seconds,30),1),900)),
  error_code=p_error_code,error_message='Provider capacity is busy; a retry is scheduled.',
  worker_id=null,lease_until=null,updated_at=now()
 where id=p_job_id and status='processing' and worker_id=p_worker_id and lease_until>now();
 return found;
end; $$;
revoke all on function public.defer_processing_job(uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.defer_processing_job(uuid,text,integer,text) to service_role;
