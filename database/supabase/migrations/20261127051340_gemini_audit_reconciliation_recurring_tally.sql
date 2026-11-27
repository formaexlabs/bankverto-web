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
revoke all on function public.finalize_cloudflare_statement_checkpoints(uuid,text,text,integer,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.finalize_cloudflare_statement_checkpoints(uuid,text,text,integer,jsonb,jsonb) to service_role;


-- Persist a human decision separately from automatically inferred hints.
alter table public.transactions add column if not exists recurring_classification_manual boolean not null default false;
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
      t.currency::text as currency,(case when recurring_classification_manual then coalesce(t.subscription,false) else (coalesce(t.subscription,false) or lower(coalesce(t.transaction_type,''))='subscription' or lower(coalesce(t.transaction_label,'')) ~ '(^|[^a-z])(subscription|auto[ -]?renewal)([^a-z]|$)') end) as subscription,coalesce(t.recurring,false) as recurring,t.amount,t.transaction_date,t.statement_sequence,t.id
    from public.transactions t
    where t.workspace_id=v_workspace and t.direction='debit' and t.amount>0 and (not t.recurring_classification_manual or t.recurring or t.subscription)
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

-- Existing exact matches are preserved as full allocations. Only manager RPCs
-- can mutate allocations; reconciliation is downstream of the extracted ledger.
alter table public.ca_invoice_matches add column allocation_amount numeric(24,4);
update public.ca_invoice_matches m set allocation_amount=t.amount
from public.transactions t where t.id=m.transaction_id;
alter table public.ca_invoice_matches alter column allocation_amount set not null;
alter table public.ca_invoice_matches add constraint ca_invoice_allocation_positive check(allocation_amount>0);
alter table public.ca_invoice_matches drop constraint ca_invoice_matches_pkey;
alter table public.ca_invoice_matches drop constraint ca_invoice_matches_transaction_id_key;
alter table public.ca_invoice_matches add primary key(invoice_id,transaction_id);
create index ca_invoice_allocations_transaction_idx on public.ca_invoice_matches(transaction_id,workspace_id);
comment on table public.ca_invoice_matches is 'Manager-confirmed allocations between invoices and existing bank transactions, not independent payment evidence.';

create function public.get_ca_invoice_payment_candidates(p_workspace uuid,p_invoice uuid,p_offset integer default 0)
returns table(transaction_id uuid,transaction_date date,amount text,available_amount text,invoice_outstanding text,currency text,direction text,counterparty text,document_id uuid)
language plpgsql stable security definer set search_path='' as $$
declare inv public.ca_invoices%rowtype; outstanding numeric;
begin
 if auth.uid() is null or public.is_ca_workspace_manager(p_workspace) is distinct from true then raise exception 'invoice_access_denied'; end if;
 select * into inv from public.ca_invoices where id=p_invoice and workspace_id=p_workspace;
 if not found or p_offset is null or p_offset<0 or p_offset>10000 then raise exception 'invoice_access_denied'; end if;
 select inv.amount-coalesce(sum(m.allocation_amount),0) into outstanding from public.ca_invoice_matches m where m.invoice_id=inv.id;
 if outstanding<=0 then return; end if;
 return query
 select t.id,t.transaction_date,t.amount::text,(t.amount-coalesce(a.allocated,0))::text,outstanding::text,
 t.currency::text,t.direction::text,coalesce(t.merchant_name,t.merchant_raw,t.description,''),t.document_id
 from public.transactions t join public.documents d on d.id=t.document_id and d.workspace_id=p_workspace and d.status='completed'
 left join lateral (select sum(m.allocation_amount) allocated from public.ca_invoice_matches m where m.transaction_id=t.id) a on true
 where t.workspace_id=p_workspace and t.currency::text=inv.currency
 and t.direction::text=case inv.direction when 'receivable' then 'credit' else 'debit' end
 and t.amount>coalesce(a.allocated,0)
 and exists(select 1 from public.client_documents cd where cd.document_id=d.id and cd.client_id=inv.client_id)
 and not exists(select 1 from public.ca_invoice_matches m where m.invoice_id=inv.id and m.transaction_id=t.id)
 order by abs(t.transaction_date-inv.invoice_date),t.transaction_date,t.id offset p_offset limit 50;
end;$$;
revoke all on function public.get_ca_invoice_payment_candidates(uuid,uuid,integer) from public,anon;
grant execute on function public.get_ca_invoice_payment_candidates(uuid,uuid,integer) to authenticated;

create function public.confirm_ca_invoice_allocation(p_workspace uuid,p_invoice uuid,p_transaction uuid,p_amount text)
returns boolean language plpgsql security definer set search_path='' as $$
declare inv public.ca_invoices%rowtype; tx public.transactions%rowtype; allocation numeric; invoice_allocated numeric; transaction_allocated numeric;
begin
 if auth.uid() is null or public.is_ca_workspace_manager(p_workspace) is distinct from true then raise exception 'invoice_access_denied'; end if;
 if p_amount is null or p_amount !~ '^[0-9]{1,16}([.][0-9]{1,4})?$' then raise exception 'invoice_invalid_allocation'; end if;
 allocation:=p_amount::numeric;
 if allocation<=0 then raise exception 'invoice_invalid_allocation'; end if;
 -- Serialize all managers within a practice; then recheck both financial rows.
 perform pg_advisory_xact_lock(hashtextextended(p_workspace::text,1627));
 select * into inv from public.ca_invoices where id=p_invoice and workspace_id=p_workspace for update;
 if not found then raise exception 'invoice_access_denied'; end if;
 select * into tx from public.transactions where id=p_transaction and workspace_id=p_workspace for update;
 if not found or tx.currency::text is distinct from inv.currency
 or tx.direction::text is distinct from (case inv.direction when 'receivable' then 'credit' else 'debit' end)
 or not exists(select 1 from public.client_documents cd join public.documents d on d.id=cd.document_id
  where d.id=tx.document_id and d.workspace_id=p_workspace and d.status='completed' and cd.client_id=inv.client_id)
 or not exists(select 1 from public.ca_clients c where c.id=inv.client_id and c.workspace_id=p_workspace and c.status='active')
 then raise exception 'invoice_match_mismatch'; end if;
 perform public.assert_financial_document_unlocked(tx.document_id);
 if exists(select 1 from public.ca_invoice_matches where invoice_id=p_invoice and transaction_id=p_transaction)
 then raise exception 'invoice_already_matched'; end if;
 select coalesce(sum(allocation_amount),0) into invoice_allocated from public.ca_invoice_matches where invoice_id=p_invoice;
 select coalesce(sum(allocation_amount),0) into transaction_allocated from public.ca_invoice_matches where transaction_id=p_transaction;
 if allocation>inv.amount-invoice_allocated or allocation>tx.amount-transaction_allocated
 then raise exception 'invoice_allocation_exceeds_available'; end if;
 if (select count(*) from public.ca_invoice_matches where invoice_id=p_invoice)>=100
 or (select count(*) from public.ca_invoice_matches where transaction_id=p_transaction)>=100
 then raise exception 'invoice_allocation_limit'; end if;
 insert into public.ca_invoice_matches(invoice_id,workspace_id,transaction_id,matched_by,allocation_amount)
 values(inv.id,p_workspace,tx.id,auth.uid(),allocation);
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 values(p_workspace,auth.uid(),'ca_invoice_allocation_confirmed','ca_invoice',inv.id,jsonb_build_object('transaction_id',tx.id,'amount',allocation::text));
 return true;
end;$$;
revoke all on function public.confirm_ca_invoice_allocation(uuid,uuid,uuid,text) from public,anon;
grant execute on function public.confirm_ca_invoice_allocation(uuid,uuid,uuid,text) to authenticated;

create function public.remove_ca_invoice_allocation(p_workspace uuid,p_invoice uuid,p_transaction uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare tx public.transactions%rowtype; v_amount numeric;
begin
 if auth.uid() is null or public.is_ca_workspace_manager(p_workspace) is distinct from true then raise exception 'invoice_access_denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_workspace::text,1627));
 perform 1 from public.ca_invoices where id=p_invoice and workspace_id=p_workspace for update;
 if not found then raise exception 'invoice_access_denied'; end if;
 select * into tx from public.transactions where id=p_transaction and workspace_id=p_workspace for update;
 if not found then raise exception 'invoice_access_denied'; end if;
 perform public.assert_financial_document_unlocked(tx.document_id);
 delete from public.ca_invoice_matches where invoice_id=p_invoice and workspace_id=p_workspace and transaction_id=p_transaction
 returning allocation_amount into v_amount;
 if not found then return false; end if;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 values(p_workspace,auth.uid(),'ca_invoice_allocation_removed','ca_invoice',p_invoice,jsonb_build_object('transaction_id',p_transaction,'amount',v_amount::text));
 return true;
end;$$;
revoke all on function public.remove_ca_invoice_allocation(uuid,uuid,uuid) from public,anon;
grant execute on function public.remove_ca_invoice_allocation(uuid,uuid,uuid) to authenticated;

-- Legacy exact callers must not be able to bypass the new allocation caps or
-- remove an ambiguous group of payments. Keep the old RPC signatures intact.
create or replace function public.confirm_ca_invoice_match(p_invoice uuid,p_transaction uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare i public.ca_invoices%rowtype; t public.transactions%rowtype;
begin
 select * into i from public.ca_invoices where id=p_invoice;
 if i.id is null or auth.uid() is null or public.is_ca_workspace_manager(i.workspace_id) is distinct from true then raise exception 'invoice_access_denied'; end if;
 select * into t from public.transactions where id=p_transaction and workspace_id=i.workspace_id;
 if t.id is null or t.amount is distinct from i.amount then raise exception 'invoice_match_mismatch'; end if;
 return public.confirm_ca_invoice_allocation(i.workspace_id,i.id,t.id,i.amount::text);
end;$$;
revoke all on function public.confirm_ca_invoice_match(uuid,uuid) from public,anon;
grant execute on function public.confirm_ca_invoice_match(uuid,uuid) to authenticated;

create or replace function public.remove_ca_invoice_match(p_invoice uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare i public.ca_invoices%rowtype; m public.ca_invoice_matches%rowtype;
begin
 select * into i from public.ca_invoices where id=p_invoice;
 if i.id is null or auth.uid() is null or public.is_ca_workspace_manager(i.workspace_id) is distinct from true then raise exception 'invoice_access_denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(i.workspace_id::text,1627));
 if (select count(*) from public.ca_invoice_matches where invoice_id=p_invoice)>1 then raise exception 'use_invoice_allocation_removal'; end if;
 select * into m from public.ca_invoice_matches where invoice_id=p_invoice;
 if not found then return false; end if;
 if m.allocation_amount is distinct from i.amount then raise exception 'use_invoice_allocation_removal'; end if;
 return public.remove_ca_invoice_allocation(i.workspace_id,i.id,m.transaction_id);
end;$$;
revoke all on function public.remove_ca_invoice_match(uuid) from public,anon;
grant execute on function public.remove_ca_invoice_match(uuid) to authenticated;

create function public.get_ca_invoice_register_snapshot(p_workspace uuid,p_client uuid default null)
returns jsonb language plpgsql stable set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or public.is_ca_workspace_manager(p_workspace) is distinct from true then raise exception 'invoice_access_denied'; end if;
 select jsonb_build_object(
 'invoices',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'client_id',i.client_id,'invoice_number',i.invoice_number,
 'counterparty',i.counterparty,'invoice_date',i.invoice_date,'due_date',i.due_date,'amount',i.amount::text,'currency',i.currency,
 'direction',i.direction,'created_at',i.created_at,'outstanding_amount',(i.amount-coalesce((select sum(m.allocation_amount) from public.ca_invoice_matches m where m.invoice_id=i.id),0))::text)
 order by i.created_at desc,i.id) from public.ca_invoices i where i.workspace_id=p_workspace and (p_client is null or i.client_id=p_client)),'[]'::jsonb),
 'matches',coalesce((select jsonb_agg(jsonb_build_object('invoice_id',m.invoice_id,'transaction_id',m.transaction_id,'matched_at',m.matched_at,
 'allocation_amount',m.allocation_amount::text,'transactions',jsonb_build_object('transaction_date',t.transaction_date,'merchant_name',t.merchant_name,
 'description',t.description,'amount',t.amount::text,'currency',t.currency,'direction',t.direction)) order by m.matched_at,m.invoice_id,m.transaction_id)
 from public.ca_invoice_matches m join public.ca_invoices i on i.id=m.invoice_id and i.workspace_id=p_workspace join public.transactions t on t.id=m.transaction_id and t.workspace_id=p_workspace
 where m.workspace_id=p_workspace and (p_client is null or i.client_id=p_client)),'[]'::jsonb)) into result;
 return result;
