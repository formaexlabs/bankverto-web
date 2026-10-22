-- Cloudflare Workers AI cutover: no retired-provider fallback or approval assertion.
alter table public.document_processing_consents drop constraint document_processing_consents_notice_version_check;
alter table public.document_processing_consents add constraint document_processing_consents_notice_version_check
 check(notice_version in ('2026-10-10','2026-10-10-cloudflare-1'));
create or replace function public.prepare_consented_statement_upload(p_document_id uuid,p_workspace_id uuid,p_filename text,p_mime_type text,p_byte_size bigint,p_sha256 text,p_notice_version text,p_client_id uuid default null,p_request_id uuid default null) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=(select auth.uid());v_result jsonb;
begin
 if v_user is null then raise exception 'authentication_required'; end if;
 if p_notice_version is distinct from '2026-10-10-cloudflare-1' then raise exception 'processing_notice_required'; end if;
 v_result:=public.prepare_statement_upload(p_document_id,p_workspace_id,p_filename,p_mime_type,p_byte_size,p_sha256,p_client_id,p_request_id);
 if not exists(select 1 from public.documents d where d.id=p_document_id and d.uploaded_by=v_user and public.is_workspace_member(d.workspace_id)) then raise exception 'upload_consent_access_denied'; end if;
 insert into public.document_processing_consents(document_id,user_id,notice_version) values(p_document_id,v_user,p_notice_version)
 on conflict(document_id,user_id,notice_version) do nothing;
 return v_result;
end; $$;

-- Preserve authorization for retries and dispatch tokens without the retired hold.
create or replace function public.prepare_processing_dispatch(p_job_id uuid)
returns text
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_user_id uuid := auth.uid();
  v_workspace_id uuid;
  v_token text;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  select j.workspace_id into v_workspace_id
  from public.processing_jobs j
  where j.id = p_job_id
    and j.status in ('queued', 'failed', 'awaiting_input');

  if v_workspace_id is null then
    raise exception 'job_not_dispatchable' using errcode = 'P0002';
  end if;

  if not (
    exists (
      select 1 from public.workspaces w
      where w.id = v_workspace_id and w.owner_id = v_user_id
    )
    or exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = v_workspace_id
        and wm.user_id = v_user_id
        and wm.role::text in ('admin', 'owner')
    )
    or public.is_admin()
  ) then
    raise exception 'processing_access_denied' using errcode = '42501';
  end if;

  select t.token_value into v_token
  from private.processing_dispatch_tokens t
  where t.job_id = p_job_id
    and t.expires_at > now() + interval '5 minutes';

  if v_token is null then
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
    insert into private.processing_dispatch_tokens(job_id, token_value, expires_at)
    values (p_job_id, v_token, now() + interval '2 hours')
    on conflict (job_id) do update
      set token_value = excluded.token_value,
          expires_at = excluded.expires_at,
          created_at = now();
  end if;

  return v_token;
end;
$$;

create or replace function public.validate_processing_dispatch(p_job_id uuid, p_token text)
returns boolean
language sql
security definer
set search_path = public, private
as $$
  select exists (
    select 1
    from private.processing_dispatch_tokens t
    where t.job_id = p_job_id
      and t.token_value = p_token
      and t.expires_at > now()
  );
$$;

