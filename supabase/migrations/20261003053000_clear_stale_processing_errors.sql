-- Clear obsolete failure state as soon as durable processing resumes.
-- This keeps job/document status coherent during retries and continuations.

create or replace function public.claim_processing_job(p_job_id uuid, p_worker_id text)
returns public.processing_jobs
language plpgsql
security definer
set search_path to 'public'
as $function$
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
      stage = 'worker_claimed',
      progress = greatest(coalesce(progress, 0), 5),
      attempts = coalesce(attempts, 0) + 1,
      error_code = null,
      error_message = null,
      worker_id = p_worker_id,
      lease_until = now() + interval '18 minutes',
      started_at = coalesce(started_at, now()),
      updated_at = now()
  where id = j.id
  returning * into j;

  return j;
end;
$function$;

create or replace function public.yield_processing_job(p_job_id uuid,p_worker_id text)
returns void
language plpgsql
security definer
set search_path=public
as $function$
declare
  j public.processing_jobs;
  units integer;
begin
  select * into j from processing_jobs where id=p_job_id for update;
  if j.id is null or j.status<>'processing' or j.worker_id is distinct from p_worker_id or j.lease_until is null or j.lease_until<=now() then
    raise exception 'processing_lease_lost';
  end if;

  select
    (select count(*) from processing_chunks where job_id=j.id and status='completed')+
    (select count(*) from processing_enrichment_batches where job_id=j.id)
  into units;

  if units<=j.continuation_units or j.continuations>=10000 then
    raise exception 'processing_no_checkpoint_progress';
  end if;

  update processing_jobs
  set status='queued',
      stage='continuing',
      continuation_units=units,
      continuations=continuations+1,
      error_code=null,
      error_message=null,
      input_secret_expires_at=case
        when input_secret_expires_at>now() then now()+interval '15 minutes'
        else input_secret_expires_at
      end,
      attempts=greatest(coalesce(attempts,1)-1,0),
      worker_id=null,
      lease_until=null,
      updated_at=now()
  where id=j.id;

  update private.processing_dispatch_tokens
  set expires_at=now()+interval '2 hours'
  where job_id=j.id and expires_at>now();
end;
$function$;

revoke all on function public.claim_processing_job(uuid,text) from public,anon,authenticated;
grant execute on function public.claim_processing_job(uuid,text) to service_role;
revoke all on function public.yield_processing_job(uuid,text) from public,anon,authenticated;
grant execute on function public.yield_processing_job(uuid,text) to service_role;