end;$$;
revoke all on function public.get_ca_invoice_register_snapshot(uuid,uuid) from public,anon;
grant execute on function public.get_ca_invoice_register_snapshot(uuid,uuid) to authenticated;


-- Backfill missing reconciliation work for previously completed CA documents.
insert into public.ca_reconciliation_items(workspace_id,transaction_id,status,note)
select t.workspace_id,t.id,
  case when m.allocated=t.amount then 'matched' else 'open' end,
  'Review imported transaction classification'
from public.transactions t join public.workspaces w on w.id=t.workspace_id
join public.documents d on d.id=t.document_id
left join lateral (select sum(a.allocation_amount) allocated from public.ca_invoice_matches a where a.transaction_id=t.id and a.workspace_id=t.workspace_id) m on true
where w.workspace_type='ca' and d.status='completed'
on conflict(workspace_id,transaction_id) do nothing;

-- Synchronize within the same transaction as the authorized invoice match RPC.
create function public.sync_ca_invoice_reconciliation() returns trigger
language plpgsql security definer set search_path='' as $$
declare transaction_key uuid; workspace_key uuid; transaction_amount numeric; allocated numeric; fully_allocated boolean;
begin
  transaction_key:=case when tg_op='DELETE' then old.transaction_id else new.transaction_id end;
  workspace_key:=case when tg_op='DELETE' then old.workspace_id else new.workspace_id end;
  select amount into transaction_amount from public.transactions where id=transaction_key and workspace_id=workspace_key;
  if not found then return case when tg_op='DELETE' then old else new end; end if;
  select coalesce(sum(allocation_amount),0) into allocated from public.ca_invoice_matches where transaction_id=transaction_key;
  fully_allocated:=allocated=transaction_amount;
  insert into public.ca_reconciliation_items(workspace_id,transaction_id,status,note,resolved_by,resolved_at)
  values(workspace_key,transaction_key,case when fully_allocated then 'matched' else 'open' end,
  case when fully_allocated then 'Invoice allocations confirmed' when allocated>0 then 'Partial invoice allocation' else 'Invoice allocation removed' end,
  case when fully_allocated then auth.uid() end,case when fully_allocated then now() end)
  on conflict(workspace_id,transaction_id) do update set status=excluded.status,note=excluded.note,resolved_by=excluded.resolved_by,resolved_at=excluded.resolved_at;
  return case when tg_op='DELETE' then old else new end;
end;$$;
revoke all on function public.sync_ca_invoice_reconciliation() from public,anon,authenticated;
create trigger sync_ca_invoice_reconciliation after insert or delete on public.ca_invoice_matches
for each row execute function public.sync_ca_invoice_reconciliation();

-- CA rules may resolve a Tally counterpart ledger and voucher type separately
-- from the category. Ambiguous matches must not post an arbitrary ledger.
alter table public.ca_rules add column if not exists ledger_account text check(ledger_account is null or length(trim(ledger_account)) between 1 and 160);
alter table public.ca_rules add column if not exists voucher_type_override text check(voucher_type_override is null or voucher_type_override in ('Payment','Receipt','Contra'));

create function public.apply_ca_rule_to_unreviewed(p_workspace_id uuid,p_rule_id uuid,p_client_id uuid default null)
returns integer language plpgsql security definer set search_path='' as $$
declare r public.ca_rules%rowtype; updated integer; category_kind text;
begin
 if auth.uid() is null or public.is_ca_workspace_manager(p_workspace_id) is distinct from true
    or public.has_plan_feature(auth.uid(),p_workspace_id,'custom_rules') is distinct from true
 then raise exception 'rule_access_denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_workspace_id::text,915));
 select * into r from public.ca_rules where id=p_rule_id and workspace_id=p_workspace_id and enabled for share;
 if r.id is null then raise exception 'rule_unavailable';end if;
 if p_client_id is not null and not exists(select 1 from public.ca_clients where id=p_client_id and workspace_id=p_workspace_id) then
  raise exception 'rule_client_unavailable';end if;
 select kind::text into category_kind from public.categories where id=r.category_id and (workspace_id is null or workspace_id=p_workspace_id);
 with candidates as (
  select t.id from public.transactions t join public.documents d on d.id=t.document_id
  where t.workspace_id=p_workspace_id and t.review_required and d.status='completed'
   and (p_client_id is null or exists(select 1 from public.client_documents cd where cd.document_id=d.id and cd.client_id=p_client_id))
   and not exists(select 1 from public.document_review_signoffs s where s.document_id=d.id and s.reopened_at is null)
   and not exists(select 1 from public.review_periods p where p.workspace_id=p_workspace_id and t.transaction_date between p.period_start and p.period_end and p.reopened_at is null and exists(select 1 from public.client_documents cd where cd.document_id=d.id and cd.client_id=p.client_id))
   and position(lower(trim(r.pattern)) in lower(coalesce(t.merchant_raw,t.description,'')))>0
   and (select count(*) from public.ca_rules x where x.workspace_id=p_workspace_id and x.enabled
      and position(lower(trim(x.pattern)) in lower(coalesce(t.merchant_raw,t.description,'')))>0)=1
   and ((r.merchant_name is not null and coalesce(t.merchant_name_source,'') not in ('manual','merchant_memory')) or
     (category_kind is not null and t.category_source is distinct from 'manual' and (category_kind='transfer' or (category_kind='income' and t.direction='credit') or (category_kind='expense' and t.direction='debit'))))
  order by t.id limit 10000
 )
 update public.transactions t set
  merchant_name=case when r.merchant_name is not null and coalesce(t.merchant_name_source,'') not in ('manual','merchant_memory') then r.merchant_name else t.merchant_name end,
  merchant_name_source=case when r.merchant_name is not null and coalesce(t.merchant_name_source,'') not in ('manual','merchant_memory') then 'workspace_rule' else t.merchant_name_source end,
  merchant_name_confidence=case when r.merchant_name is not null and coalesce(t.merchant_name_source,'') not in ('manual','merchant_memory') then null else t.merchant_name_confidence end,
  merchant_name_incomplete=case when r.merchant_name is not null and coalesce(t.merchant_name_source,'') not in ('manual','merchant_memory') then false else t.merchant_name_incomplete end,
  category_id=case when category_kind is not null and t.category_source is distinct from 'manual' and (category_kind='transfer' or (category_kind='income' and t.direction='credit') or (category_kind='expense' and t.direction='debit')) then r.category_id else t.category_id end,
  category_source=case when category_kind is not null and t.category_source is distinct from 'manual' and (category_kind='transfer' or (category_kind='income' and t.direction='credit') or (category_kind='expense' and t.direction='debit')) then 'workspace_rule' else t.category_source end,
  category_review_required=case when category_kind is not null and t.category_source is distinct from 'manual' and (category_kind='transfer' or (category_kind='income' and t.direction='credit') or (category_kind='expense' and t.direction='debit')) then true else t.category_review_required end,review_required=true
 from candidates c where t.id=c.id;
 get diagnostics updated=row_count;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 values(p_workspace_id,auth.uid(),'ca_rule_applied','ca_rule',p_rule_id,jsonb_build_object('client_id',p_client_id,'updated_count',updated));
 return updated;
