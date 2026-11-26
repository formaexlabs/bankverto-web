-- Preserve explicit native statement-level balance evidence in the same
-- transaction as the existing fenced ledger finalizer. No historical rewrite.
create function public.finalize_native_statement_with_balances(
  p_job_id uuid, p_worker_id text, p_source_sha256 text, p_format text,
  p_rows jsonb, p_balances jsonb
) returns integer language plpgsql security invoker set search_path='' as $$
declare
  job public.processing_jobs%rowtype;
  saved integer;
  opening text;
  closing text;
  code text;
  net numeric;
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
  select count(distinct r->>'currency'), min(r->>'currency'),
    sum(case when r->>'direction'='credit' then (r->>'amount')::numeric else -(r->>'amount')::numeric end)
  into distinct_currencies, code, net from jsonb_array_elements(p_rows) r;
  if p_balances->>'currency' is not null and (distinct_currencies<>1 or code is distinct from p_balances->>'currency') then
    raise exception 'invalid_native_balance_evidence';
  end if;
  if opening is not null and closing is not null and opening::numeric+net<>closing::numeric then
    raise exception 'invalid_native_balance_evidence';
  end if;
  update public.documents set statement_metadata=(coalesce(statement_metadata,'{}'::jsonb) - array['balance_reconciliation','opening_balance','closing_balance','opening_balance_source','closing_balance_source','opening_balance_check','closing_balance_check','opening_check','closing_check','net_change_check','currency'])
    || jsonb_strip_nulls(jsonb_build_object(
      'verification','native_import','transaction_count',saved,'currency',case when distinct_currencies=1 then code end,
      'opening_balance',opening,'closing_balance',closing,
      'opening_balance_source',case when opening is not null then 'native_statement_label' end,
      'closing_balance_source',case when closing is not null then 'native_statement_label' end,
      'opening_balance_check',case when opening is null then 'unavailable' when closing is null then 'unverifiable' else 'matched' end,
      'closing_balance_check',case when closing is null then 'unavailable' when opening is null then 'unverifiable' else 'matched' end,
      'net_change_check',case when opening is not null and closing is not null then 'matched' else 'unavailable' end))
  where id=job.document_id and workspace_id=job.workspace_id;
  if not found then raise exception 'source_checksum_mismatch'; end if;
  return saved;
