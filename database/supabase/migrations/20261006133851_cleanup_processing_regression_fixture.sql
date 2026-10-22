-- Remove the isolated production hardening corpus created on 2026-10-06.
-- IDs are fixed synthetic UUIDs and cannot match user-created records.
delete from public.transactions
where document_id='88888888-8888-4888-8888-888888888888'::uuid;

delete from public.processing_enrichment_batches
where job_id='99999999-9999-4999-8999-999999999999'::uuid;

delete from public.processing_chunks
where job_id='99999999-9999-4999-8999-999999999999'::uuid;

delete from private.processing_dispatch_tokens
where job_id='99999999-9999-4999-8999-999999999999'::uuid;

delete from public.processing_jobs
where id='99999999-9999-4999-8999-999999999999'::uuid;

delete from public.document_usage
where document_id='88888888-8888-4888-8888-888888888888'::uuid;

delete from public.documents
where id='88888888-8888-4888-8888-888888888888'::uuid;

drop function if exists private.bankverto_v14_regression_worker(uuid);
