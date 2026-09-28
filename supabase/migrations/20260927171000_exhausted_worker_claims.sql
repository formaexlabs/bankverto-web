create or replace function public.claim_processing_job(p_job_id uuid,p_worker_id text)
returns public.processing_jobs language plpgsql security definer set search_path=public as $$
declare j public.processing_jobs;
begin
 select * into j from processing_jobs where id=p_job_id for update skip locked;
 if not found then return null; end if;
 if j.status in ('completed','failed','awaiting_input','cancelled') then return j; end if;
 if not (j.status='queued' or (j.status='processing' and j.lease_until<now())) then return null; end if;
 if coalesce(j.attempts,0)>=5 then
  update processing_jobs set status='failed',stage='failed',progress=100,error_code='max_processing_attempts',error_message='Processing retry limit reached',lease_until=null,worker_id=null,
   input_secret_ciphertext=null,input_secret_nonce=null,input_secret_expires_at=null where id=j.id returning * into j;
  update documents set status='failed',error_code='max_processing_attempts',error_message='Processing retry limit reached' where id=j.document_id;
  return j;
 end if;
 update processing_jobs set status='processing',stage='worker_claimed',progress=greatest(coalesce(progress,0),5),attempts=coalesce(attempts,0)+1,
  worker_id=p_worker_id,lease_until=now()+interval '18 minutes',started_at=coalesce(started_at,now()),updated_at=now()
 where id=j.id returning * into j;
 return j;
end; $$;
revoke all on function public.claim_processing_job(uuid,text) from public,anon,authenticated;
grant execute on function public.claim_processing_job(uuid,text) to service_role;

-- Sweep expired final attempts too; otherwise batch polling leaves them processing forever.
create or replace function public.claim_processing_jobs(p_worker_id text,p_limit integer default 1)
returns setof public.processing_jobs language plpgsql security definer set search_path=public as $$
declare candidate record; claimed public.processing_jobs; taken integer:=0;
begin
 for candidate in
  select id from processing_jobs
  where status='queued' or (status='processing' and lease_until<now())
  order by created_at for update skip locked limit 100
 loop
  claimed:=public.claim_processing_job(candidate.id,p_worker_id);
  if claimed.status='processing' and claimed.worker_id=p_worker_id then
   return next claimed;
   taken:=taken+1;
   if taken>=least(greatest(coalesce(p_limit,1),1),1) then exit; end if;
  end if;
 end loop;
end; $$;
revoke all on function public.claim_processing_jobs(text,integer) from public,anon,authenticated;
grant execute on function public.claim_processing_jobs(text,integer) to service_role;
