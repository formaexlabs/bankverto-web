-- Already applied to production on 2026-12-15 (version 20261215144124).
-- A statement is read page by page; the chunk plan holds one row per page.
-- The plan size was capped at 200 pages here while upload, worker and finalizer
-- accept up to 1,000, so any statement over 200 pages failed with
-- invalid_chunk_plan before the first page was read.
create or replace function public.prepare_processing_chunks(p_job_id uuid, p_worker_id text, p_page_count integer)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare j public.processing_jobs;
begin
 select * into j from processing_jobs where id=p_job_id for update;
 if j.id is null or j.status<>'processing' or j.worker_id is distinct from p_worker_id or j.lease_until is null or j.lease_until<=now() then raise exception 'processing_lease_lost'; end if;
 if p_page_count is null or p_page_count<1 or p_page_count>1000 then raise exception 'invalid_chunk_plan'; end if;
 if (select count(*) from processing_chunks where job_id=j.id)<>p_page_count
 or exists(select 1 from processing_chunks where job_id=j.id and
  (chunk_index is null or chunk_index<0 or chunk_index>=p_page_count or page_start is distinct from chunk_index+1 or page_end is distinct from page_start)) then
  delete from processing_chunks where job_id=j.id;
  delete from processing_enrichment_batches where job_id=j.id;
  update processing_jobs set continuation_units=0,enrichment_signature=null where id=j.id;
  insert into processing_chunks(job_id,document_id,workspace_id,chunk_index,page_start,page_end,status,attempts,progress)
  select j.id,j.document_id,j.workspace_id,n-1,n,n,'queued',0,0 from generate_series(1,p_page_count) n;
 end if;
end; $function$;
