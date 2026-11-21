-- The service accepts printed totals or separate page counts and a complete running-balance chain.
-- The worker and database independently check exact amounts before the quota and ledger write.
create function public.finalize_cloudflare_statement(
  p_job_id uuid,
  p_worker_id text,
  p_source_sha256 text,
  p_page_count integer,
  p_rows jsonb,
  p_financial jsonb
) returns integer
language plpgsql
security invoker
set search_path to ''
as $function$
declare
  job public.processing_jobs%rowtype;
  document public.documents%rowtype;
  saved_at timestamptz := now();
  currency_code text := p_financial->>'currency';
  printed_order text := p_financial->>'printedOrder';
  opening numeric;
  closing numeric;
  total_debit numeric;
  total_credit numeric;
  actual_debit numeric;
  actual_credit numeric;
  page_counts jsonb := p_financial->'pageCounts';
  needs_page_counts boolean;
  ledger_rows jsonb;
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
  if jsonb_array_length(p_rows) not between 1 and 4000
     or coalesce(printed_order,'') not in ('ascending','descending')
     or coalesce(currency_code,'') !~ '^[A-Z]{3}$' or currency_code='XXX'
     or not (p_financial ?& array['opening','closing','credit','debit','creditCount','debitCount'])
     or (p_financial->>'opening' is null and p_financial->>'closing' is null)
     or p_financial->>'opening' !~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$'
     or p_financial->>'closing' !~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$'
     or p_financial->>'credit' !~ '^[0-9]{1,20}([.][0-9]{1,4})?$'
     or p_financial->>'debit' !~ '^[0-9]{1,20}([.][0-9]{1,4})?$'
     or p_financial->>'creditCount' !~ '^[0-9]{1,4}$'
     or p_financial->>'debitCount' !~ '^[0-9]{1,4}$' then
    raise exception 'invalid_cloudflare_financial_evidence';
  end if;

  needs_page_counts := p_financial->>'opening' is null or p_financial->>'closing' is null
    or p_financial->>'debit' is null or p_financial->>'credit' is null
    or p_financial->>'debitCount' is null or p_financial->>'creditCount' is null;
  if needs_page_counts then
    if jsonb_typeof(page_counts) is distinct from 'array' then
      raise exception 'invalid_cloudflare_page_counts';
    end if;
    if jsonb_array_length(page_counts) <> p_page_count or exists (
      select 1 from jsonb_array_elements(page_counts) as counts(value)
      where jsonb_typeof(value) <> 'number' or value::text !~ '^[0-9]{1,3}$' or value::numeric > 250
    ) then raise exception 'invalid_cloudflare_page_counts'; end if;
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_rows) as entries(item)
    where jsonb_typeof(item) is distinct from 'object'
      or coalesce(item->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or jsonb_typeof(item->'description') is distinct from 'string'
      or length(trim(item->>'description')) not between 1 and 1500
      or coalesce(item->>'direction','') not in ('debit','credit')
      or jsonb_typeof(item->'amount') is distinct from 'string'
      or coalesce(item->>'amount','') !~ '^[0-9]{1,16}([.][0-9]{1,4})?$'
      or (item->'balance' is distinct from 'null'::jsonb and
          (jsonb_typeof(item->'balance') is distinct from 'string' or
           coalesce(item->>'balance','') !~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$'))
      or (needs_page_counts and item->>'balance' is null)
      or (item->>'label' is not null and (
        jsonb_typeof(item->'label') is distinct from 'string' or
        length(item->>'label') not between 1 and 80
      ))
      or coalesce(item->>'page','') !~ '^[1-9][0-9]{0,2}$'
      or coalesce(item->>'pageRow','') !~ '^[1-9][0-9]{0,3}$'
  ) then raise exception 'invalid_cloudflare_transaction'; end if;

  opening := (p_financial->>'opening')::numeric;
  closing := (p_financial->>'closing')::numeric;
  total_debit := (p_financial->>'debit')::numeric;
  total_credit := (p_financial->>'credit')::numeric;
  select coalesce(sum((item->>'amount')::numeric) filter (where item->>'direction'='debit'),0),
         coalesce(sum((item->>'amount')::numeric) filter (where item->>'direction'='credit'),0)
    into actual_debit, actual_credit
    from jsonb_array_elements(p_rows) as entries(item);
  opening := coalesce(opening, closing - actual_credit + actual_debit);
  if (opening + actual_credit - actual_debit <> closing)
     or (actual_debit <> total_debit) or (actual_credit <> total_credit)
     or exists (
       select 1 from (values ('debit',(p_financial->>'debitCount')::int),
                             ('credit',(p_financial->>'creditCount')::int)) as target(direction,row_count)
       where target.row_count is not null and target.row_count <> (
         select count(*) from jsonb_array_elements(p_rows) as entries(item)
         where item->>'direction'=target.direction
       )
     ) then raise exception 'cloudflare_statement_totals_mismatch'; end if;

  if needs_page_counts and exists (
    select 1
    from jsonb_array_elements_text(page_counts) with ordinality as counts(value,page)
    left join (
      select (item->>'page')::int as page, count(*) as row_count
      from jsonb_array_elements(p_rows) as entries(item)
      group by 1
    ) measured using (page)
    where counts.value::int <> coalesce(measured.row_count,0)
  ) then raise exception 'cloudflare_statement_page_count_mismatch'; end if;

  if exists (
    with entries as (
      select ordinal, (item->>'date')::date as date, (item->>'amount')::numeric as amount,
        (item->>'balance')::numeric as balance, (item->>'page')::int as page,
        (item->>'pageRow')::int as page_row, item->>'direction' as direction,
        case when printed_order='descending' then -ordinal else ordinal end as chronology
      from jsonb_array_elements(p_rows) with ordinality as source(item,ordinal)
    ), checked as (
      select *, lag(date) over (order by chronology) as previous_date,
        lag(page) over (order by ordinal) as previous_page,
        row_number() over (partition by page order by ordinal) as expected_page_row,
        opening + sum(case when direction='credit' then amount else -amount end)
          over (order by chronology rows unbounded preceding) as expected_balance
      from entries
    )
    select 1 from checked
      where date<previous_date or page<previous_page or page>p_page_count or
        page_row<>expected_page_row or amount<=0 or
        (balance is not null and balance<>expected_balance)
  ) then raise exception 'cloudflare_statement_balance_mismatch'; end if;

  select jsonb_agg(jsonb_build_object(
    'transaction_date', item->>'date', 'description', item->>'description', 'merchant_raw', item->>'description',
    'direction', item->>'direction', 'amount', item->>'amount', 'running_balance', item->>'balance',
    'currency', currency_code, 'source_page', (item->>'page')::int, 'source_row', (item->>'pageRow')::int,
    'statement_sequence', ordinal, 'extraction_evidence', jsonb_build_object('source_row_index',(item->>'pageRow')::int),
    'transaction_label', item->>'label',
    'ai_provider', case when item->>'label' is not null then 'cloudflare_workers_ai' end,
    'ai_model', case when item->>'label' is not null then '@cf/qwen/qwen3.8-27b' end,
    'review_required', true, 'category_review_required', true, 'processing_version','bankverto-cloudflare-v1',
    'extraction_pipeline_version','cloudflare-vision-v1'
  ) order by ordinal) into ledger_rows
  from jsonb_array_elements(p_rows) with ordinality as entries(item,ordinal);

  perform public.assert_financial_document_unlocked(document.id);
  saved_count := public.finalize_document_processing(document.id,job.workspace_id,p_page_count,ledger_rows);
  if saved_count is distinct from jsonb_array_length(p_rows) then
    raise exception 'transaction_count_mismatch';
  end if;

  update public.documents set status='completed',password_required=false,error_code=null,error_message=null,
    extracted_at=saved_at,extraction_engine='cloudflare_workers_ai',
    extraction_version='gemma-4-26b-a4b-it',processing_version='bankverto-cloudflare-v1',
    extraction_pipeline_version='cloudflare-vision-v1',
    statement_metadata=jsonb_build_object('balance_reconciliation',p_financial,'currency',currency_code)
    where id=document.id and workspace_id=job.workspace_id;
  update public.processing_jobs set status='completed',stage='completed',progress=100,completed_at=saved_at,
    error_code=null,error_message=null,input_secret_ciphertext=null,input_secret_nonce=null,
    input_secret_expires_at=null,lease_until=null,worker_id=null
    where id=job.id;
  return saved_count;
end;
$function$;

revoke all on function public.finalize_cloudflare_statement(uuid,text,text,integer,jsonb,jsonb)
  from public, anon, authenticated;
grant execute on function public.finalize_cloudflare_statement(uuid,text,text,integer,jsonb,jsonb) to service_role;