CREATE OR REPLACE FUNCTION public.finalize_processing_job(
  p_job_id uuid,
  p_worker_id text,
  p_page_count integer,
  p_rows jsonb,
  p_metadata jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare j public.processing_jobs%rowtype; v_count integer;
begin
  select * into j from public.processing_jobs where id=p_job_id for update;
  if j.id is null or j.status<>'processing'
     or j.worker_id is distinct from p_worker_id
     or j.lease_until<=now() or j.lease_until is null
  then raise exception 'processing_lease_lost'; end if;

  if p_rows is null or jsonb_typeof(p_rows)<>'array'
     or jsonb_array_length(p_rows)=0 or jsonb_array_length(p_rows)>100000
  then raise exception 'invalid_transaction_rows'; end if;

  if exists(
    select 1 from jsonb_array_elements(p_rows) x
    where x->>'direction' not in ('debit','credit')
       or x->>'direction' is null
       or x->>'amount' is null
       or x->>'currency' is null
       or x->>'amount' !~ '^[0-9]+([.][0-9]{1,3})?$'
       or x->>'currency' !~ '^[A-Z]{3}$'
  ) then raise exception 'invalid_financial_fields'; end if;

  if exists(
    select 1 from jsonb_array_elements(p_rows) x
    where coalesce(x->>'ai_provider','') <> 'cloudflare_workers_ai'
       or coalesce(x->>'ai_model','') <> '@cf/openai/gpt-oss-20b'
       or coalesce(x->>'ai_confidence','') !~ '^(0([.][0-9]+)?|1([.]0+)?)$'
  ) then raise exception 'required_ai_enrichment_missing'; end if;

  perform 1 from public.documents
  where id=j.document_id and workspace_id=j.workspace_id
  for update;

  v_count:=public.finalize_document_processing(
    j.document_id,j.workspace_id,p_page_count,p_rows
  );
  if v_count<>jsonb_array_length(p_rows)
  then raise exception 'transaction_count_mismatch'; end if;

  update public.documents
  set status='completed',password_required=false,error_code=null,error_message=null,
      statement_metadata=coalesce(p_metadata->'statement','{}'::jsonb),
      extraction_engine=p_metadata->>'engine',
      extraction_version=p_metadata->>'extractor_version',
      extraction_pipeline_version=p_metadata->>'pipeline_version',
      processing_version=p_metadata->>'processing_version',
      extracted_at=now()
  where id=j.document_id;

  update public.processing_jobs
  set status='completed',stage='completed',progress=100,completed_at=now(),
      error_code=null,error_message=null,input_secret_ciphertext=null,
      input_secret_nonce=null,input_secret_expires_at=null,lease_until=null,worker_id=null
  where id=j.id;

  if exists(
    select 1 from public.workspaces
    where id=j.workspace_id and workspace_type='ca'
  ) then
    insert into public.ca_reconciliation_items(workspace_id,transaction_id,status,note)
    select workspace_id,id,'open',
      case
        when currency='XXX' then 'Currency could not be established from the source'
        when confidence<=0.5 then 'Source balances do not reconcile; inspect original statement'
        when merchant_name_incomplete then 'Counterparty name is incomplete in source evidence'
        else 'Extraction or classification requires review'
      end
    from public.transactions
    where document_id=j.document_id
      and (review_required or category_review_required or duplicate_candidate);
  end if;

  return v_count;
end;
$function$;

REVOKE ALL ON FUNCTION public.finalize_processing_job(uuid,text,integer,jsonb,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_processing_job(uuid,text,integer,jsonb,jsonb)
  TO service_role;

-- Remove the retired provider's callable limiter; retain historical migration files.
drop function public.acquire_nvidia_nim_slot(integer);
alter table public.nvidia_nim_rate_events rename to cloudflare_ai_rate_events;
create table public.cloudflare_ai_capacity(
 singleton boolean primary key default true check(singleton),
 blocked_until timestamptz not null default '-infinity'
);
insert into public.cloudflare_ai_capacity(singleton) values(true);
alter table public.cloudflare_ai_capacity enable row level security;
revoke all on public.cloudflare_ai_capacity,public.cloudflare_ai_rate_events from public,anon,authenticated;
grant select,insert,delete on public.cloudflare_ai_rate_events to service_role;
grant select,update on public.cloudflare_ai_capacity to service_role;
create function public.acquire_cloudflare_ai_slot(p_limit integer default 120)
returns table(allowed boolean,retry_after_seconds integer,reason text)
language plpgsql security definer set search_path=public as $$
declare v_limit integer:=least(greatest(coalesce(p_limit,120),1),300);
 v_count integer;v_oldest timestamptz;v_blocked timestamptz;
begin
 perform pg_advisory_xact_lock(hashtextextended('bankverto:cloudflare-ai-rate',0));
 select blocked_until into v_blocked from public.cloudflare_ai_capacity where singleton;
 if v_blocked>now() then
  return query select false,greatest(1,ceil(extract(epoch from (v_blocked-now())))::integer),'daily_quota'::text;return;
 end if;
 delete from public.cloudflare_ai_rate_events where occurred_at<now()-interval '60 seconds';
 select count(*),min(occurred_at) into v_count,v_oldest from public.cloudflare_ai_rate_events where occurred_at>=now()-interval '60 seconds';
 if v_count<v_limit then
  insert into public.cloudflare_ai_rate_events(occurred_at) values(now());
  return query select true,0,null::text;return;
 end if;
 return query select false,greatest(1,ceil(extract(epoch from ((v_oldest+interval '60 seconds')-now())))::integer),'rate_limit'::text;
end; $$;
create function public.pause_cloudflare_ai(p_retry_after_seconds integer)
returns void language plpgsql security definer set search_path=public as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('bankverto:cloudflare-ai-rate',0));
 update public.cloudflare_ai_capacity set blocked_until=greatest(blocked_until,now()+make_interval(secs=>least(greatest(coalesce(p_retry_after_seconds,1),1),86400))) where singleton;
end; $$;
revoke all on function public.acquire_cloudflare_ai_slot(integer),public.pause_cloudflare_ai(integer) from public,anon,authenticated;
grant execute on function public.acquire_cloudflare_ai_slot(integer),public.pause_cloudflare_ai(integer) to service_role;

-- The old precautionary permission hold is retired, not marked approved.
-- Preserve its private audit record without using it for processing availability.
drop function public.financial_ai_processing_ready();
alter table public.financial_processing_permissions rename to retired_provider_permission_reviews;
-- Consent, workspace authorization, quotas and service-only finalization stay enforced.
revoke all on function public.prepare_statement_upload(uuid,uuid,text,text,bigint,text,uuid,uuid) from public,anon,authenticated;
