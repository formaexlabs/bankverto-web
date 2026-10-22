-- Encrypted per-batch enrichment checkpoints; only fenced workers may write them.
alter table public.processing_jobs add column enrichment_signature text,
 add column continuation_units integer not null default 0,
 add column continuations integer not null default 0;
create table public.processing_enrichment_batches(
 job_id uuid not null references public.processing_jobs(id) on delete cascade,
 batch_index integer not null check(batch_index between 0 and 100000),
 context_signature text not null check(context_signature ~ '^[a-f0-9]{64}$'),
 ciphertext text not null check(length(ciphertext)<=1048576),
 nonce text not null check(length(nonce)<=100),
 created_at timestamptz not null default now(),
 primary key(job_id,batch_index)
);
alter table public.processing_enrichment_batches enable row level security;
revoke all on public.processing_enrichment_batches from anon,authenticated;
grant all on public.processing_enrichment_batches to service_role;

create function public.prepare_processing_enrichment(p_job_id uuid,p_worker_id text,p_signature text)
returns void language plpgsql security definer set search_path=public as $$
declare j public.processing_jobs;
begin
 select * into j from processing_jobs where id=p_job_id for update;
 if j.id is null or j.status<>'processing' or j.worker_id is distinct from p_worker_id or j.lease_until is null or j.lease_until<=now() then raise exception 'processing_lease_lost'; end if;
 if p_signature !~ '^[a-f0-9]{64}$' or p_signature is null then raise exception 'invalid_context_signature'; end if;
 if j.enrichment_signature is distinct from p_signature then
  delete from processing_enrichment_batches where job_id=j.id;
  update processing_jobs set enrichment_signature=p_signature,
   continuation_units=least(continuation_units,(select count(*) from processing_chunks where job_id=j.id and status='completed')) where id=j.id;
 end if;
end; $$;

create function public.save_processing_enrichment(p_job_id uuid,p_worker_id text,p_signature text,p_batch_index integer,p_ciphertext text,p_nonce text)
returns void language plpgsql security definer set search_path=public as $$
declare j public.processing_jobs;
begin
 select * into j from processing_jobs where id=p_job_id for update;
 if j.id is null or j.status<>'processing' or j.worker_id is distinct from p_worker_id or j.lease_until is null or j.lease_until<=now() then raise exception 'processing_lease_lost'; end if;
 if j.enrichment_signature is distinct from p_signature then raise exception 'enrichment_context_changed'; end if;
 insert into processing_enrichment_batches(job_id,batch_index,context_signature,ciphertext,nonce)
 values(j.id,p_batch_index,p_signature,p_ciphertext,p_nonce)
 on conflict(job_id,batch_index) do update set context_signature=excluded.context_signature,ciphertext=excluded.ciphertext,nonce=excluded.nonce;
end; $$;

-- A successful work slice does not consume a failure attempt. Require durable
-- progress since the last continuation so a stuck worker cannot reset its retries.
create function public.yield_processing_job(p_job_id uuid,p_worker_id text)
returns void language plpgsql security definer set search_path=public as $$
declare j public.processing_jobs; units integer;
begin
 select * into j from processing_jobs where id=p_job_id for update;
 if j.id is null or j.status<>'processing' or j.worker_id is distinct from p_worker_id or j.lease_until is null or j.lease_until<=now() then raise exception 'processing_lease_lost'; end if;
 select (select count(*) from processing_chunks where job_id=j.id and status='completed')+
  (select count(*) from processing_enrichment_batches where job_id=j.id) into units;
 if units<=j.continuation_units or j.continuations>=10000 then raise exception 'processing_no_checkpoint_progress'; end if;
 update processing_jobs set status='queued',stage='continuing',continuation_units=units,continuations=continuations+1,
  input_secret_expires_at=case when input_secret_expires_at>now() then now()+interval '15 minutes' else input_secret_expires_at end,
  attempts=greatest(coalesce(attempts,1)-1,0),worker_id=null,lease_until=null,updated_at=now() where id=j.id;
 update private.processing_dispatch_tokens set expires_at=now()+interval '2 hours'
 where job_id=j.id and expires_at>now();
end; $$;

-- Replace old multi-page layouts atomically under the same lease fence. A scan
-- can require 120 seconds of layout extraction plus 90 seconds of OCR per page.
create function public.prepare_processing_chunks(p_job_id uuid,p_worker_id text,p_page_count integer)
returns void language plpgsql security definer set search_path=public as $$
declare j public.processing_jobs;
begin
 select * into j from processing_jobs where id=p_job_id for update;
 if j.id is null or j.status<>'processing' or j.worker_id is distinct from p_worker_id or j.lease_until is null or j.lease_until<=now() then raise exception 'processing_lease_lost'; end if;
 if p_page_count is null or p_page_count<1 or p_page_count>200 then raise exception 'invalid_chunk_plan'; end if;
 if (select count(*) from processing_chunks where job_id=j.id)<>p_page_count
 or exists(select 1 from processing_chunks where job_id=j.id and
  (chunk_index is null or chunk_index<0 or chunk_index>=p_page_count or page_start is distinct from chunk_index+1 or page_end is distinct from page_start)) then
  delete from processing_chunks where job_id=j.id;
  delete from processing_enrichment_batches where job_id=j.id;
  update processing_jobs set continuation_units=0,enrichment_signature=null where id=j.id;
  insert into processing_chunks(job_id,document_id,workspace_id,chunk_index,page_start,page_end,status,attempts,progress)
  select j.id,j.document_id,j.workspace_id,n-1,n,n,'queued',0,0 from generate_series(1,p_page_count) n;
 end if;
end; $$;
revoke all on function public.prepare_processing_chunks(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.prepare_processing_chunks(uuid,text,integer) to service_role;
revoke all on function public.prepare_processing_enrichment(uuid,text,text),public.save_processing_enrichment(uuid,text,text,integer,text,text),public.yield_processing_job(uuid,text) from public,anon,authenticated;
grant execute on function public.prepare_processing_enrichment(uuid,text,text),public.save_processing_enrichment(uuid,text,text,integer,text,text),public.yield_processing_job(uuid,text) to service_role;