end;$$;
revoke all on function public.apply_ca_rule_to_unreviewed(uuid,uuid,uuid) from public,anon;
grant execute on function public.apply_ca_rule_to_unreviewed(uuid,uuid,uuid) to authenticated;

-- Only an explicit human approval of the mapped row resolves its open item;
-- a later review flag reopens only the item resolved by that approval.
create function public.sync_ca_review_reconciliation() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.is_ca_workspace_manager(new.workspace_id) is distinct from true then return new;end if;
 if old.review_required and not new.review_required and not new.category_review_required
   and (exists(select 1 from public.ca_ledger_mappings m where m.workspace_id=new.workspace_id and m.category_id=new.category_id)
    or exists(select 1 from public.ca_client_ledger_mappings m join public.client_documents cd on cd.client_id=m.client_id where m.workspace_id=new.workspace_id and m.category_id=new.category_id and cd.document_id=new.document_id)
    or exists(select 1 from public.ca_transaction_tally_overrides o where o.workspace_id=new.workspace_id and o.transaction_id=new.id)) then
  update public.ca_reconciliation_items set status='matched',note='Reviewed with mapped ledger',resolved_by=auth.uid(),resolved_at=now()
   where workspace_id=new.workspace_id and transaction_id=new.id and status='open';
 elsif not old.review_required and new.review_required then
  update public.ca_reconciliation_items set status='open',note='Classification review reopened',resolved_by=null,resolved_at=null
   where workspace_id=new.workspace_id and transaction_id=new.id and status='matched' and note='Reviewed with mapped ledger';
 end if;
 return new;
end;$$;
revoke all on function public.sync_ca_review_reconciliation() from public,anon,authenticated;
create trigger sync_ca_review_reconciliation after update of review_required on public.transactions
for each row execute function public.sync_ca_review_reconciliation();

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
    'ledger_account',coalesce(o.ledger_account,r.ledger_account,cl.ledger_account,case when exists(select 1 from public.ca_tally_profiles p,jsonb_array_elements(p.ledgers) x where p.client_id=p_client_id and x->>'name'=i.counterparty) then i.counterparty end,l.ledger_account,i.counterparty),'voucher_type_override',coalesce(o.voucher_type_override,r.voucher_type_override),'review_required',t.review_required,
    'category_review_required',t.category_review_required,'merchant_name_incomplete',t.merchant_name_incomplete,
    'bank_reference',t.bank_reference,'payment_rail',t.payment_rail,
    'invoice_number',i.invoice_number,'invoice_counterparty',i.counterparty,
    'bill_allocations',coalesce((select jsonb_agg(jsonb_build_object('invoiceNumber',bi.invoice_number,'ledger',bi.counterparty,'amount',bm.allocation_amount::text) order by bi.invoice_number,bi.id) from public.ca_invoice_matches bm join public.ca_invoices bi on bi.id=bm.invoice_id and bi.workspace_id=v_workspace and bi.client_id=p_client_id where bm.transaction_id=t.id and bm.workspace_id=v_workspace),'[]'::jsonb),
    'splits',coalesce((select jsonb_agg(jsonb_build_object('label',a.label,'amount',a.amount::text,'ledger_account',a.ledger_account) order by a.position)
      from public.transaction_allocations a where a.transaction_id=t.id and a.workspace_id=v_workspace),'[]'::jsonb)
  ) order by t.statement_sequence nulls last,t.id),'[]'::jsonb) into result
  from (select * from public.transactions where document_id=p_document_id and workspace_id=v_workspace
    order by statement_sequence nulls last,id limit 25001) t
  left join public.ca_ledger_mappings l on l.workspace_id=t.workspace_id and l.category_id=t.category_id
  left join public.ca_transaction_tally_overrides o on o.workspace_id=t.workspace_id and o.client_id=p_client_id and o.transaction_id=t.id
  left join public.ca_client_ledger_mappings cl on cl.workspace_id=t.workspace_id and cl.client_id=p_client_id and cl.category_id=t.category_id
  left join lateral (
    select max(cr.ledger_account) ledger_account,max(cr.voucher_type_override) voucher_type_override
    from public.ca_rules cr where cr.workspace_id=t.workspace_id and cr.enabled
      and position(lower(trim(cr.pattern)) in lower(coalesce(t.merchant_raw,t.description,'')))>0
    having count(*)=1
  ) r on true
  left join lateral (select min(bi.invoice_number) invoice_number,min(bi.counterparty) counterparty from public.ca_invoice_matches bm join public.ca_invoices bi on bi.id=bm.invoice_id and bi.workspace_id=v_workspace and bi.client_id=p_client_id where bm.transaction_id=t.id and bm.workspace_id=v_workspace having count(*)=1) i on true;
  if jsonb_array_length(result)>25000 then raise exception 'export_row_limit'; end if;
  return result;
end;
$$;
revoke all on function public.export_tally_statement_snapshot(uuid,uuid) from public,anon;
grant execute on function public.export_tally_statement_snapshot(uuid,uuid) to authenticated;


