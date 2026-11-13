create function public.save_modal_ca_transaction_labels(
  p_job_id uuid, p_source_sha256 text, p_labels jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  job public.processing_jobs%rowtype;
  document public.documents%rowtype;
  saved integer;
begin
  if jsonb_typeof(p_labels) is distinct from 'array' then
    raise exception 'invalid_ca_labels';
  end if;
  if jsonb_array_length(p_labels) not between 1 and 10000 then
    raise exception 'invalid_ca_labels';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_labels) as item(label)
    where jsonb_typeof(label) is distinct from 'object'
       or coalesce(label->>'sequence','') !~ '^[1-9][0-9]{0,4}$'
       or coalesce(label->>'cue','') not in
         ('bank_fee','interest','payroll','tax','cash_withdrawal','refund','transfer')
  ) then
    raise exception 'invalid_ca_labels';
  end if;
  if (select count(distinct (label->>'sequence')::integer)
      from jsonb_array_elements(p_labels) as item(label)) <> jsonb_array_length(p_labels) then
    raise exception 'invalid_ca_labels';
  end if;

  select * into job from public.processing_jobs where id = p_job_id for update;
  if not found or job.status <> 'completed' or job.completed_at is null then
    return 0;
  end if;

  select * into document from public.documents
  where id = job.document_id and workspace_id = job.workspace_id for update;
  if not found or document.status <> 'completed'
     or document.source_sha256 is null or document.source_sha256 is distinct from p_source_sha256
     or document.extracted_at is distinct from job.completed_at
     or document.processing_version is distinct from 'bankverto-standalone-v1'
     or coalesce(document.statement_metadata->>'review_pending_count', '0') <> '0'
     or not exists (select 1 from public.workspaces where id = job.workspace_id and workspace_type = 'ca')
  then
    return 0;
  end if;

  update public.transactions as t set transaction_label = case item.label->>'cue'
    when 'bank_fee' then 'Bank charges'
    when 'interest' then 'Bank interest'
    when 'payroll' then 'Payroll'
    when 'tax' then 'Tax transaction'
    when 'cash_withdrawal' then 'Cash withdrawal'
    when 'refund' then 'Refund'
    when 'transfer' then 'Bank transfer'
  end,
  ai_provider = 'cloudflare_workers_ai',
  ai_model = '@cf/qwen/qwen3.8-27b'
  from jsonb_array_elements(p_labels) as item(label)
  where t.document_id = document.id and t.workspace_id = document.workspace_id
    and t.statement_sequence = (item.label->>'sequence')::integer
    and t.processing_version = 'bankverto-standalone-v1'
    and t.transaction_label is null;
  get diagnostics saved = row_count;
  return saved;
end;
$$;

revoke all on function public.save_modal_ca_transaction_labels(uuid, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_modal_ca_transaction_labels(uuid, text, jsonb)
  to service_role;

create table public.modal_ca_enrichment_claims (
  job_id uuid primary key references public.processing_jobs(id) on delete cascade
);
alter table public.modal_ca_enrichment_claims enable row level security;
revoke all on public.modal_ca_enrichment_claims from public, anon, authenticated;
grant select, insert on public.modal_ca_enrichment_claims to service_role;

create function public.claim_modal_ca_enrichment(p_document_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  job public.processing_jobs%rowtype;
  document public.documents%rowtype;
  rows jsonb;
begin
  select * into job from public.processing_jobs
    where document_id = p_document_id and status = 'completed'
    order by completed_at desc nulls last, id limit 1 for update;
  if not found or job.completed_at is null then return null; end if;
  select * into document from public.documents
    where id = job.document_id and workspace_id = job.workspace_id for update;
  if not found or document.status <> 'completed'
     or document.source_sha256 is null
     or document.extracted_at is distinct from job.completed_at
     or document.processing_version is distinct from 'bankverto-standalone-v1'
     or coalesce(document.statement_metadata->>'review_pending_count', '0') <> '0'
     or not exists (select 1 from public.workspaces where id = job.workspace_id and workspace_type = 'ca')
  then return null; end if;
  select jsonb_agg(to_jsonb(t) order by t.statement_sequence) into rows from (
    select statement_sequence, coalesce(merchant_raw, description, '') as description
    from public.transactions
    where document_id = document.id and workspace_id = document.workspace_id
      and processing_version = 'bankverto-standalone-v1'
      and transaction_label is null and statement_sequence between 1 and 10000
  ) t;
  if rows is null then return null; end if;
  insert into public.modal_ca_enrichment_claims values (job.id) on conflict do nothing;
  if not found then return null; end if;
  return jsonb_build_object('job_id', job.id, 'source_sha256', document.source_sha256, 'rows', rows);
end;
$$;
revoke all on function public.claim_modal_ca_enrichment(uuid) from public, anon, authenticated;
grant execute on function public.claim_modal_ca_enrichment(uuid) to service_role;
