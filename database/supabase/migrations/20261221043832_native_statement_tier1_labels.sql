-- Native statements (CSV, Excel, OFX, ...) were completed with no merchant name, label or category, so they
-- rendered blank until the async enrichment queue ran. Deterministic and workspace-rule labels are now written
-- by the same transaction that completes the statement.
--
-- This wraps the existing finalizer instead of changing it: the whole call is one transaction, so a reader can
-- never see a completed statement without its deterministic labels, and any failure rolls everything back.
-- Slow optional AI enrichment is unchanged and stays asynchronous. Labels only fill empty fields, never
-- overwrite one, and a category must belong to the statement's workspace (or be a shared default).
create or replace function public.finalize_native_statement_with_labels(
  p_job_id uuid, p_worker_id text, p_source_sha256 text, p_format text,
  p_rows jsonb, p_balances jsonb, p_row_labels jsonb default '[]'::jsonb
) returns integer language plpgsql security invoker set search_path='' as $$
declare
  job public.processing_jobs%rowtype;
  saved integer;
begin
  if jsonb_typeof(p_row_labels) is distinct from 'array' or jsonb_array_length(p_row_labels) > 50000 then
    raise exception 'invalid_native_row_labels';
  end if;
  saved := public.finalize_native_statement_with_balances(p_job_id, p_worker_id, p_source_sha256, p_format, p_rows, p_balances);
  select * into job from public.processing_jobs where id = p_job_id;

  update public.transactions t set
    merchant_name = coalesce(t.merchant_name, nullif(btrim(l.merchant_name), '')),
    merchant_name_source = case when t.merchant_name is null and nullif(btrim(l.merchant_name), '') is not null
                                then l.merchant_name_source else t.merchant_name_source end,
    transaction_label = coalesce(t.transaction_label, nullif(btrim(l.transaction_label), '')),
    payment_rail = coalesce(t.payment_rail, nullif(l.payment_rail, '')),
    category_id = case when t.category_id is null and ok.id is not null then ok.id else t.category_id end,
    category_source = case when t.category_id is null and ok.id is not null then l.category_source else t.category_source end,
    category_confidence = case when t.category_id is null and ok.id is not null then l.category_confidence else t.category_confidence end,
    category_review_required = case when t.category_id is null and ok.id is not null then coalesce(l.category_review_required, true) else t.category_review_required end,
    category_rationale = case when t.category_id is null and ok.id is not null then l.category_rationale else t.category_rationale end
  from jsonb_to_recordset(p_row_labels) as l(
    statement_sequence integer, merchant_name text, merchant_name_source text, transaction_label text, payment_rail text,
    category_id uuid, category_source text, category_confidence numeric, category_review_required boolean, category_rationale text)
  left join public.categories ok on ok.id = l.category_id and (ok.workspace_id = job.workspace_id or ok.workspace_id is null)
  where t.document_id = job.document_id and t.workspace_id = job.workspace_id
    and t.statement_sequence = l.statement_sequence
    and (l.merchant_name_source is null or l.merchant_name_source in ('deterministic', 'workspace_rule', 'merchant_memory'))
    and (l.category_source is null or l.category_source in ('deterministic', 'rule', 'merchant_memory'));
  return saved;
end;
$$;
alter function public.finalize_native_statement_with_labels(uuid, text, text, text, jsonb, jsonb, jsonb) set statement_timeout = '120s';
revoke all on function public.finalize_native_statement_with_labels(uuid, text, text, text, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.finalize_native_statement_with_labels(uuid, text, text, text, jsonb, jsonb, jsonb) to service_role;