-- Durable Tally jobs use the existing private export snapshot and leased worker.
-- Never accept voucher rows supplied by a browser: capture the authorized
-- statement, profile and options atomically from server-controlled data.
create function public.prepare_tally_statement_export(p_workspace uuid,p_client uuid,p_document uuid,p_format text,p_company text,p_bank text,p_suspense text,p_allow_unreviewed boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_profile record; v_data jsonb; v_export uuid; v_count integer; v_options jsonb;
begin
 if v_user is null or public.is_ca_workspace_manager(p_workspace) is distinct from true
  or public.has_plan_feature(v_user,p_workspace,'tally_compatible_exports') is distinct from true
  or not exists(select 1 from public.documents d join public.client_documents cd on cd.document_id=d.id
   join public.ca_clients c on c.id=cd.client_id and c.workspace_id=d.workspace_id
   where d.id=p_document and d.workspace_id=p_workspace and d.status='completed' and c.id=p_client and c.status='active' and c.deletion_started_at is null)
 then raise exception 'export_access_denied'; end if;
 if public.consume_api_quota('export') is distinct from true then raise exception 'api_rate_limited'; end if;
 if p_format is null or p_format not in ('tally_xml','tally_xlsx') or p_allow_unreviewed is null
  or coalesce(length(trim(p_company)),0) not between 1 and 160 or coalesce(length(trim(p_bank)),0) not between 1 and 160
  or coalesce(length(trim(p_suspense)),0) not between 1 and 160 or trim(p_suspense)=trim(p_bank)
  or p_company~'[[:cntrl:]]' or p_bank~'[[:cntrl:]]' or p_suspense~'[[:cntrl:]]'
 then raise exception 'invalid_tally_export_options'; end if;
 select * into v_profile from public.ca_tally_profiles where workspace_id=p_workspace and client_id=p_client;
 if v_profile.company is not null and v_profile.company<>trim(p_company) then raise exception 'invalid_tally_export_options'; end if;
 v_options:=jsonb_build_object('company',trim(p_company),'bankLedger',trim(p_bank),'suspenseLedger',trim(p_suspense),
  'allowUnreviewed',p_allow_unreviewed,'ledgers',coalesce(v_profile.ledgers,'[]'::jsonb));
 v_data:=public.export_tally_statement_snapshot(p_document,p_client);
 v_count:=jsonb_array_length(v_data);
 if v_count is null or v_count not between 1 and 25000 then raise exception 'export_row_limit'; end if;
 if octet_length(v_data::text)>50000000 then raise exception 'export_row_limit'; end if;
 insert into public.exports(workspace_id,requested_by,format,status,client_id,row_count,expires_at)
 values(p_workspace,v_user,p_format,'queued',p_client,v_count,now()+interval '7 days') returning id into v_export;
 insert into public.export_snapshot_rows(export_id,ordinal,payload)
 select v_export,ordinal,jsonb_build_object('row',value)||case when ordinal=1 then jsonb_build_object('options',v_options) else '{}'::jsonb end
 from jsonb_array_elements(v_data) with ordinality as r(value,ordinal);
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 values(p_workspace,v_user,'statement.tally_export_queued','document',p_document,jsonb_build_object('format',p_format,'count',v_count,'export_id',v_export));
 return v_export;
end;$$;
revoke all on function public.prepare_tally_statement_export(uuid,uuid,uuid,text,text,text,text,boolean) from public,anon;
grant execute on function public.prepare_tally_statement_export(uuid,uuid,uuid,text,text,text,text,boolean) to authenticated;

-- Preserve the private bucket and its existing MIME types, enabling XML only.
update storage.buckets set allowed_mime_types=case when allowed_mime_types is null then null
 when 'application/xml'=any(allowed_mime_types) then allowed_mime_types else array_append(allowed_mime_types,'application/xml') end
where id='bankverto-exports' and public=false;

create or replace function public.can_download_transaction_export(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.exports e join public.workspaces w on w.id=e.workspace_id
  where e.storage_path=p_path and e.requested_by=auth.uid() and e.status='completed' and e.expires_at>now()
   and (w.owner_id=auth.uid() or public.is_workspace_member(w.id))
   and (e.format not in ('tally_xml','tally_xlsx') or (
    public.is_ca_workspace_manager(e.workspace_id) and public.has_plan_feature(auth.uid(),e.workspace_id,'tally_compatible_exports')
    and exists(select 1 from public.ca_clients c where c.id=e.client_id and c.workspace_id=e.workspace_id and c.status='active' and c.deletion_started_at is null)))
 );
$$;
revoke all on function public.can_download_transaction_export(text) from public,anon;
grant execute on function public.can_download_transaction_export(text) to authenticated;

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


-- Each client has its own exact Tally company and ledger catalogue.
create table public.ca_tally_profiles(
 client_id uuid primary key references public.ca_clients(id) on delete cascade,
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 company text not null check(length(trim(company)) between 1 and 160),
 bank_ledger text not null check(length(trim(bank_ledger)) between 1 and 160),
 suspense_ledger text not null check(length(trim(suspense_ledger)) between 1 and 160),
 ledgers jsonb not null default '[]'::jsonb check(jsonb_typeof(ledgers)='array' and jsonb_array_length(ledgers)<=5000 and octet_length(ledgers::text)<=750000),
 updated_at timestamptz not null default now(),
 check(bank_ledger<>suspense_ledger)
);
alter table public.ca_tally_profiles enable row level security;
revoke all on public.ca_tally_profiles from public,anon,authenticated;
grant select on public.ca_tally_profiles to authenticated;
grant all on public.ca_tally_profiles to service_role;
create policy ca_tally_profile_manager_read on public.ca_tally_profiles for select to authenticated using(public.is_ca_workspace_manager(workspace_id));
create function public.save_ca_tally_profile(p_workspace uuid,p_client uuid,p_company text,p_bank text,p_suspense text,p_ledgers jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.is_ca_workspace_manager(p_workspace) is distinct from true
 or public.has_plan_feature(auth.uid(),p_workspace,'tally_compatible_exports') is distinct from true
 or not exists(select 1 from public.ca_clients where id=p_client and workspace_id=p_workspace)
 then raise exception 'tally_profile_access_denied';end if;
 if p_company is null or p_bank is null or p_suspense is null or p_ledgers is null
 or length(trim(p_company)) not between 1 and 160 or length(trim(p_bank)) not between 1 and 160
 or length(trim(p_suspense)) not between 1 and 160 or lower(trim(p_bank))=lower(trim(p_suspense))
 or jsonb_typeof(p_ledgers)<>'array' or jsonb_array_length(p_ledgers)>5000 or octet_length(p_ledgers::text)>750000
 or exists(select 1 from jsonb_array_elements(p_ledgers) x where jsonb_typeof(x)<>'object'
  or jsonb_typeof(x->'name') is distinct from 'string' or length(trim(x->>'name')) not between 1 and 160
  or (x->>'group' is not null and length(x->>'group')>160))
 or (select count(distinct lower(trim(x->>'name'))) from jsonb_array_elements(p_ledgers) x)<>jsonb_array_length(p_ledgers)
 then raise exception 'invalid_tally_profile';end if;
 if jsonb_array_length(p_ledgers)>0 and (not exists(select 1 from jsonb_array_elements(p_ledgers) x where x->>'name'=trim(p_bank))
 or not exists(select 1 from jsonb_array_elements(p_ledgers) x where x->>'name'=trim(p_suspense)))
 then raise exception 'tally_profile_ledgers_missing';end if;
 insert into public.ca_tally_profiles(client_id,workspace_id,company,bank_ledger,suspense_ledger,ledgers)
 values(p_client,p_workspace,trim(p_company),trim(p_bank),trim(p_suspense),p_ledgers)
 on conflict(client_id) do update set company=excluded.company,bank_ledger=excluded.bank_ledger,suspense_ledger=excluded.suspense_ledger,
 ledgers=excluded.ledgers,updated_at=now();
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 values(p_workspace,auth.uid(),'ca_tally_profile_saved','ca_client',p_client,jsonb_build_object('ledger_count',jsonb_array_length(p_ledgers)));
end;$$;
revoke all on function public.save_ca_tally_profile(uuid,uuid,text,text,text,jsonb) from public,anon;
grant execute on function public.save_ca_tally_profile(uuid,uuid,text,text,text,jsonb) to authenticated;

create table public.ca_client_ledger_mappings(
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 client_id uuid not null references public.ca_clients(id) on delete cascade,
 category_id uuid not null references public.categories(id) on delete cascade,
 ledger_account text not null check(length(trim(ledger_account)) between 1 and 160),
 tax_code text check(tax_code is null or length(tax_code)<=100),
 created_by uuid not null,
 updated_at timestamptz not null default now(),
 unique(client_id,category_id)
);
alter table public.ca_client_ledger_mappings enable row level security;
revoke all on public.ca_client_ledger_mappings from public,anon,authenticated;
grant select,insert,update,delete on public.ca_client_ledger_mappings to authenticated;
grant all on public.ca_client_ledger_mappings to service_role;
create policy ca_client_ledger_manager on public.ca_client_ledger_mappings for all to authenticated
 using(public.is_ca_workspace_manager(workspace_id) and public.has_plan_feature(auth.uid(),workspace_id,'ledger_mapping'))
 with check(public.is_ca_workspace_manager(workspace_id)
 and public.has_plan_feature(auth.uid(),workspace_id,'ledger_mapping')
 and exists(select 1 from public.ca_clients c where c.id=client_id and c.workspace_id=ca_client_ledger_mappings.workspace_id)
 and exists(select 1 from public.categories c where c.id=category_id and (c.workspace_id is null or c.workspace_id=ca_client_ledger_mappings.workspace_id))
 and not exists(select 1 from public.ca_tally_profiles p where p.client_id=ca_client_ledger_mappings.client_id and jsonb_array_length(p.ledgers)>0
 and not exists(select 1 from jsonb_array_elements(p.ledgers) x where x->>'name'=ca_client_ledger_mappings.ledger_account)));

-- A reviewed row can use its own exact client ledger without changing its
-- canonical extracted amount, category, or any other client's export.
create table public.ca_transaction_tally_overrides(
 client_id uuid not null references public.ca_clients(id) on delete cascade,
 transaction_id uuid not null references public.transactions(id) on delete cascade,
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 ledger_account text not null check(length(trim(ledger_account)) between 1 and 160),
 voucher_type_override text check(voucher_type_override is null or voucher_type_override in ('Payment','Receipt','Contra')),
 updated_by uuid not null,updated_at timestamptz not null default now(),
 primary key(client_id,transaction_id)
);
alter table public.ca_transaction_tally_overrides enable row level security;
revoke all on public.ca_transaction_tally_overrides from public,anon,authenticated;
grant select on public.ca_transaction_tally_overrides to authenticated;
grant all on public.ca_transaction_tally_overrides to service_role;
create policy ca_transaction_tally_manager_read on public.ca_transaction_tally_overrides for select to authenticated using(public.is_ca_workspace_manager(workspace_id));
create function public.set_ca_transaction_tally_override(p_workspace uuid,p_client uuid,p_transaction uuid,p_ledger text,p_voucher text default null)
returns void language plpgsql security definer set search_path='' as $$
declare t public.transactions%rowtype;
begin
 if auth.uid() is null or public.is_ca_workspace_manager(p_workspace) is distinct from true
 or public.has_plan_feature(auth.uid(),p_workspace,'ledger_mapping') is distinct from true
 then raise exception 'tally_override_access_denied';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_workspace::text,915));
 select * into t from public.transactions where id=p_transaction and workspace_id=p_workspace for update;
 if t.id is null or not exists(select 1 from public.client_documents cd join public.ca_clients c on c.id=cd.client_id
 where cd.document_id=t.document_id and cd.client_id=p_client and c.workspace_id=p_workspace)
 then raise exception 'tally_override_access_denied';end if;
 perform public.assert_financial_document_unlocked(t.document_id,t.transaction_date);
 if p_ledger is null then
  delete from public.ca_transaction_tally_overrides where client_id=p_client and transaction_id=p_transaction;
 else
  if p_voucher is not null and p_voucher not in ('Payment','Receipt','Contra')
  or p_voucher='Payment' and t.direction<>'debit' or p_voucher='Receipt' and t.direction<>'credit'
  or not exists(select 1 from public.ca_tally_profiles p,jsonb_array_elements(p.ledgers) x
   where p.workspace_id=p_workspace and p.client_id=p_client and x->>'name'=trim(p_ledger) and x->>'name'<>p.bank_ledger)
  then raise exception 'tally_override_invalid_ledger';end if;
  insert into public.ca_transaction_tally_overrides(client_id,transaction_id,workspace_id,ledger_account,voucher_type_override,updated_by)
  values(p_client,p_transaction,p_workspace,trim(p_ledger),p_voucher,auth.uid())
  on conflict(client_id,transaction_id) do update set ledger_account=excluded.ledger_account,voucher_type_override=excluded.voucher_type_override,updated_by=excluded.updated_by,updated_at=now();
 end if;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 values(p_workspace,auth.uid(),'ca_tally_row_mapping_changed','transaction',p_transaction,jsonb_build_object('client_id',p_client,'ledger',p_ledger,'voucher_type',p_voucher));
