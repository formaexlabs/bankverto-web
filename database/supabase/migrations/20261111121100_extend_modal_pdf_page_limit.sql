-- Commit reconciled Modal results through the canonical ledger and quota RPC.
create or replace function public.finalize_modal_processing_job(
  p_job_id uuid, p_worker_id text, p_result jsonb
) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  job public.processing_jobs%rowtype;
  document public.documents%rowtype;
  source_rows jsonb := p_result->'verified_transactions';
  financial jsonb := p_result->'financial';
  ledger_rows jsonb;
  page_count integer;
  saved_count integer;
begin
  select * into job from public.processing_jobs where id=p_job_id for update;
  if job.id is null or job.status <> 'processing'
     or p_worker_id is null or p_worker_id not like 'modal-ocr:%'
     or job.worker_id is distinct from p_worker_id
     or job.lease_until is null or job.lease_until <= now() then
    raise exception 'processing_lease_lost';
  end if;

  select * into document from public.documents
  where id=job.document_id and workspace_id=job.workspace_id for update;
  if document.id is null or document.source_sha256 is null
     or document.source_sha256 is distinct from p_result->>'sha256' then
    raise exception 'source_checksum_mismatch';
  end if;

  if p_result->>'schema' is distinct from 'bankverto-standalone-v1'
     or p_result->>'status' is distinct from 'verified'
     or p_result->'issues' is distinct from '[]'::jsonb
     or jsonb_typeof(source_rows) is distinct from 'array'
     or jsonb_typeof(p_result->'pages') is distinct from 'array'
     or coalesce(financial->>'printed_order','') not in ('ascending','descending')
     or coalesce(financial->>'opening','') !~ '^-?[0-9]{1,16}[.][0-9]{2}$'
     or coalesce(financial->>'closing','') !~ '^-?[0-9]{1,16}[.][0-9]{2}$' then
    raise exception 'invalid_modal_result';
  end if;

  page_count := jsonb_array_length(p_result->'pages');
  if page_count not between 1 and 200 or jsonb_array_length(source_rows) not between 1 and 4000 then
    raise exception 'invalid_modal_result_size';
  end if;

  if exists (
    select 1 from jsonb_array_elements(source_rows) as input(row)
    where jsonb_typeof(row) is distinct from 'object'
       or coalesce(row->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or length(trim(coalesce(row->>'description',''))) not between 1 and 8192
       or coalesce(row->>'direction','') not in ('credit','debit')
       or coalesce(row->>'amount','') !~ '^[0-9]{1,16}[.][0-9]{2}$'
       or coalesce(row->>'balance','') !~ '^-?[0-9]{1,16}[.][0-9]{2}$'
       or coalesce(row->>'page','') !~ '^[1-9][0-9]{0,2}$'
       or jsonb_typeof(row->'source') is distinct from 'object'
  ) then
    raise exception 'invalid_modal_transaction';
  end if;

  if exists (
    with entries as (
      select row, ordinal, (row->>'amount')::numeric as amount,
        (row->>'balance')::numeric as balance,
        (row->>'date')::date as txn_date,
        case when financial->>'printed_order'='descending' then -ordinal else ordinal end as sequence
      from jsonb_array_elements(source_rows) with ordinality as input(row,ordinal)
    ), reconciled as (
      select *, lag(txn_date) over (order by sequence) as previous_date,
        (financial->>'opening')::numeric +
        sum(case when row->>'direction'='credit' then amount else -amount end)
          over (order by sequence rows unbounded preceding) as expected_balance,
        row_number() over (order by sequence desc) as reverse_position
      from entries
    )
    select 1 from reconciled
    where amount <= 0 or amount >= 10000000000000000
       or abs(balance) >= 10000000000000000 or (row->>'page')::integer > page_count
       or expected_balance <> balance or txn_date < previous_date
       or (reverse_position=1 and balance <> (financial->>'closing')::numeric)
  ) then
    raise exception 'modal_balance_reconciliation_failed';
  end if;

  -- Source narration and reconciled financial values are available. Currency
  -- and category require review until the worker supplies source evidence.
  select jsonb_agg(jsonb_build_object(
    'transaction_date',row->>'date','description',row->>'description',
    'merchant_raw',row->>'description','amount',row->>'amount',
    'running_balance',row->>'balance','direction',row->>'direction',
    'currency','XXX','source_page',(row->>'page')::integer,
    'source_row',ordinal,'statement_sequence',ordinal,'confidence',1,
    'extraction_evidence',row->'source','review_required',true,
    'category_review_required',true,'processing_version','bankverto-standalone-v1',
    'extraction_pipeline_version','docling-fast'
  ) order by ordinal) into ledger_rows
  from jsonb_array_elements(source_rows) with ordinality as input(row,ordinal);

  saved_count := public.finalize_document_processing(job.document_id,job.workspace_id,page_count,ledger_rows);
  if saved_count is distinct from jsonb_array_length(ledger_rows) then
    raise exception 'transaction_count_mismatch';
  end if;

  update public.documents set status='completed', password_required=false,
    error_code=null, error_message=null, extracted_at=now(), extraction_engine='opendataloader',
    processing_version='bankverto-standalone-v1', extraction_pipeline_version='docling-fast',
    statement_metadata=jsonb_build_object('balance_reconciliation',financial)
  where id=job.document_id and workspace_id=job.workspace_id;

  update public.processing_jobs set status='completed', stage='completed', progress=100, completed_at=now(),
    error_code=null, error_message=null, input_secret_ciphertext=null, input_secret_nonce=null,
    input_secret_expires_at=null, lease_until=null, worker_id=null
  where id=job.id;

  if exists (select 1 from public.workspaces where id=job.workspace_id and workspace_type='ca') then
    insert into public.ca_reconciliation_items(workspace_id,transaction_id,status,note)
    select workspace_id,id,'open','Currency could not be established from the source'
    from public.transactions where document_id=job.document_id and workspace_id=job.workspace_id;
  end if;

  return saved_count;
end;
$$;

revoke all on function public.finalize_modal_processing_job(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.finalize_modal_processing_job(uuid,text,jsonb) to service_role;
