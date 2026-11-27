-- Preserve the fenced vision finalizer; create the same reconciliation queue native imports use.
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
    'statement_sequence', ordinal, 'extraction_evidence', jsonb_build_object('source_row_index',(item->>'pageRow')::int),
    'transaction_label', item->>'label',
    'ai_provider', case when item->>'label' is not null then 'cloudflare_workers_ai' end,
    'ai_model', null,
    'review_required', (
      not exists(select 1 from public.workspaces w where w.id=job.workspace_id and w.workspace_type='personal')
      or coalesce(item->>'currency',currency_code,'XXX')='XXX'
      or coalesce(p_financial->>'net_change_check','')='mismatch'
      or coalesce(p_financial->>'opening_balance_check','') in ('mismatch','ambiguous')
      or coalesce(p_financial->>'closing_balance_check','') in ('mismatch','ambiguous')
    ), 'category_review_required', true, 'processing_version','bankverto-groq-v1',
    'extraction_pipeline_version','groq-vision-v1'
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
    extracted_at=saved_at,extraction_engine='groq',
    extraction_version=p_financial->>'model',processing_version='bankverto-groq-v1',
    extraction_pipeline_version='groq-vision-v1',
    statement_metadata=jsonb_strip_nulls(jsonb_build_object(
      'verification','model_extracted','currency',currency_code,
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
revoke all on function public.finalize_cloudflare_statement_checkpoints(uuid,text,text,integer,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.finalize_cloudflare_statement_checkpoints(uuid,text,text,integer,jsonb,jsonb) to service_role;


-- Detect recurring debits dynamically, retaining manually classified payments.
-- Match the production char(3) currency column to the RPC text contract.
create or replace function public.get_personal_recurring_insights(p_from date default null,p_to date default null)
returns table(
  merchant_name text,currency text,is_subscription boolean,is_recurring boolean,transaction_count bigint,
  average_amount numeric,min_amount numeric,max_amount numeric,latest_amount numeric,previous_amount numeric,
  latest_date date,previous_date date,interval_days numeric
) language plpgsql stable security definer set search_path=public as $$
declare v_workspace uuid; v_from date; v_to date;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select id into v_workspace from public.workspaces where owner_id=auth.uid() and workspace_type='personal' order by created_at limit 1;
  if v_workspace is null then raise exception 'personal_workspace_required'; end if;
  v_from:=coalesce(p_from,(current_date-interval '18 months')::date);
  v_to:=coalesce(p_to,current_date);
  if v_from>v_to or v_to-v_from>1096 then raise exception 'invalid_date_range'; end if;
  return query
  with source as (
    select coalesce(nullif(trim(t.merchant_name),''),nullif(trim(t.description),''),nullif(trim(t.merchant_raw),''),'Unknown') as merchant,
      t.currency::text as currency,t.subscription,t.recurring,t.amount,t.transaction_date,t.statement_sequence,t.id
    from public.transactions t
    where t.workspace_id=v_workspace and t.direction='debit' and t.amount>0
      and t.transaction_date between v_from and v_to
      and coalesce(t.transaction_type,'') not in ('transfer','cash_withdrawal','cash_deposit','refund')
      and not exists(select 1 from public.transaction_links l where l.debit_id=t.id and l.kind in ('transfer','card_settlement'))
  ), cadence as (
    select s.*,lag(s.transaction_date) over (partition by s.merchant,s.currency order by s.transaction_date,s.id) previous_day,
      lag(s.amount) over (partition by s.merchant,s.currency order by s.transaction_date,s.id) preceding_amount
    from source s
  ), grouped as (
    select s.merchant,s.currency,bool_or(s.subscription) subscription,(bool_or(s.recurring) or coalesce(bool_or(s.merchant<>'Unknown' and (s.transaction_date-s.previous_day between 25 and 35 or s.transaction_date-s.previous_day between 355 and 375) and abs(s.amount-s.preceding_amount)<=greatest(s.amount,s.preceding_amount)*0.20),false)) recurring,count(*) tx_count,
      avg(s.amount) avg_amount,min(s.amount) min_amount,max(s.amount) max_amount,
      array_agg(s.amount order by s.transaction_date desc,s.statement_sequence desc nulls last,s.id desc) amounts,
      array_agg(s.transaction_date order by s.transaction_date desc,s.statement_sequence desc nulls last,s.id desc) dates
    from cadence s group by s.merchant,s.currency
  )
  select g.merchant,g.currency,g.subscription,g.recurring,g.tx_count,round(g.avg_amount,2),g.min_amount,g.max_amount,
    g.amounts[1],case when array_length(g.amounts,1)>=2 then g.amounts[2] end,
    g.dates[1],case when array_length(g.dates,1)>=2 then g.dates[2] end,
    case when array_length(g.dates,1)>=2 then round(((g.dates[1]-g.dates[array_length(g.dates,1)])::numeric)/(array_length(g.dates,1)-1),1) end
  from grouped g where g.subscription or g.recurring order by g.dates[1] desc,g.merchant;
end; $$;
revoke all on function public.get_personal_recurring_insights(date,date) from public,anon;
grant execute on function public.get_personal_recurring_insights(date,date) to authenticated;

-- Backfill missing reconciliation work for previously completed CA documents.
insert into public.ca_reconciliation_items(workspace_id,transaction_id,status,note)
select t.workspace_id,t.id,
  case when m.transaction_id is not null then 'matched' else 'open' end,
  'Review imported transaction classification'
from public.transactions t join public.workspaces w on w.id=t.workspace_id
join public.documents d on d.id=t.document_id
left join public.ca_invoice_matches m on m.transaction_id=t.id and m.workspace_id=t.workspace_id
where w.workspace_type='ca' and d.status='completed'
on conflict(workspace_id,transaction_id) do nothing;

-- Synchronize within the same transaction as the authorized invoice match RPC.
create function public.sync_ca_invoice_reconciliation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if TG_OP='INSERT' then
    insert into public.ca_reconciliation_items(workspace_id,transaction_id,status,note,resolved_by,resolved_at)
    values(new.workspace_id,new.transaction_id,'matched','Invoice match confirmed',new.matched_by,now())
    on conflict(workspace_id,transaction_id) do update set
      status='matched',note=excluded.note,resolved_by=excluded.resolved_by,resolved_at=excluded.resolved_at;
    return new;
  end if;
  update public.ca_reconciliation_items set status='open',note='Invoice match removed',
    resolved_by=null,resolved_at=null
    where workspace_id=old.workspace_id and transaction_id=old.transaction_id and status='matched'
      and exists(select 1 from public.transactions where id=old.transaction_id);
  return old;
end;
$$;
revoke all on function public.sync_ca_invoice_reconciliation() from public,anon,authenticated;
create trigger sync_ca_invoice_reconciliation after insert or delete on public.ca_invoice_matches
for each row execute function public.sync_ca_invoice_reconciliation();

-- Dedicated, statement- and client-scoped accounting export. SECURITY INVOKER
-- preserves transaction, document, invoice and allocation RLS.
create function public.export_tally_statement_snapshot(p_document_id uuid,p_client_id uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare v_workspace uuid; result jsonb;
begin
  select d.workspace_id into v_workspace
  from public.documents d join public.client_documents cd on cd.document_id=d.id
  join public.ca_clients c on c.id=cd.client_id and c.workspace_id=d.workspace_id
  where d.id=p_document_id and d.status='completed' and c.id=p_client_id
    and coalesce(d.statement_metadata->>'review_pending_count','0')='0';
  if (select auth.uid()) is null or v_workspace is null
    or public.is_ca_workspace_manager(v_workspace) is distinct from true
    or public.has_plan_feature(auth.uid(),v_workspace,'tally_compatible_exports') is distinct from true then
    raise exception 'export_access_denied';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',t.id,'transaction_date',t.transaction_date,'amount',t.amount::text,
    'direction',t.direction,'currency',t.currency,'merchant_raw',t.merchant_raw,'merchant_name',t.merchant_name,
    'ledger_account',l.ledger_account,'review_required',t.review_required,
    'category_review_required',t.category_review_required,'merchant_name_incomplete',t.merchant_name_incomplete,
    'bank_reference',t.bank_reference,'payment_rail',t.payment_rail,
    'invoice_number',i.invoice_number,'invoice_counterparty',i.counterparty,
    'splits',coalesce((select jsonb_agg(jsonb_build_object('label',a.label,'amount',a.amount::text,'ledger_account',a.ledger_account) order by a.position)
      from public.transaction_allocations a where a.transaction_id=t.id and a.workspace_id=v_workspace),'[]'::jsonb)
  ) order by t.statement_sequence nulls last,t.id),'[]'::jsonb) into result
  from (select * from public.transactions where document_id=p_document_id and workspace_id=v_workspace
    order by statement_sequence nulls last,id limit 25001) t
  left join public.ca_ledger_mappings l on l.workspace_id=t.workspace_id and l.category_id=t.category_id
  left join public.ca_invoice_matches m on m.transaction_id=t.id and m.workspace_id=t.workspace_id
  left join public.ca_invoices i on i.id=m.invoice_id and i.workspace_id=v_workspace and i.client_id=p_client_id;
  if jsonb_array_length(result)>25000 then raise exception 'export_row_limit'; end if;
  return result;
end;
$$;
revoke all on function public.export_tally_statement_snapshot(uuid,uuid) from public,anon;
grant execute on function public.export_tally_statement_snapshot(uuid,uuid) to authenticated;

-- Confirm only unresolved fields on model-extracted rows.
CREATE FUNCTION public.complete_ai_statement_review_row(p_document_id uuid,p_sequence integer,p_date text,p_direction text,p_description text,p_amount text,p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d public.documents%rowtype; v_candidate jsonb; v_pending jsonb; v_fields jsonb;
 p_workspace_id uuid; p_rows jsonb; v_transaction uuid; v_all jsonb; r jsonb;
 v_previous jsonb; v_ok boolean; v_any boolean:=false; orientation integer;
 v_remaining integer; v_flags jsonb; v_review jsonb;
BEGIN
 SELECT * INTO d FROM public.documents WHERE id=p_document_id FOR UPDATE;
 IF auth.uid() IS NULL OR d.id IS NULL OR NOT(public.can_manage_financial_workspace(d.workspace_id)
  OR(d.uploaded_by=auth.uid() AND public.can_access_ca_document(d.id)))
 THEN RAISE EXCEPTION 'statement_review_access_denied'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(d.workspace_id::text,915));
 v_review:=public.get_document_review_state(d.id);
 IF v_review IS NULL OR v_review->>'signed_at' IS NOT NULL OR coalesce((v_review->>'period_locked')::boolean,true)
 THEN RAISE EXCEPTION 'document_review_locked'; END IF;
 IF d.status::text<>'completed' OR d.statement_metadata->>'verification' IS DISTINCT FROM 'model_extracted' OR p_reason IS NULL OR length(trim(p_reason)) NOT BETWEEN 10 AND 500
 THEN RAISE EXCEPTION 'source_confirmation_required'; END IF;
 SELECT value INTO v_candidate FROM jsonb_array_elements(coalesce(d.statement_metadata->'review_pending_rows','[]'::jsonb))
  WHERE (value->>'statement_sequence')::integer=p_sequence;
 IF v_candidate IS NULL THEN RAISE EXCEPTION 'review_row_already_completed'; END IF;
 v_fields:=v_candidate->'review_pending_fields';
 IF (v_fields ? 'transaction_date' AND (p_date IS NULL OR p_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'))
 OR (NOT(v_fields ? 'transaction_date') AND p_date IS NOT NULL AND p_date IS DISTINCT FROM v_candidate->>'transaction_date')
 OR (v_fields ? 'direction' AND coalesce(p_direction,'') NOT IN ('debit','credit'))
 OR (NOT(v_fields ? 'direction') AND p_direction IS NOT NULL AND p_direction IS DISTINCT FROM v_candidate->>'direction')
 OR (v_fields ? 'description' AND (p_description IS NULL OR length(trim(p_description)) NOT BETWEEN 1 AND 1500))
 OR (NOT(v_fields ? 'description') AND p_description IS NOT NULL)
 OR (v_fields ? 'amount' AND (p_amount IS NULL OR p_amount !~ '^[0-9]{1,16}([.][0-9]{1,4})?$'))
 OR (NOT(v_fields ? 'amount') AND p_amount IS NOT NULL)
 OR v_fields ? 'column_roles'
 THEN RAISE EXCEPTION 'source_confirmation_required'; END IF;
 IF p_date IS NOT NULL AND (p_date::date<'1800-01-01'::date OR p_date::date>'2200-12-31'::date)
 THEN RAISE EXCEPTION 'source_confirmation_required'; END IF;
 v_candidate:=v_candidate||jsonb_build_object('transaction_date',coalesce(v_candidate->>'transaction_date',p_date),
  'direction',coalesce(v_candidate->>'direction',p_direction),
  'description',coalesce(v_candidate->>'description',trim(p_description)),
  'merchant_raw',coalesce(v_candidate->>'description',trim(p_description)),
  'amount',coalesce(v_candidate->>'amount',p_amount));
 v_candidate:=jsonb_set(v_candidate,'{extraction_evidence,manual_completion}',jsonb_build_object(
  'fields',v_fields,'actor_id',auth.uid(),'completed_at',now(),'reason',trim(p_reason)));
 v_candidate:=jsonb_set(v_candidate,'{extraction_evidence,missing_fields}','[]'::jsonb);
 v_candidate:=v_candidate||jsonb_build_object('review_fields','[]'::jsonb,'review_required',true,'category_review_required',true);
 v_candidate:=v_candidate-'review_pending_fields';
 SELECT coalesce(jsonb_agg(value ORDER BY (value->>'statement_sequence')::int),'[]'::jsonb) INTO v_pending FROM jsonb_array_elements(d.statement_metadata->'review_pending_rows')
 WHERE (value->>'statement_sequence')::integer<>p_sequence;
 -- Model-extracted balances are advisory; completing a photographed source row
 -- is not conditional on balancing any other rows.
 p_workspace_id:=d.workspace_id;p_rows:=jsonb_build_array(v_candidate);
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
  from jsonb_array_elements(p_rows) x RETURNING id INTO v_transaction;

 v_remaining:=jsonb_array_length(v_pending);
 UPDATE public.documents SET statement_metadata=jsonb_set(jsonb_set(jsonb_set(statement_metadata,'{review_pending_rows}',v_pending),'{review_pending_count}',to_jsonb(v_remaining)),'{verified_row_count}',to_jsonb((SELECT count(*) FROM public.transactions WHERE document_id=d.id)))
  WHERE id=d.id;
 IF v_remaining=0 THEN UPDATE public.statement_source_cleanup SET not_before=now(),reason='completed' WHERE document_id=d.id;END IF;
 INSERT INTO public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
  VALUES(d.workspace_id,auth.uid(),'statement.source_fields_completed','transaction',v_transaction,
   jsonb_build_object('source_sequence',p_sequence,'fields',v_fields,'reason',trim(p_reason)));
 IF EXISTS(SELECT 1 FROM public.workspaces WHERE id=d.workspace_id AND workspace_type='ca') THEN
  INSERT INTO public.ca_reconciliation_items(workspace_id,transaction_id,status,note)
  VALUES(d.workspace_id,v_transaction,'open','Review imported transaction classification')
  ON CONFLICT(workspace_id,transaction_id) DO NOTHING;
 END IF;
 RETURN v_transaction;
END;$$;
REVOKE ALL ON FUNCTION public.complete_ai_statement_review_row(uuid,integer,text,text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.complete_ai_statement_review_row(uuid,integer,text,text,text,text,text) TO authenticated;

