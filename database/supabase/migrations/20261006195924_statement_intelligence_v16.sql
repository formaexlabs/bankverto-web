-- Statement intelligence v16: source evidence, separated quality and anonymous format coverage.
alter table public.transactions
  add column if not exists source_serial text,
  add column if not exists source_bbox jsonb,
  add column if not exists extraction_evidence jsonb,
  add column if not exists financial_confidence numeric,
  add column if not exists narration_confidence numeric,
  add column if not exists review_fields text[];

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname='transactions_financial_confidence_range'
  ) then
    alter table public.transactions
      add constraint transactions_financial_confidence_range
      check (financial_confidence is null or financial_confidence between 0 and 1);
  end if;
  if not exists (
    select 1 from pg_constraint where conname='transactions_narration_confidence_range'
  ) then
    alter table public.transactions
      add constraint transactions_narration_confidence_range
      check (narration_confidence is null or narration_confidence between 0 and 1);
  end if;
end $$;

create table if not exists public.statement_format_observations (
  id bigint generated always as identity primary key,
  format_hash text,
  bank_code text,
  table_family text,
  engine text,
  status text not null check (status in ('completed','failed','review')),
  page_count integer check (page_count is null or page_count > 0),
  transaction_count integer check (transaction_count is null or transaction_count >= 0),
  quality_metrics jsonb not null default '{}'::jsonb,
  error_code text,
  pipeline_version text not null,
  created_at timestamptz not null default now()
);

alter table public.statement_format_observations enable row level security;
revoke all on public.statement_format_observations from anon, authenticated;

create index if not exists statement_format_observations_format_idx
  on public.statement_format_observations(format_hash, created_at desc);
create index if not exists statement_format_observations_status_idx
  on public.statement_format_observations(status, created_at desc);

drop view if exists public.statement_format_coverage;
create view public.statement_format_coverage
with (security_invoker=true) as
select
  format_hash,
  bank_code,
  table_family,
  engine,
  count(*)::bigint as observed_statements,
  count(*) filter (where status='completed')::bigint as completed_statements,
  count(*) filter (where status='failed')::bigint as failed_statements,
  max(created_at) as last_seen_at,
  avg((quality_metrics->>'financial_confidence')::numeric)
    filter (where quality_metrics ? 'financial_confidence') as avg_financial_confidence
from public.statement_format_observations
group by format_hash,bank_code,table_family,engine;

revoke all on public.statement_format_coverage from anon, authenticated;

create or replace function public.finalize_document_processing(
  p_document_id uuid,
  p_workspace_id uuid,
  p_page_count integer,
  p_rows jsonb
) returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare inserted_count integer;
begin
  if p_page_count is null or p_page_count < 1 then raise exception 'invalid_page_count'; end if;
  if not exists (
    select 1 from public.documents
    where id=p_document_id and workspace_id=p_workspace_id
  ) then raise exception 'document_not_found'; end if;

  perform public.enforce_document_page_quota(p_document_id,p_page_count);
  delete from public.transactions
  where document_id=p_document_id and workspace_id=p_workspace_id;

  insert into public.transactions (
    document_id,workspace_id,transaction_date,value_date,transaction_time,bank_reference,running_balance,statement_sequence,
    merchant_raw,merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,merchant_name_evidence,description,
    amount,currency,direction,category_id,category_source,category_confidence,category_review_required,category_rationale,
    confidence,source_page,source_row,source_serial,source_bbox,extraction_evidence,financial_confidence,narration_confidence,review_fields,
    review_required,transaction_type,transaction_label,payment_rail,identity_type,
    recurring,subscription,duplicate_candidate,ai_confidence,ai_provider,ai_model,processing_version,extraction_pipeline_version
  )
  select
    p_document_id,p_workspace_id,(x->>'transaction_date')::date,nullif(x->>'value_date','')::date,
    nullif(x->>'transaction_time',''),nullif(x->>'bank_reference',''),nullif(x->>'running_balance','')::numeric,
    nullif(x->>'statement_sequence','')::integer,x->>'merchant_raw',x->>'merchant_name',
    nullif(x->>'merchant_name_source',''),nullif(x->>'merchant_name_confidence','')::numeric,
    coalesce((x->>'merchant_name_incomplete')::boolean,false),nullif(x->>'merchant_name_evidence',''),x->>'description',
    (x->>'amount')::numeric,coalesce(x->>'currency','XXX'),
    (case when x->>'direction'='credit' then 'credit' else 'debit' end)::public.transaction_direction,
    nullif(x->>'category_id','')::uuid,nullif(x->>'category_source',''),nullif(x->>'category_confidence','')::numeric,
    coalesce((x->>'category_review_required')::boolean,false),nullif(x->>'category_rationale',''),
    (x->>'confidence')::numeric,nullif(x->>'source_page','')::integer,
    nullif(x->>'source_row','')::integer,nullif(x->>'source_serial',''),
    case when jsonb_typeof(x->'source_bbox')='object' then x->'source_bbox' else null end,
    case when jsonb_typeof(x->'extraction_evidence')='object' then x->'extraction_evidence' else null end,
    nullif(x->>'financial_confidence','')::numeric,nullif(x->>'narration_confidence','')::numeric,
    case when jsonb_typeof(x->'review_fields')='array'
      then array(select jsonb_array_elements_text(x->'review_fields'))
      else '{}'::text[] end,
    coalesce((x->>'review_required')::boolean,false),nullif(x->>'transaction_type',''),
    nullif(x->>'transaction_label',''),nullif(x->>'payment_rail',''),nullif(x->>'identity_type',''),
    coalesce((x->>'recurring')::boolean,false),coalesce((x->>'subscription')::boolean,false),
    coalesce((x->>'duplicate_candidate')::boolean,false),nullif(x->>'ai_confidence','')::numeric,
    nullif(x->>'ai_provider',''),nullif(x->>'ai_model',''),nullif(x->>'processing_version',''),
    nullif(x->>'extraction_pipeline_version','')
  from jsonb_array_elements(p_rows) x;

  get diagnostics inserted_count = row_count;
  update public.documents set page_count=p_page_count
  where id=p_document_id and workspace_id=p_workspace_id;
  return inserted_count;
end;
$function$;
