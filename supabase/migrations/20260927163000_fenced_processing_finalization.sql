alter table public.documents add column statement_metadata jsonb not null default '{}'::jsonb;

create function public.finalize_processing_job(p_job_id uuid,p_worker_id text,p_page_count integer,p_rows jsonb,p_metadata jsonb)
returns integer language plpgsql security definer set search_path=public as $$
declare j public.processing_jobs%rowtype; v_count integer;
begin
 select * into j from public.processing_jobs where id=p_job_id for update;
 if j.id is null or j.status<>'processing' or j.worker_id is distinct from p_worker_id or j.lease_until<=now() or j.lease_until is null then
  raise exception 'processing_lease_lost'; end if;
 if p_rows is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)=0 or jsonb_array_length(p_rows)>100000 then raise exception 'invalid_transaction_rows'; end if;
 if exists(select 1 from jsonb_array_elements(p_rows) x where x->>'direction' not in ('debit','credit') or x->>'direction' is null or x->>'amount' is null or x->>'currency' is null or x->>'amount' !~ '^[0-9]+([.][0-9]{1,3})?$' or x->>'currency' !~ '^[A-Z]{3}$') then raise exception 'invalid_financial_fields'; end if;
 perform 1 from public.documents where id=j.document_id and workspace_id=j.workspace_id for update;
 v_count:=public.finalize_document_processing(j.document_id,j.workspace_id,p_page_count,p_rows);
 if v_count<>jsonb_array_length(p_rows) then raise exception 'transaction_count_mismatch'; end if;
 update public.documents set status='completed',password_required=false,error_code=null,error_message=null,
 statement_metadata=coalesce(p_metadata->'statement','{}'::jsonb),extraction_engine=p_metadata->>'engine',extraction_version=p_metadata->>'extractor_version',
 extraction_pipeline_version=p_metadata->>'pipeline_version',processing_version=p_metadata->>'processing_version',extracted_at=now()
 where id=j.document_id;
 update public.processing_jobs set status='completed',stage='completed',progress=100,completed_at=now(),error_code=null,error_message=null,
 input_secret_ciphertext=null,input_secret_nonce=null,input_secret_expires_at=null,lease_until=null,worker_id=null where id=j.id;
 if exists(select 1 from public.workspaces where id=j.workspace_id and workspace_type='ca') then
  insert into public.ca_reconciliation_items(workspace_id,transaction_id,status,note)
  select workspace_id,id,'open',case when currency='XXX' then 'Currency could not be established from the source' when confidence<=0.5 then 'Source balances do not reconcile; inspect original statement' else 'Extraction or classification requires review' end
  from public.transactions where document_id=j.document_id and (review_required or category_review_required or duplicate_candidate);
 end if;
 return v_count;
end; $$;
revoke all on function public.finalize_processing_job(uuid,text,integer,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.finalize_processing_job(uuid,text,integer,jsonb,jsonb) to service_role;

-- Never allow a timed-out delivery to revive its own lease.
create or replace function public.refresh_processing_job_lease(p_job_id uuid,p_worker_id text)
returns boolean language plpgsql security definer set search_path=public as $$
begin
 update public.processing_jobs set lease_until=now()+interval '18 minutes',updated_at=now()
 where id=p_job_id and status='processing' and worker_id=p_worker_id and lease_until>now();
 return found;
end; $$;
revoke all on function public.refresh_processing_job_lease(uuid,text) from public,anon,authenticated;
grant execute on function public.refresh_processing_job_lease(uuid,text) to service_role;

-- Progress, checkpoints and terminal errors share the finalizer's ownership fence.
create function public.update_processing_job(p_job_id uuid,p_worker_id text,p_patch jsonb,p_chunk_id uuid default null,p_chunk_patch jsonb default null)
returns boolean language plpgsql security definer set search_path=public as $$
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
end; $$;
revoke all on function public.update_processing_job(uuid,text,jsonb,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.update_processing_job(uuid,text,jsonb,uuid,jsonb) to service_role;