end;$$;
revoke all on function public.set_ca_transaction_tally_override(uuid,uuid,uuid,text,text) from public,anon;
grant execute on function public.set_ca_transaction_tally_override(uuid,uuid,uuid,text,text) to authenticated;

-- A user can explicitly replay a saved merchant correction against exact
-- historical source matches. Never override independent manual corrections
-- or signed-off periods, and never modify financial facts.
create function public.apply_personal_merchant_memory(p_rule_id uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare r public.merchant_memory%rowtype; ws uuid; category_kind text; updated integer;
begin
 if auth.uid() is null then raise exception 'authentication_required';end if;
 select w.id into ws from public.workspaces w where w.owner_id=auth.uid() and w.workspace_type='personal' order by w.created_at limit 1;
 if ws is null then raise exception 'personal_workspace_required';end if;
 perform pg_advisory_xact_lock(hashtextextended(ws::text,915));
 select * into r from public.merchant_memory where id=p_rule_id and workspace_id=ws for share;
 if r.id is null then raise exception 'merchant_memory_not_found';end if;
 select kind::text into category_kind from public.categories where id=r.category_id and (workspace_id is null or workspace_id=ws);
 with eligible as(
  select t.id from public.transactions t join public.documents d on d.id=t.document_id
  where t.workspace_id=ws and d.status='completed'
   and lower(trim(coalesce(t.merchant_raw,t.merchant_name,'')))=r.merchant_key
   and not exists(select 1 from public.document_review_signoffs s where s.document_id=d.id and s.reopened_at is null)
   and not exists(select 1 from public.review_periods p where p.workspace_id=ws and p.financial_account_id=d.financial_account_id and p.reopened_at is null
    and t.transaction_date between p.period_start and p.period_end)
   and (coalesce(t.merchant_name_source,'')<>'manual' or (t.category_source is distinct from 'manual' and category_kind is not null))
   order by t.id limit 10000
 )
 update public.transactions t set
  merchant_name=case when coalesce(t.merchant_name_source,'')<>'manual' then r.canonical_name else t.merchant_name end,
  merchant_name_source=case when coalesce(t.merchant_name_source,'')<>'manual' then 'merchant_memory' else t.merchant_name_source end,
  merchant_name_confidence=case when coalesce(t.merchant_name_source,'')<>'manual' then null else t.merchant_name_confidence end,
  merchant_name_incomplete=case when coalesce(t.merchant_name_source,'')<>'manual' then false else t.merchant_name_incomplete end,
  category_id=case when t.category_source is distinct from 'manual' and (category_kind='transfer' or (category_kind='expense' and t.direction='debit') or (category_kind='income' and t.direction='credit')) then r.category_id else t.category_id end,
  category_source=case when t.category_source is distinct from 'manual' and (category_kind='transfer' or (category_kind='expense' and t.direction='debit') or (category_kind='income' and t.direction='credit')) then 'merchant_memory' else t.category_source end,
  category_confidence=case when t.category_source is distinct from 'manual' and (category_kind='transfer' or (category_kind='expense' and t.direction='debit') or (category_kind='income' and t.direction='credit')) then null else t.category_confidence end,
  category_review_required=case when t.category_source is distinct from 'manual' and (category_kind='transfer' or (category_kind='expense' and t.direction='debit') or (category_kind='income' and t.direction='credit')) then false else t.category_review_required end
 from eligible e where t.id=e.id;
 get diagnostics updated=row_count;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 values(ws,auth.uid(),'merchant_memory_applied','merchant_memory',p_rule_id,jsonb_build_object('updated_count',updated));
 return updated;
end;$$;
revoke all on function public.apply_personal_merchant_memory(uuid) from public,anon;
grant execute on function public.apply_personal_merchant_memory(uuid) to authenticated;

create function public.set_personal_transaction_recurring(p_transaction uuid,p_recurring boolean,p_subscription boolean)
returns void language plpgsql security definer set search_path='' as $$
declare t public.transactions%rowtype;
begin
 if auth.uid() is null or p_recurring is null or p_subscription is null or (p_subscription and not p_recurring)
 then raise exception 'invalid_recurring_classification';end if;
 select * into t from public.transactions where id=p_transaction for update;
 if t.id is null or t.direction<>'debit' or not exists(select 1 from public.workspaces w where w.id=t.workspace_id and w.owner_id=auth.uid() and w.workspace_type='personal')
 then raise exception 'recurring_access_denied';end if;
 perform public.assert_financial_document_unlocked(t.document_id,t.transaction_date);
 if exists(select 1 from public.transaction_links l where l.debit_id=t.id and l.kind in ('transfer','card_settlement'))
 then raise exception 'recurring_linked_transfer';end if;
 update public.transactions set recurring=p_recurring,subscription=p_subscription,recurring_classification_manual=true where id=t.id;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 values(t.workspace_id,auth.uid(),'recurring_classification_changed','transaction',t.id,jsonb_build_object('recurring',p_recurring,'subscription',p_subscription));
end;$$;
revoke all on function public.set_personal_transaction_recurring(uuid,boolean,boolean) from public,anon;
grant execute on function public.set_personal_transaction_recurring(uuid,boolean,boolean) to authenticated;

-- Manager-only practice status matrix. Amounts remain exact, grouped by
-- currency; a statement with missing source fields is never a Tally candidate.
create function public.get_ca_practice_workflow_status(p_workspace uuid,p_client uuid default null)
returns jsonb language plpgsql stable set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or public.is_ca_workspace_manager(p_workspace) is distinct from true then
  raise exception 'practice_report_access_denied';
 end if;
 with clients as (
  select c.id,c.name,p.company,p.bank_ledger,p.suspense_ledger,p.ledgers
  from public.ca_clients c left join public.ca_tally_profiles p on p.client_id=c.id and p.workspace_id=p_workspace
  where c.workspace_id=p_workspace and c.status='active' and c.deletion_started_at is null and (p_client is null or c.id=p_client)
 ), docs as (
  select c.id client_id,d.id,d.status,
  case when coalesce(d.statement_metadata->>'review_pending_count','0') ~ '^[0-9]{1,5}$'
   then coalesce(d.statement_metadata->>'review_pending_count','0')::integer else 1 end pending
  from clients c join public.client_documents cd on cd.client_id=c.id
  join public.documents d on d.id=cd.document_id and d.workspace_id=p_workspace
 ), rows as (
  select d.client_id,d.id document_id,t.id,t.currency,t.amount,t.transaction_date,t.direction,
  (t.review_required is distinct from false or t.category_review_required is distinct from false or t.merchant_name_incomplete is distinct from false) needs_review,
  q.status reconciliation_status,c.bank_ledger,c.suspense_ledger,c.ledgers,
  coalesce(o.ledger_account,r.ledger_account,cl.ledger_account,
    case when exists(select 1 from jsonb_array_elements(c.ledgers) x where x->>'name'=i.counterparty) then i.counterparty end,
    l.ledger_account,i.counterparty) ledger_account,
  coalesce(o.voucher_type_override,r.voucher_type_override) voucher_override
  from docs d join public.transactions t on t.document_id=d.id and t.workspace_id=p_workspace
  join clients c on c.id=d.client_id
  left join public.ca_reconciliation_items q on q.transaction_id=t.id and q.workspace_id=p_workspace
  left join public.ca_ledger_mappings l on l.workspace_id=t.workspace_id and l.category_id=t.category_id
  left join public.ca_transaction_tally_overrides o on o.workspace_id=t.workspace_id and o.client_id=d.client_id and o.transaction_id=t.id
  left join public.ca_client_ledger_mappings cl on cl.workspace_id=t.workspace_id and cl.client_id=d.client_id and cl.category_id=t.category_id
  left join lateral (
   select max(cr.ledger_account) ledger_account,max(cr.voucher_type_override) voucher_type_override
   from public.ca_rules cr where cr.workspace_id=t.workspace_id and cr.enabled
    and position(lower(trim(cr.pattern)) in lower(coalesce(t.merchant_raw,t.description,'')))>0
   having count(*)=1
  ) r on true
  left join lateral (select min(bi.counterparty) counterparty from public.ca_invoice_matches bm join public.ca_invoices bi on bi.id=bm.invoice_id and bi.workspace_id=p_workspace and bi.client_id=d.client_id where bm.transaction_id=t.id and bm.workspace_id=p_workspace having count(*)=1) i on true
 ), invoice_parts as (
  select m.transaction_id,i.client_id,i.counterparty ledger,sum(m.allocation_amount) amount
  from public.ca_invoice_matches m join public.ca_invoices i on i.id=m.invoice_id and i.workspace_id=p_workspace
  where m.workspace_id=p_workspace group by m.transaction_id,i.client_id,i.counterparty
 ), allocations as (
  select r.*,a.parts,a.total,a.unmapped,(a.invalid or exists(
    select 1 from invoice_parts b where b.transaction_id=r.id and b.client_id=r.client_id
    and (coalesce(r.voucher_override='Contra',false) or (
      exists(select 1 from public.transaction_allocations p where p.transaction_id=r.id and p.workspace_id=p_workspace)
      and b.amount>coalesce((select sum(p.amount) from public.transaction_allocations p
        where p.transaction_id=r.id and p.workspace_id=p_workspace and trim(p.ledger_account)=trim(b.ledger)),0))))) invalid,a.suspense
  from rows r cross join lateral (
   select count(*) parts,sum(x.amount) total,
    bool_or(nullif(trim(x.ledger),'') is null) unmapped,
    bool_or(x.amount is null or x.amount<=0 or x.amount<>round(x.amount,4)
     or coalesce(nullif(trim(x.ledger),''),r.suspense_ledger)=r.bank_ledger
     or not exists(select 1 from jsonb_array_elements(r.ledgers) z where z->>'name'=coalesce(nullif(trim(x.ledger),''),r.suspense_ledger))) invalid,
    coalesce(sum(x.amount) filter(where nullif(trim(x.ledger),'') is null or trim(x.ledger)=r.suspense_ledger),0) suspense
   from (
    select a.amount,a.ledger_account ledger from public.transaction_allocations a
     where a.transaction_id=r.id and a.workspace_id=p_workspace
    union all select b.amount,b.ledger from invoice_parts b where b.transaction_id=r.id and b.client_id=r.client_id
     and not exists(select 1 from public.transaction_allocations a where a.transaction_id=r.id and a.workspace_id=p_workspace)
    union all select r.amount-coalesce(b.allocated,0),r.ledger_account
    from (select sum(i.amount) allocated from invoice_parts i where i.transaction_id=r.id and i.client_id=r.client_id) b
    where r.amount<>coalesce(b.allocated,0) and not exists(
     select 1 from public.transaction_allocations a where a.transaction_id=r.id and a.workspace_id=p_workspace)
   ) x
  ) a
 ), doc_stats as (
  select d.client_id,d.id,d.status,d.pending,count(a.id) rows,
   count(a.id) filter(where a.needs_review) review_count,
   count(a.id) filter(where a.reconciliation_status='open') open_count,
   count(a.id) filter(where a.reconciliation_status='matched') matched_count,
   count(a.id) filter(where a.unmapped or a.invalid) unmapped_count,
   bool_and(a.currency='INR' and a.transaction_date is not null and a.direction in ('credit','debit')
    and not a.needs_review and not a.invalid and not a.unmapped and a.total=a.amount
    and not (coalesce(a.voucher_override='Payment',false) and a.direction<>'debit')
    and not (coalesce(a.voucher_override='Receipt',false) and a.direction<>'credit')) ready
  from docs d left join allocations a on a.client_id=d.client_id and a.document_id=d.id
  group by d.client_id,d.id,d.status,d.pending
 ), client_stats as (
  select c.id,c.name,count(d.id) statements,coalesce(sum(d.review_count+d.pending),0) review_rows,
   coalesce(sum(d.open_count),0) open_reconciliation,coalesce(sum(d.matched_count),0) matched_reconciliation,
   coalesce(sum(d.unmapped_count),0) unmapped_rows,
   count(d.id) filter(where d.status='completed' and d.pending=0 and d.rows between 1 and 25000 and d.ready
    and c.company is not null and c.bank_ledger is not null and jsonb_array_length(c.ledgers)>0) tally_candidates
  from clients c left join doc_stats d on d.client_id=c.id
  group by c.id,c.name,c.company,c.bank_ledger,c.ledgers
 ), suspense_by_currency as (
  select client_id,currency,sum(suspense)::text amount from allocations where suspense>0 group by client_id,currency
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'client_id',c.id,'name',c.name,'statements',c.statements,'review_rows',c.review_rows,
  'open_reconciliation',c.open_reconciliation,'matched_reconciliation',c.matched_reconciliation,
  'unmapped_rows',c.unmapped_rows,'tally_candidates',c.tally_candidates,
  'unmatched_invoices',(select count(*) from public.ca_invoices i where i.workspace_id=p_workspace and i.client_id=c.id
    and i.amount>coalesce((select sum(m.allocation_amount) from public.ca_invoice_matches m where m.invoice_id=i.id and m.workspace_id=p_workspace),0)),
  'suspense_amounts',coalesce((select jsonb_agg(jsonb_build_object('currency',s.currency,'amount',s.amount) order by s.currency)
    from suspense_by_currency s where s.client_id=c.id),'[]'::jsonb)
 ) order by c.name,c.id),'[]'::jsonb) into result from client_stats c;
 return result;