end;
$$;
revoke all on function public.finalize_native_statement_with_balances(uuid,text,text,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.finalize_native_statement_with_balances(uuid,text,text,text,jsonb,jsonb) to service_role;

-- Read-only advisory over all recorded rows in one RLS-scoped database
-- snapshot (including native imports larger than the visual 10,000-row limit).
-- This never writes a calculated balance or promotes arithmetic into a
-- source-verification flag, and cannot elevate the caller's access.
create function public.get_statement_balance_advisory(p_document_id uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  doc public.documents%rowtype;
  meta jsonb;
  row_count bigint;
  sequence_count bigint;
  first_sequence integer;
  last_sequence integer;
  anchors bigint;
  code text;
  currencies bigint;
  complete_rows boolean;
  total numeric;
  opening numeric;
  closing numeric;
  source_open text;
  source_close text;
  possible_count bigint;
  result_open numeric;
  result_close numeric;
  other_open numeric;
begin
  if auth.uid() is null then return null; end if;
  select * into doc from public.documents where id=p_document_id and status='completed';
  if not found then return null;end if;
  meta:=coalesce(doc.statement_metadata,'{}'::jsonb);
  if coalesce(meta->>'opening_balance_check',meta->>'opening_check','') in ('ambiguous','mismatch')
     or coalesce(meta->>'closing_balance_check',meta->>'closing_check','') in ('ambiguous','mismatch')
     or coalesce(meta->>'net_change_check','')='mismatch'
     or (case when jsonb_typeof(meta->'review_pending_rows')='array' then jsonb_array_length(meta->'review_pending_rows')>0 else false end)
     or coalesce(meta->>'review_pending_count','0') not in ('0','') then return null;end if;
  source_open:=meta->>'opening_balance';source_close:=meta->>'closing_balance';
  if (source_open is not null and source_open !~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$')
     or (source_close is not null and source_close !~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$') then return null;end if;
  -- Legacy nested reconciled endpoints are already displayed from metadata;
  -- don't derive alternatives from a partially different metadata format.
  if meta->'balance_reconciliation' is not null then return null;end if;
  opening:=source_open::numeric; closing:=source_close::numeric;
  select count(*), count(distinct statement_sequence), min(statement_sequence),max(statement_sequence),
    count(running_balance), min(currency), count(distinct currency),
    bool_and(currency is not null and transaction_date is not null and amount is not null and amount>=0 and direction::text in ('credit','debit')),
    sum(case when direction::text='credit' then amount else -amount end)
  into row_count,sequence_count,first_sequence,last_sequence,anchors,code,currencies,complete_rows,total
  from public.transactions where document_id=doc.id and workspace_id=doc.workspace_id;
  if row_count not between 1 and 100000 or sequence_count<>row_count or first_sequence<>1 or last_sequence<>row_count
     or complete_rows is distinct from true or currencies<>1 or code is null or code !~ '^[A-Z]{3}$' or code='XXX'
     or (meta->>'currency' is not null and meta->>'currency'<>code)
     or (meta->>'transaction_count' is not null and meta->>'transaction_count'<>row_count::text)
     or (anchors=0 and opening is null and closing is null) then return null;end if;

  with ordered as (
    select statement_sequence,transaction_date,running_balance,
      case when direction::text='credit' then amount else -amount end as signed
    from public.transactions where document_id=doc.id and workspace_id=doc.workspace_id
  ), cumulative as (
    select running_balance,transaction_date,
      sum(signed) over(order by statement_sequence rows unbounded preceding) as forward_sum,
      sum(signed) over(order by statement_sequence desc rows unbounded preceding) as reverse_sum,
      lag(transaction_date) over(order by statement_sequence) as forward_date,
      lag(transaction_date) over(order by statement_sequence desc) as reverse_date
    from ordered
  ), checks as (
    select min(running_balance-forward_sum) as f_min,max(running_balance-forward_sum) as f_max,
      min(running_balance-reverse_sum) as r_min,max(running_balance-reverse_sum) as r_max,
      count(*) filter(where forward_date>transaction_date) as f_bad,
      count(*) filter(where reverse_date>transaction_date) as r_bad from cumulative
  ), candidates as (
    select coalesce(opening,closing-total,v.lo) as proposed
    from checks c cross join lateral (values(c.f_min,c.f_max,c.f_bad),(c.r_min,c.r_max,c.r_bad)) v(lo,hi,bad)
    where (anchors=0 or (v.bad=0 and v.lo=v.hi))
      and (anchors=0 or coalesce(opening,closing-total,v.lo)=v.lo)
      and (closing is null or coalesce(opening,closing-total,v.lo)+total=closing)
  )
  select count(*),min(proposed),max(proposed) into possible_count,result_open,other_open from candidates;
  if possible_count=0 or result_open is null or result_open<>other_open then return null;end if;
  result_close:=result_open+total;
  if abs(result_open)>=10000000000000000 or abs(result_close)>=10000000000000000 then return null;end if;
  return jsonb_build_object('opening',result_open::numeric(20,4)::text,'closing',result_close::numeric(20,4)::text,
    'currency',code,'basis',case when anchors=row_count and row_count>1 then 'full_running_balance'
      when anchors>1 then 'partial_running_balance' when anchors=1 then 'single_running_balance' else 'statement_endpoint' end);
end;
$$;
revoke all on function public.get_statement_balance_advisory(uuid) from public,anon,service_role;
grant execute on function public.get_statement_balance_advisory(uuid) to authenticated;
