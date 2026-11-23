-- Match the current dispatcher's groq-vision worker prefix without weakening
-- exact worker lease, checksum, tenant, status or transaction validation.
CREATE OR REPLACE FUNCTION public.finalize_native_statement(p_job_id uuid, p_worker_id text, p_source_sha256 text, p_format text, p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  job public.processing_jobs%rowtype;
  document public.documents%rowtype;
  saved_count integer;
begin
  select * into job from public.processing_jobs where id=p_job_id for update;
  if job.id is null or job.status is distinct from 'processing'
     or p_worker_id is null or p_worker_id !~ '^(cloudflare-vision|groq-vision):[0-9a-f-]{36}
     or job.worker_id is distinct from p_worker_id
     or job.lease_until is null or job.lease_until <= clock_timestamp() then
    raise exception 'processing_lease_lost';
  end if;

  select * into document from public.documents
    where id=job.document_id and workspace_id=job.workspace_id for update;
  if document.id is null or document.status is distinct from 'processing'
     or document.source_deleted_at is not null or p_source_sha256 is null
     or p_source_sha256 !~ '^[0-9a-f]{64}$'
     or document.source_sha256 is distinct from p_source_sha256 then
    raise exception 'source_checksum_mismatch';
  end if;
  if not coalesce(case document.mime_type
    when 'text/csv' then p_format='csv'
    when 'application/x-ofx' then p_format='ofx'
    when 'application/x-qfx' then p_format='ofx'
    when 'application/xml' then p_format='camt053'
    when 'application/x-mt940' then p_format='mt940'
    when 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' then p_format='xlsx'
    when 'application/vnd.ms-excel' then p_format='xls'
    else false end, false) then
    raise exception 'unsupported_native_statement_format';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'invalid_native_statement_rows';
  end if;
  if jsonb_array_length(p_rows) not between 1 and 100000 or exists (
    select 1 from jsonb_array_elements(p_rows) with ordinality as entry(row, position)
    where jsonb_typeof(row) is distinct from 'object'
       or coalesce(row->>'direction','') not in ('debit','credit')
       or coalesce(row->>'transaction_date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or coalesce(row->>'amount','') !~ '^[0-9]{1,16}([.][0-9]{1,4})?$'
       or coalesce(row->>'currency','') !~ '^[A-Z]{3}$'
       or row->>'statement_sequence' is distinct from position::text
  ) then
    raise exception 'invalid_native_statement_rows';
  end if;

  perform public.assert_financial_document_unlocked(document.id);
  saved_count := public.finalize_document_processing(job.document_id,job.workspace_id,1,p_rows);
  if saved_count is distinct from jsonb_array_length(p_rows) then
    raise exception 'transaction_count_mismatch';
  end if;
  update public.documents set status='completed', password_required=false,
    error_code=null, error_message=null, extracted_at=now(),
    extraction_engine=p_format || '-parser',
    processing_version='bankverto-native-v1', extraction_pipeline_version='native-statements-v1'
  where id=job.document_id and workspace_id=job.workspace_id;
  update public.processing_jobs set status='completed', stage='completed', progress=100, completed_at=now(),
    error_code=null, error_message=null, input_secret_ciphertext=null, input_secret_nonce=null,
    input_secret_expires_at=null, lease_until=null, worker_id=null
  where id=job.id;

  if exists (select 1 from public.workspaces where id=job.workspace_id and workspace_type='ca') then
    insert into public.ca_reconciliation_items(workspace_id,transaction_id,status,note)
    select workspace_id,id,'open','Review imported transaction classification'
    from public.transactions where document_id=job.document_id and workspace_id=job.workspace_id;
  end if;
  return saved_count;
end;
$function$

     or job.worker_id is distinct from p_worker_id
     or job.lease_until is null or job.lease_until <= clock_timestamp() then
    raise exception 'processing_lease_lost';
  end if;

  select * into document from public.documents
    where id=job.document_id and workspace_id=job.workspace_id for update;
  if document.id is null or document.status is distinct from 'processing'
     or document.source_deleted_at is not null or p_source_sha256 is null
     or p_source_sha256 !~ '^[0-9a-f]{64}$'
     or document.source_sha256 is distinct from p_source_sha256 then
    raise exception 'source_checksum_mismatch';
  end if;
  if not coalesce(case document.mime_type
    when 'text/csv' then p_format='csv'
    when 'application/x-ofx' then p_format='ofx'
    when 'application/x-qfx' then p_format='ofx'
    when 'application/xml' then p_format='camt053'
    when 'application/x-mt940' then p_format='mt940'
    when 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' then p_format='xlsx'
    when 'application/vnd.ms-excel' then p_format='xls'
    else false end, false) then
    raise exception 'unsupported_native_statement_format';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'invalid_native_statement_rows';
  end if;
  if jsonb_array_length(p_rows) not between 1 and 100000 or exists (
    select 1 from jsonb_array_elements(p_rows) with ordinality as entry(row, position)
    where jsonb_typeof(row) is distinct from 'object'
       or coalesce(row->>'direction','') not in ('debit','credit')
       or coalesce(row->>'transaction_date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or coalesce(row->>'amount','') !~ '^[0-9]{1,16}([.][0-9]{1,4})?$'
       or coalesce(row->>'currency','') !~ '^[A-Z]{3}$'
       or row->>'statement_sequence' is distinct from position::text
  ) then
    raise exception 'invalid_native_statement_rows';
  end if;

  perform public.assert_financial_document_unlocked(document.id);
  saved_count := public.finalize_document_processing(job.document_id,job.workspace_id,1,p_rows);
  if saved_count is distinct from jsonb_array_length(p_rows) then
    raise exception 'transaction_count_mismatch';
  end if;
  update public.documents set status='completed', password_required=false,
    error_code=null, error_message=null, extracted_at=now(),
    extraction_engine=p_format || '-parser',
    processing_version='bankverto-native-v1', extraction_pipeline_version='native-statements-v1'
  where id=job.document_id and workspace_id=job.workspace_id;
  update public.processing_jobs set status='completed', stage='completed', progress=100, completed_at=now(),
    error_code=null, error_message=null, input_secret_ciphertext=null, input_secret_nonce=null,
    input_secret_expires_at=null, lease_until=null, worker_id=null
  where id=job.id;

  if exists (select 1 from public.workspaces where id=job.workspace_id and workspace_type='ca') then
    insert into public.ca_reconciliation_items(workspace_id,transaction_id,status,note)
    select workspace_id,id,'open','Review imported transaction classification'
    from public.transactions where document_id=job.document_id and workspace_id=job.workspace_id;
  end if;
  return saved_count;
end;
$function$
;