end;$$;
revoke all on function public.get_ca_practice_workflow_status(uuid,uuid) from public,anon;
grant execute on function public.get_ca_practice_workflow_status(uuid,uuid) to authenticated;

-- Estimate the next recently observed subscription cycle, never treating a
-- forecast as a posted transaction. Reuse the same recurring-series grouping
-- and latest-row ordering used by the subscription screen.
create function public.get_personal_subscription_commitments(p_today date)
returns table(merchant_name text,currency text,category_id uuid,estimated_date date,amount text)
language plpgsql stable set search_path='' as $$
declare ws uuid;
begin
 if auth.uid() is null or p_today is null or abs(p_today-current_date)>1 then raise exception 'subscription_commitment_access_denied';end if;
 select w.id into ws from public.workspaces w where w.owner_id=auth.uid() and w.workspace_type='personal' order by w.created_at limit 1;
 if ws is null or public.has_plan_feature(auth.uid(),ws,'subscription_calendar') is distinct from true then return;end if;
 return query
 select r.merchant_name,r.currency,t.category_id,
  r.latest_date+greatest(1,ceil((p_today-r.latest_date)::numeric/round(r.interval_days))::integer)*round(r.interval_days)::integer,
  r.latest_amount::text
 from public.get_personal_recurring_insights((p_today-interval '18 months')::date,p_today) r
 cross join lateral (
  select x.category_id
  from public.transactions x
  where x.workspace_id=ws and x.direction='debit' and x.currency::text=r.currency and x.transaction_date=r.latest_date
   and x.amount=r.latest_amount and coalesce(nullif(trim(x.merchant_name),''),nullif(trim(x.description),''),nullif(trim(x.merchant_raw),''),'Unknown')=r.merchant_name
   and (not x.recurring_classification_manual or x.recurring or x.subscription)
   and coalesce(x.transaction_type,'') not in ('transfer','cash_withdrawal','cash_deposit','refund')
   and not exists(select 1 from public.transaction_links l where l.debit_id=x.id and l.kind in ('transfer','card_settlement'))
  order by x.statement_sequence desc nulls last,x.id desc limit 1
 ) t
 where r.is_subscription and r.merchant_name<>'Unknown' and r.interval_days between 1 and 400
  and p_today-r.latest_date between 0 and 2*round(r.interval_days);
end;$$;
revoke all on function public.get_personal_subscription_commitments(date) from public,anon;
grant execute on function public.get_personal_subscription_commitments(date) to authenticated;

-- Bank-derived reporting, not extraction or a substituted accrual ledger.
create function public.get_ca_bank_activity_report(p_workspace uuid,p_client uuid,p_from date,p_to date)
returns jsonb language plpgsql stable set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or public.is_ca_workspace_manager(p_workspace) is distinct from true
  or public.has_plan_feature(auth.uid(),p_workspace,'advanced_reports') is distinct from true
  or (p_client is not null and not exists(select 1 from public.ca_clients c where c.id=p_client and c.workspace_id=p_workspace and c.status='active' and c.deletion_started_at is null))
 then raise exception 'report_access_denied'; end if;
 if p_from is null or p_to is null or p_from>p_to or p_to-p_from>1830 or p_from<date '1800-01-01' or p_to>date '2200-12-31'
 then raise exception 'invalid_report_period'; end if;
 with posted as (
  select t.transaction_date,t.currency::text currency,t.amount,t.direction::text direction,
   (t.review_required is distinct from false or t.category_review_required is distinct from false or t.merchant_name_incomplete is distinct from false) unreviewed
  from public.transactions t join public.documents d on d.id=t.document_id and d.workspace_id=p_workspace and d.status='completed'
  where t.workspace_id=p_workspace and t.transaction_date between p_from and p_to
  and (p_client is null or exists(select 1 from public.client_documents cd where cd.document_id=d.id and cd.client_id=p_client))
 ), months as (
  select to_char(date_trunc('month',transaction_date),'YYYY-MM') as month_key,currency,count(*) transaction_count,
   coalesce(sum(amount) filter(where direction='credit'),0) inflow,coalesce(sum(amount) filter(where direction='debit'),0) outflow,
   count(*) filter(where unreviewed) review_count from posted group by 1,2
 ), outstanding as (
  select i.currency,i.direction,i.due_date,i.amount-coalesce(a.paid,0) amount
  from public.ca_invoices i left join lateral (
   select sum(m.allocation_amount) paid from public.ca_invoice_matches m join public.transactions t on t.id=m.transaction_id and t.workspace_id=p_workspace
   where m.invoice_id=i.id and m.workspace_id=p_workspace and t.transaction_date<=p_to
  ) a on true where i.workspace_id=p_workspace and i.invoice_date<=p_to and (p_client is null or i.client_id=p_client)
 ), aging as (
  select currency,direction,case when due_date is null then 'No due date'
   when due_date>=p_to then 'Current' when p_to-due_date<=30 then '1–30 days'
   when p_to-due_date<=60 then '31–60 days' when p_to-due_date<=90 then '61–90 days' else '90+ days' end bucket,
   sum(amount) amount,count(*) invoice_count from outstanding where amount>0 group by 1,2,3
 )
 select jsonb_build_object(
  'cashFlow',coalesce((select jsonb_agg(jsonb_build_object('month',month_key,'currency',currency,'inflow',inflow::text,'outflow',outflow::text,
    'net',(inflow-outflow)::text,'transactionCount',transaction_count,'reviewCount',review_count) order by month_key,currency) from months),'[]'::jsonb),
  'invoiceAging',coalesce((select jsonb_agg(jsonb_build_object('currency',currency,'direction',direction,'bucket',bucket,'amount',amount::text,'invoiceCount',invoice_count)
    order by currency,direction,bucket) from aging),'[]'::jsonb)) into result;
 return result;
