-- Validated annotation coverage is separate from rounded percentages.
alter table public.processing_jobs add column enrichment_completed_rows integer not null default 0;
alter table public.processing_jobs add column enrichment_total_rows integer not null default 0;
alter table public.processing_jobs add constraint processing_enrichment_coverage_bounds check (enrichment_completed_rows >= 0 and enrichment_completed_rows <= enrichment_total_rows and enrichment_total_rows <= 100000);

CREATE OR REPLACE FUNCTION public.update_processing_job(p_job_id uuid, p_worker_id text, p_patch jsonb, p_chunk_id uuid DEFAULT NULL::uuid, p_chunk_patch jsonb DEFAULT NULL::jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare j public.processing_jobs%rowtype; n public.processing_jobs%rowtype; c public.processing_chunks%rowtype;
begin
 select * into j from public.processing_jobs where id=p_job_id for update;
 if j.id is null or j.status<>'processing' or j.worker_id is distinct from p_worker_id or j.lease_until is null or j.lease_until<=now() then return false; end if;
 if p_chunk_id is not null then
  select * into c from public.processing_chunks where id=p_chunk_id and job_id=j.id for update;
  if c.id is null then raise exception 'processing_chunk_missing'; end if;
  c:=jsonb_populate_record(c,p_chunk_patch);
  update public.processing_chunks set status=c.status,attempts=c.attempts,progress=c.progress,checkpoint=c.checkpoint,
   completed_at=c.completed_at,started_at=c.started_at,error_code=c.error_code,error_message=c.error_message,updated_at=now()
  where id=p_chunk_id and job_id=j.id;
 end if;
 n:=jsonb_populate_record(j,coalesce(p_patch,'{}'::jsonb));
 if n.status not in ('processing','queued','failed','awaiting_input') then raise exception 'invalid_job_transition'; end if;
 update public.processing_jobs set status=n.status,stage=n.stage,progress=n.progress,error_code=n.error_code,error_message=n.error_message,
 started_at=n.started_at,updated_at=now(),
 enrichment_completed_rows=n.enrichment_completed_rows,enrichment_total_rows=n.enrichment_total_rows,
 lease_until=case when n.status='processing' then j.lease_until else null end,
 worker_id=case when n.status='processing' then j.worker_id else null end,
 input_secret_ciphertext=case when n.status in ('failed','awaiting_input') then null else j.input_secret_ciphertext end,
 input_secret_nonce=case when n.status in ('failed','awaiting_input') then null else j.input_secret_nonce end,
 input_secret_expires_at=case when n.status in ('failed','awaiting_input') then null else j.input_secret_expires_at end
 where id=j.id;
 if n.status in ('failed','awaiting_input') then
  update public.documents set status=n.status,password_required=n.status='awaiting_input',error_code=n.error_code,error_message=n.error_message where id=j.document_id;
 end if;
 return true;
end; $function$;

CREATE OR REPLACE FUNCTION public.prepare_processing_enrichment(p_job_id uuid, p_worker_id text, p_signature text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare j public.processing_jobs;
begin
 select * into j from processing_jobs where id=p_job_id for update;
 if j.id is null or j.status<>'processing' or j.worker_id is distinct from p_worker_id or j.lease_until is null or j.lease_until<=now() then raise exception 'processing_lease_lost'; end if;
 if p_signature !~ '^[a-f0-9]{64}$' or p_signature is null then raise exception 'invalid_context_signature'; end if;
 if j.enrichment_signature is distinct from p_signature then
  delete from processing_enrichment_batches where job_id=j.id;
  update processing_jobs set enrichment_signature=p_signature,enrichment_completed_rows=0,enrichment_total_rows=0,
   continuation_units=least(continuation_units,(select count(*) from processing_chunks where job_id=j.id and status='completed')) where id=j.id;
 end if;
end; $function$;

revoke all on function public.update_processing_job(uuid,text,jsonb,uuid,jsonb),public.prepare_processing_enrichment(uuid,text,text) from public,anon,authenticated;
grant execute on function public.update_processing_job(uuid,text,jsonb,uuid,jsonb),public.prepare_processing_enrichment(uuid,text,text) to service_role;

