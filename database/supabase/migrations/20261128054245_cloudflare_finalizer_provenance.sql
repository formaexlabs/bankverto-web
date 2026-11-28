-- Identify new Cloudflare checkpoint finalizations with the existing Cloudflare provider and pipeline identifiers.
-- Do not rewrite historical extraction or consent evidence.
CREATE OR REPLACE FUNCTION public.finalize_cloudflare_statement_checkpoints(p_job_id uuid, p_worker_id text, p_source_sha256 text, p_page_count integer, p_rows jsonb, p_financial jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  job public.processing_jobs%rowtype;
  document public.documents%rowtype;
  saved_at timestamptz := now();
  currency_code text := p_financial->>'currency';
  source_unit text := case when p_financial->>'source_unit'='grid_chunk' then 'grid_chunk' else 'page' end;
  ledger_rows jsonb;
  pending_rows jsonb;
  saved_count integer;
begin
  select * into job from public.processing_jobs where id=p_job_id for update;
  if job.id is null or job.status<>'processing' or p_worker_id is null
     or p_worker_id !~ '^cloudflare-vision:[0-9a-f-]{36}$'
     or job.worker_id is distinct from p_worker_id
     or job.lease_until is null or job.lease_until<=clock_timestamp() then
    raise exception 'processing_lease_lost';
  end if;
  select * into document from public.documents
    where id=job.document_id and workspace_id=job.workspace_id for update;
  if document.id is null or document.status<>'processing'
     or p_source_sha256 is null or p_source_sha256 !~ '^[0-9a-f]{64}$'
     or document.source_sha256 is distinct from p_source_sha256 then
    raise exception 'source_checksum_mismatch';
  end if;
  if p_page_count is null or p_page_count not between 1 and 200
     or jsonb_typeof(p_rows) is distinct from 'array'
     or jsonb_typeof(p_financial) is distinct from 'object' then
    raise exception 'invalid_cloudflare_statement';
  end if;
  if jsonb_array_length(p_rows) not between 1 and 10000
     or octet_length(p_rows::text)>25165824
     or coalesce(p_financial->>'model','') !~ '^[a-zA-Z0-9._/-]{1,128}$'
     or (currency_code is not null and currency_code !~ '^[A-Z]{3}$')
     or (p_financial ? 'opening_balance' and jsonb_typeof(p_financial->'opening_balance') not in ('null','string'))
     or (p_financial ? 'closing_balance' and jsonb_typeof(p_financial->'closing_balance') not in ('null','string'))
     or (p_financial->>'opening_balance' is not null and p_financial->>'opening_balance' !~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$')
     or (p_financial->>'closing_balance' is not null and p_financial->>'closing_balance' !~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$')
     or (p_financial->>'opening_balance_source' is not null and p_financial->>'opening_balance_source' not in ('statement_label_model','statement_summary_model'))
     or (p_financial->>'closing_balance_source' is not null and p_financial->>'closing_balance_source' not in ('statement_label_model','statement_summary_model'))
     or (p_financial->>'opening_balance_check' is not null and p_financial->>'opening_balance_check' not in ('matched','mismatch','unverifiable','ambiguous','unavailable'))
     or (p_financial->>'closing_balance_check' is not null and p_financial->>'closing_balance_check' not in ('matched','mismatch','unverifiable','ambiguous','unavailable'))
     or (p_financial->>'net_change_check' is not null and p_financial->>'net_change_check' not in ('matched','mismatch','unavailable')) then
    raise exception 'invalid_cloudflare_statement';
  end if;

  -- The application authenticates each encrypted checkpoint and checks its
  -- exact row digest. Independently require the full ordered manifest here.
  if (select count(*) from public.processing_chunks where job_id=job.id)<>p_page_count
     or (select count(distinct page_start) from public.processing_chunks
          where job_id=job.id and document_id=document.id and workspace_id=job.workspace_id
            and status='completed' and progress=100
            and page_start between 1 and p_page_count
            and page_end=page_start and chunk_index=page_start-1
            and jsonb_typeof(checkpoint)='object'
            and checkpoint->>'version'='gemma-page-v1'
            and length(coalesce(checkpoint->>'nonce',''))=16
            and length(coalesce(checkpoint->>'ciphertext',''))>22
       )<>p_page_count then
    raise exception 'page_checkpoint_incomplete';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_rows) as entries(item)
    where jsonb_typeof(item) is distinct from 'object'
      or (item->'date' is distinct from 'null'::jsonb and coalesce(item->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
      or (item->'description' is distinct from 'null'::jsonb and (jsonb_typeof(item->'description') is distinct from 'string' or length(trim(item->>'description')) not between 1 and 1500))
      or (item->'direction' is distinct from 'null'::jsonb and coalesce(item->>'direction','') not in ('debit','credit'))
      or (item->'amount' is distinct from 'null'::jsonb and (jsonb_typeof(item->'amount') is distinct from 'string' or coalesce(item->>'amount','') !~ '^[0-9]{1,16}([.][0-9]{1,4})?$'))
      or (item->'balance' is distinct from 'null'::jsonb and
          (jsonb_typeof(item->'balance') is distinct from 'string' or
           coalesce(item->>'balance','') !~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$'))
      or (item->>'currency' is not null and (jsonb_typeof(item->'currency') <> 'string' or item->>'currency' !~ '^[A-Z]{3}$'))
      or (item->>'label' is not null and (
        jsonb_typeof(item->'label') is distinct from 'string' or
        length(item->>'label') not between 1 and 80
      ))
      or coalesce(item->>'page','') !~ '^[1-9][0-9]{0,2}$'
      or coalesce(item->>'pageRow','') !~ '^[1-9][0-9]{0,3}$'
  ) then raise exception 'invalid_cloudflare_transaction'; end if;

  if exists (
    with entries as (
      select ordinal, (item->>'page')::int as page, (item->>'pageRow')::int as page_row
      from jsonb_array_elements(p_rows) with ordinality as source(item,ordinal)
    ), checked as (
      select *, lag(page) over (order by ordinal) as previous_page,
        row_number() over (partition by page order by ordinal) as expected_page_row
      from entries
    )
    select 1 from checked
      where page<previous_page or page>p_page_count or page_row<>expected_page_row
  ) then raise exception 'invalid_cloudflare_source_position'; end if;

  with formatted as (select ordinal,jsonb_build_object(
    'transaction_date', item->>'date', 'description', item->>'description', 'merchant_raw', item->>'description',
    'direction', item->>'direction', 'amount', item->>'amount', 'running_balance', item->>'balance',
    'currency', coalesce(item->>'currency',currency_code,'XXX'), 'source_page', (item->>'page')::int, 'source_row', (item->>'pageRow')::int,
    'statement_sequence', ordinal, 'extraction_evidence', jsonb_build_object('source_row_index',(item->>'pageRow')::int,'source_unit',source_unit),
    'transaction_label', item->>'label',
    'ai_provider', case when item->>'label' is not null then 'cloudflare_workers_ai' end,
    'ai_model', null,
    'review_required', (
      not exists(select 1 from public.workspaces w where w.id=job.workspace_id and w.workspace_type='personal')
      or coalesce(item->>'currency',currency_code,'XXX')='XXX'
    ), 'category_review_required', true, 'processing_version','bankverto-cloudflare-v2',
    'extraction_pipeline_version','cloudflare-vision-v2'
  ) as entry, to_jsonb(array_remove(array[
      case when item->>'date' is null then 'transaction_date' end,
      case when item->>'description' is null then 'description' end,
      case when item->>'amount' is null then 'amount' end,
      case when item->>'direction' is null then 'direction' end
    ],null)) as fields
  from jsonb_array_elements(p_rows) with ordinality as entries(item,ordinal))
  select coalesce(jsonb_agg(entry order by ordinal) filter(where fields='[]'::jsonb),'[]'::jsonb),
    coalesce(jsonb_agg(entry||jsonb_build_object('review_required',true,'review_pending_fields',fields,'review_fields',fields) order by ordinal)
      filter(where fields<>'[]'::jsonb),'[]'::jsonb)
  into ledger_rows,pending_rows from formatted;

  perform public.assert_financial_document_unlocked(document.id);
  saved_count := public.finalize_document_processing(document.id,job.workspace_id,p_page_count,ledger_rows);
  if saved_count is distinct from jsonb_array_length(ledger_rows) then
    raise exception 'transaction_count_mismatch';
  end if;

  update public.documents set status='completed',password_required=false,error_code=null,error_message=null,
    extracted_at=saved_at,extraction_engine='cloudflare_workers_ai',
    extraction_version=p_financial->>'model',processing_version='bankverto-cloudflare-v2',
    extraction_pipeline_version='cloudflare-vision-v2',
    statement_metadata=jsonb_strip_nulls(jsonb_build_object(
      'verification','model_extracted','currency',currency_code,'source_unit',source_unit,
      'statement_order',case when p_financial->>'statement_order' in ('asc','desc') then p_financial->>'statement_order' end,
      'opening_balance',p_financial->>'opening_balance',
      'closing_balance',p_financial->>'closing_balance',
      'opening_balance_source',p_financial->>'opening_balance_source',
      'closing_balance_source',p_financial->>'closing_balance_source',
      'opening_balance_check',p_financial->>'opening_balance_check',
      'closing_balance_check',p_financial->>'closing_balance_check',
      'net_change_check',p_financial->>'net_change_check')) ||
      case when jsonb_array_length(pending_rows)>0 then jsonb_build_object(
        'source_row_count',jsonb_array_length(p_rows),'verified_row_count',saved_count,'review_pending_rows',pending_rows,
        'review_pending_count',jsonb_array_length(pending_rows),'review_source_expires_at',now()+interval '7 days') else '{}'::jsonb end
    where id=document.id and workspace_id=job.workspace_id;
  update public.processing_jobs set status='completed',stage='completed',progress=100,completed_at=saved_at,
    error_code=null,error_message=null,input_secret_ciphertext=null,input_secret_nonce=null,
    input_secret_expires_at=null,lease_until=null,worker_id=null
    where id=job.id;
  if exists (select 1 from public.workspaces where id=job.workspace_id and workspace_type='ca') then
    insert into public.ca_reconciliation_items(workspace_id,transaction_id,status,note)
    select workspace_id,id,'open','Review imported transaction classification'
    from public.transactions where document_id=job.document_id and workspace_id=job.workspace_id
    on conflict(workspace_id,transaction_id) do nothing;
  end if;
  return saved_count+jsonb_array_length(pending_rows);
end;
$function$;