end;$$;
revoke all on function public.get_ca_bank_activity_report(uuid,uuid,date,date) from public,anon;
grant execute on function public.get_ca_bank_activity_report(uuid,uuid,date,date) to authenticated;

-- Replace the historical review-row acceptance gate without rewriting applied history.
CREATE OR REPLACE FUNCTION public.complete_statement_review_row(p_document_id uuid,p_sequence integer,p_date text,p_direction text,p_confirm_columns boolean,p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d public.documents%rowtype; v_candidate jsonb; v_pending jsonb; v_fields jsonb;
 p_workspace_id uuid; p_rows jsonb; v_transaction uuid;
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
 IF d.status::text<>'completed' OR p_reason IS NULL OR length(trim(p_reason)) NOT BETWEEN 10 AND 500
 THEN RAISE EXCEPTION 'source_confirmation_required'; END IF;
 SELECT value INTO v_candidate FROM jsonb_array_elements(coalesce(d.statement_metadata->'review_pending_rows','[]'::jsonb))
  WHERE (value->>'statement_sequence')::integer=p_sequence;
 IF v_candidate IS NULL THEN RAISE EXCEPTION 'review_row_already_completed'; END IF;
 v_fields:=v_candidate->'review_pending_fields';
 IF (v_fields ? 'transaction_date' AND (p_date IS NULL OR p_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'))
 OR (NOT(v_fields ? 'transaction_date') AND p_date IS NOT NULL AND p_date IS DISTINCT FROM v_candidate->>'transaction_date')
 OR (v_fields ? 'direction' AND coalesce(p_direction,'') NOT IN ('debit','credit'))
 OR (NOT(v_fields ? 'direction') AND p_direction IS NOT NULL AND p_direction IS DISTINCT FROM v_candidate->>'direction')
 OR (v_fields ? 'column_roles' AND p_confirm_columns IS DISTINCT FROM true)
 THEN RAISE EXCEPTION 'source_confirmation_required'; END IF;
 IF p_date IS NOT NULL AND (p_date::date<'1800-01-01'::date OR p_date::date>'2200-12-31'::date)
 THEN RAISE EXCEPTION 'source_confirmation_required'; END IF;
 v_candidate:=v_candidate||jsonb_build_object('transaction_date',coalesce(v_candidate->>'transaction_date',p_date),
  'direction',coalesce(v_candidate->>'direction',p_direction));
 v_candidate:=jsonb_set(v_candidate,'{extraction_evidence,manual_completion}',jsonb_build_object(
  'fields',v_fields,'actor_id',auth.uid(),'completed_at',now(),'reason',trim(p_reason)));
 v_candidate:=jsonb_set(v_candidate,'{extraction_evidence,missing_fields}','[]'::jsonb);
 IF v_fields ? 'column_roles' THEN
  v_candidate:=jsonb_set(v_candidate,'{extraction_evidence,column_resolution,financial_roles_verified}','true'::jsonb);
 END IF;
 SELECT coalesce(jsonb_agg(value),'[]'::jsonb) INTO v_flags FROM jsonb_array_elements_text(coalesce(v_candidate->'review_fields','[]'::jsonb))
  WHERE NOT(v_fields ? value) AND NOT(value='inferred_column' AND v_fields ? 'column_roles')
   AND NOT(value='financial' AND v_candidate->>'currency'<>'XXX');
 v_candidate:=v_candidate||jsonb_build_object('review_fields',v_flags,'financial_confidence',case when v_candidate->>'currency'='XXX' then 0.55 else 0.85 end,
  'review_required',jsonb_array_length(v_flags)>0 OR coalesce((v_candidate->>'category_review_required')::boolean,false)
   OR coalesce((v_candidate->>'merchant_name_incomplete')::boolean,false) OR coalesce((v_candidate->>'ai_confidence')::numeric,0)<0.85);
 v_candidate:=v_candidate-'review_pending_fields';
 SELECT coalesce(jsonb_agg(value),'[]'::jsonb) INTO v_pending FROM jsonb_array_elements(d.statement_metadata->'review_pending_rows')
  WHERE (value->>'statement_sequence')::integer<>p_sequence;
 -- A manager confirmed the source fields directly. Previously a balance
 -- mismatch elsewhere in the document could reject a valid row; accounting
 -- advisories remain separate from this persistence operation.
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
REVOKE ALL ON FUNCTION public.complete_statement_review_row(uuid,integer,text,text,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.complete_statement_review_row(uuid,integer,text,text,boolean,text) TO authenticated;


-- Automatically discover reviewable cross-account pairs from saved rows.
-- This is post-extraction bookkeeping, not financial-field inference. Equal
-- amounts/dates alone never create a link or remove spending from analytics.
create function public.get_personal_transfer_suggestions(p_from date,p_to date)
returns jsonb language plpgsql stable set search_path='' as $$
declare ws uuid; result jsonb;
begin
 if auth.uid() is null then raise exception 'transfer_access_denied'; end if;
 select id into ws from public.workspaces where owner_id=auth.uid() and workspace_type='personal' order by created_at limit 1;
 if ws is null then raise exception 'transfer_access_denied'; end if;
 if p_from is null or p_to is null or p_to<p_from or p_to-p_from>366 then raise exception 'invalid_transfer_period'; end if;
 with rows as (
  select t.id,t.transaction_date,t.currency::text currency,t.amount,t.direction::text direction,t.bank_reference,
   t.transaction_type,a.id account_id,a.name account_name,a.account_type
  from public.transactions t join public.documents d on d.id=t.document_id and d.workspace_id=ws and d.status='completed'
  join public.financial_accounts a on a.id=d.financial_account_id and a.workspace_id=ws
  where t.workspace_id=ws and t.transaction_date between p_from-7 and p_to+7 and t.amount>0 and t.currency<>'XXX'
  and not exists(select 1 from public.transaction_links l where l.workspace_id=ws and (l.debit_id=t.id or l.credit_id=t.id))
 ), pairs as (
  select d.id debit_id,c.id credit_id,d.transaction_date debit_date,c.transaction_date credit_date,d.currency,d.amount,
   d.account_name debit_account,c.account_name credit_account,
   case when d.account_type='credit_card' or c.account_type='credit_card' then 'card_settlement' else 'transfer' end kind,
   (d.bank_reference is not null and length(trim(d.bank_reference))>=8 and d.bank_reference=c.bank_reference) shared_reference,
   (coalesce(d.transaction_type in ('transfer','card_settlement'),false) and coalesce(c.transaction_type in ('transfer','card_settlement'),false)) model_transfer_hint,
   count(*) over(partition by d.id) debit_candidates,count(*) over(partition by c.id) credit_candidates
  from rows d join rows c on d.account_id<>c.account_id and d.currency=c.currency and d.amount=c.amount
   and c.transaction_date between d.transaction_date-7 and d.transaction_date+7
  where d.direction='debit' and c.direction='credit'
 ), candidates as (
  select * from pairs where debit_candidates=1 and credit_candidates=1
   and (shared_reference or model_transfer_hint) and debit_date between p_from and p_to
  order by debit_date desc,debit_id limit 101
 )
 select jsonb_build_object('pairs',coalesce((select jsonb_agg(jsonb_build_object(
  'debitId',debit_id,'creditId',credit_id,'debitDate',debit_date,'creditDate',credit_date,
  'debitAccount',debit_account,'creditAccount',credit_account,'currency',currency,'amount',amount::text,
  'kind',kind,'evidence',case when shared_reference then 'shared_reference' else 'transfer_label' end) order by debit_date desc,debit_id)
  from (select * from candidates limit 100) limited),'[]'::jsonb),'truncated',(select count(*)>100 from candidates)) into result;
 return result;
end;$$;
revoke all on function public.get_personal_transfer_suggestions(date,date) from public,anon;
grant execute on function public.get_personal_transfer_suggestions(date,date) to authenticated;

-- Currency and source direction for Excel's separate exact summary tab; the
-- seven user-facing transaction columns remain unchanged.
CREATE OR REPLACE FUNCTION public.export_statement_transaction_snapshot(p_document_id uuid, p_feature text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare v_workspace uuid; result jsonb;
begin
 select workspace_id into v_workspace from public.documents where id=p_document_id and status='completed';
 if auth.uid() is null or v_workspace is null or p_feature is null or p_feature not in ('csv_export','xlsx_export','json_export')
    or public.has_plan_feature(auth.uid(),v_workspace,p_feature) is distinct from true then
  raise exception 'export_access_denied';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'statement_sequence',t.statement_sequence,'transaction_date',t.transaction_date,
  'transaction_time',t.transaction_time,'transaction_label',t.transaction_label,'manual_description',t.manual_description,
  'merchant_raw',t.merchant_raw,'amount',t.amount::text,'transaction_type',t.transaction_type,
  'currency',t.currency,'direction',t.direction
 ) order by t.transaction_date desc,t.statement_sequence desc nulls last,t.id),'[]'::jsonb) into result
 from (select * from public.transactions where document_id=p_document_id and workspace_id=v_workspace
       order by transaction_date desc,statement_sequence desc nulls last,id limit 25001) t;
 if jsonb_array_length(result)>25000 then raise exception 'export_row_limit'; end if;
 return result;
end; $function$;
REVOKE ALL ON FUNCTION public.export_statement_transaction_snapshot(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.export_statement_transaction_snapshot(uuid,text) TO authenticated,service_role;


-- Generic table AI processing: explicit source-specific receipt. Existing vision and
-- old local-file receipts alone never authorize transmitting spreadsheet cells.
alter table public.document_processing_consents drop constraint document_processing_consents_notice_version_check;
alter table public.document_processing_consents add constraint document_processing_consents_notice_version_check check (notice_version in ('2026-10-10','2026-10-10-cloudflare-1','2026-10-12-layered-2','2026-10-12-upload-action-3','2026-10-15-source-deletion-4','2026-11-21-gemma-vision-5','2026-11-22-groq-vision-6','2026-11-25-unified-semantic-1','2026-11-27-grid-ai-1'));
create or replace function public.prepare_account_consented_statement_upload(
  p_document_id uuid,p_workspace_id uuid,p_filename text,p_mime_type text,p_byte_size bigint,
  p_sha256 text,p_notice_version text,p_client_id uuid,p_request_id uuid,p_semantic_available boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid()); v_result jsonb; v_new boolean; v_grid boolean;
begin
  if v_user is null then raise exception 'authentication_required';end if;
  if p_notice_version is null or p_notice_version='2026-11-25-unified-semantic-1' then raise exception 'processing_notice_required';end if;
  v_grid:=p_mime_type in ('text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-excel');
  if v_grid is distinct from (p_notice_version='2026-11-27-grid-ai-1') then
    raise exception 'processing_notice_required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,20261126));
  v_new:=not exists(select 1 from public.documents where id=p_document_id);
  v_result:=public.prepare_consented_statement_upload(p_document_id,p_workspace_id,p_filename,p_mime_type,p_byte_size,p_sha256,case when v_grid then '2026-11-22-groq-vision-6' else p_notice_version end,p_client_id,p_request_id);
  if v_grid then
    insert into public.document_processing_consents(document_id,user_id,notice_version)
      values(p_document_id,v_user,'2026-11-27-grid-ai-1') on conflict do nothing;
  end if;
  if v_new and p_semantic_available is true and p_notice_version in ('2026-11-22-groq-vision-6','2026-11-27-grid-ai-1')
     and exists(select 1 from public.account_semantic_preferences p where p.user_id=v_user and p.enabled and p.notice_version='2026-11-26-account-semantic-1') then
    insert into public.document_processing_consents(document_id,user_id,notice_version)
      values(p_document_id,v_user,'2026-11-25-unified-semantic-1') on conflict do nothing;
    insert into public.statement_semantic_dispatch(document_id) values(p_document_id) on conflict do nothing;
  end if;
  return v_result;
end;
$$;
revoke all on function public.prepare_account_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.prepare_account_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid,boolean) to authenticated;


-- Drill into exactly the same spending events as the Personal analytics ranking.
-- Refunds keep their source account/date and subtract the original debit category.
create or replace function public.get_personal_spending_drilldown(
 p_account_id uuid,p_from date,p_to date,p_currency text,p_kind text,p_name text,p_page integer
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare ws uuid;result jsonb;page_size constant integer:=50;
begin
 if auth.uid() is null then raise exception 'authentication_required';end if;
 select id into ws from public.workspaces where owner_id=auth.uid() and workspace_type='personal' order by created_at,id limit 1;
 if ws is null then raise exception 'workspace_not_found';end if;
 if p_account_id is not null and not exists(select 1 from public.financial_accounts where id=p_account_id and workspace_id=ws) then raise exception 'account_access_denied';end if;
 if not coalesce(public.has_plan_feature(auth.uid(),ws,'basic_analytics'),false) or not coalesce(public.has_plan_feature(auth.uid(),ws,'advanced_analytics'),false) then raise exception 'analytics_plan_required';end if;
 if p_from>p_to or p_currency is null or p_currency !~ '^[A-Z]{3}$' or p_kind is null or p_kind not in ('merchant','category') or p_name is null or length(p_name) not between 1 and 1500 or p_page is null or p_page not between 1 and 10000 then raise exception 'invalid_drilldown';end if;
 with events as materialized (
   select e.id,e.transaction_date,e.amount,e.currency,s.document_id,
    coalesce(nullif(trim(original.merchant_name),''),original.description,'Unidentified transaction') merchant,
    coalesce(c.name,'Uncategorized') category,
    case when e.amount<0 then 'Refund adjustment' else 'Spending' end event_kind
   from public.personal_spending_events e
   join public.transactions s on s.id=e.id and s.workspace_id=ws
   join public.transactions original on original.id=coalesce((select l.debit_id from public.transaction_links l where l.credit_id=e.id and l.kind='refund'),e.id) and original.workspace_id=ws
   left join public.categories c on c.id=e.category_id
   where e.workspace_id=ws and e.currency=p_currency
     and (p_from is null or e.transaction_date>=p_from) and (p_to is null or e.transaction_date<=p_to)
     and (p_account_id is null or exists(select 1 from public.documents d where d.id=s.document_id and d.workspace_id=ws and d.financial_account_id=p_account_id))
 ), matched as materialized (
   select * from events where case p_kind when 'merchant' then merchant=p_name else category=p_name end
 ), page_rows as (
   select * from matched order by transaction_date desc,id limit page_size offset (p_page-1)*page_size
 )
 select jsonb_build_object('count',(select count(*) from matched),'amount',(select coalesce(sum(amount),0)::text from matched),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('id',id,'date',transaction_date,'amount',amount::text,'merchant',merchant,'category',category,'document_id',document_id,'event_kind',event_kind) order by transaction_date desc,id) from page_rows),'[]'::jsonb))
 into result;
 return result;
