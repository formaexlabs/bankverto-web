-- Store optional native statement balances as source evidence only.
-- Do not reconcile or gate transaction persistence on arithmetic. No historical rewrite.
create or replace function public.finalize_native_statement_with_balances(
  p_job_id uuid, p_worker_id text, p_source_sha256 text, p_format text,
  p_rows jsonb, p_balances jsonb
) returns integer language plpgsql security invoker set search_path='' as $$
declare
  job public.processing_jobs%rowtype;
  saved integer;
  opening text;
  closing text;
  code text;
  distinct_currencies integer;
begin
  if jsonb_typeof(p_balances) is distinct from 'object' or octet_length(p_balances::text)>512 then
    raise exception 'invalid_native_balance_evidence';
  end if;
  if exists(select 1 from jsonb_object_keys(p_balances) k where k not in ('currency','opening_balance','closing_balance'))
     or (p_balances ? 'currency' and jsonb_typeof(p_balances->'currency') not in ('string','null'))
     or (p_balances ? 'opening_balance' and jsonb_typeof(p_balances->'opening_balance') not in ('string','null'))
     or (p_balances ? 'closing_balance' and jsonb_typeof(p_balances->'closing_balance') not in ('string','null')) then
    raise exception 'invalid_native_balance_evidence';
  end if;
  opening:=p_balances->>'opening_balance'; closing:=p_balances->>'closing_balance';
  code:=p_balances->>'currency';
  if (opening is not null and opening !~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$')
     or (closing is not null and closing !~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$')
     or (code is not null and code !~ '^[A-Z]{3}$')
     or ((opening is not null or closing is not null) and (code is null or code='XXX' or p_format not in ('ofx','camt053','mt940'))) then
    raise exception 'invalid_native_balance_evidence';
  end if;
  -- The existing finalizer checks the lease, source hash, type, locks and all
  -- ledger rows. Its writes roll back if anything in this wrapper fails.
  select * into job from public.processing_jobs where id=p_job_id for update;
  saved:=public.finalize_native_statement(p_job_id,p_worker_id,p_source_sha256,p_format,p_rows);
  select count(distinct r->>'currency'), min(r->>'currency')
  into distinct_currencies, code from jsonb_array_elements(p_rows) r;
  if p_balances->>'currency' is not null and (distinct_currencies<>1 or code is distinct from p_balances->>'currency') then
    raise exception 'invalid_native_balance_evidence';
  end if;
  update public.documents set statement_metadata=(coalesce(statement_metadata,'{}'::jsonb) - array['balance_reconciliation','opening_balance','closing_balance','opening_balance_source','closing_balance_source','opening_balance_check','closing_balance_check','opening_check','closing_check','net_change_check','currency'])
    || jsonb_strip_nulls(jsonb_build_object(
      'verification','native_import','transaction_count',saved,'currency',case when distinct_currencies=1 then code end,
      'opening_balance',opening,'closing_balance',closing,
      'opening_balance_source',case when opening is not null then 'native_statement_label' end,
      'closing_balance_source',case when closing is not null then 'native_statement_label' end,
      'opening_balance_check',case when opening is null then 'unavailable' else 'unverifiable' end,
      'closing_balance_check',case when closing is null then 'unavailable' else 'unverifiable' end,
      'net_change_check','unavailable'))
  where id=job.document_id and workspace_id=job.workspace_id;
  if not found then raise exception 'source_checksum_mismatch'; end if;
  return saved;
end;
$$;
revoke all on function public.finalize_native_statement_with_balances(uuid,text,text,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.finalize_native_statement_with_balances(uuid,text,text,text,jsonb,jsonb) to service_role;