end;$$;
revoke all on function public.get_personal_spending_drilldown(uuid,date,date,text,text,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.get_personal_spending_drilldown(uuid,date,date,text,text,text,integer) to authenticated;

-- Same posted-row scope as the monthly CA report. Keep invoker RLS and
-- manager/entitlement gates; never treat a report total as an accrual ledger.
create function public.get_ca_bank_activity_drilldown(
 p_workspace uuid,p_client uuid,p_from date,p_to date,p_month text,p_currency text,p_page integer
) returns jsonb language plpgsql stable set search_path='' as $$
declare result jsonb;page_size constant integer:=50;
begin
 if auth.uid() is null or public.is_ca_workspace_manager(p_workspace) is distinct from true
  or public.has_plan_feature(auth.uid(),p_workspace,'advanced_reports') is distinct from true
  or (p_client is not null and not exists(select 1 from public.ca_clients c where c.id=p_client and c.workspace_id=p_workspace and c.status='active' and c.deletion_started_at is null))
 then raise exception 'report_access_denied';end if;
 if p_from is null or p_to is null or p_from>p_to or p_to-p_from>1830 or p_from<date '1800-01-01' or p_to>date '2200-12-31'
  or p_month is null or p_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or p_currency is null or p_currency !~ '^[A-Z]{3}$'
  or p_page is null or p_page not between 1 and 10000 then raise exception 'invalid_report_period';end if;
 with posted as materialized (
  select t.id,t.document_id,t.transaction_date,t.amount,t.direction::text direction,t.statement_sequence,
   coalesce(nullif(trim(t.merchant_name),''),t.description,'Unidentified transaction') counterparty,
   (t.review_required is distinct from false or t.category_review_required is distinct from false or t.merchant_name_incomplete is distinct from false) unreviewed
  from public.transactions t join public.documents d on d.id=t.document_id and d.workspace_id=p_workspace and d.status='completed'
  where t.workspace_id=p_workspace and t.transaction_date between p_from and p_to
   and to_char(t.transaction_date,'YYYY-MM')=p_month and t.currency::text=p_currency
   and (p_client is null or exists(select 1 from public.client_documents cd where cd.document_id=d.id and cd.client_id=p_client))
 ), page_rows as (
  select * from posted order by transaction_date desc,statement_sequence desc nulls last,id limit page_size offset (p_page-1)*page_size
 )
 select jsonb_build_object(
  'count',(select count(*) from posted),
  'inflow',(select coalesce(sum(amount) filter(where direction='credit'),0)::text from posted),
  'outflow',(select coalesce(sum(amount) filter(where direction='debit'),0)::text from posted),
  'reviewCount',(select count(*) filter(where unreviewed) from posted),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('id',id,'documentId',document_id,'date',transaction_date,'amount',amount::text,'direction',direction,'counterparty',counterparty,'sequence',statement_sequence,'unreviewed',unreviewed) order by transaction_date desc,statement_sequence desc nulls last,id) from page_rows),'[]'::jsonb))
 into result;
 return result;
end;$$;
revoke all on function public.get_ca_bank_activity_drilldown(uuid,uuid,date,date,text,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.get_ca_bank_activity_drilldown(uuid,uuid,date,date,text,text,integer) to authenticated;
