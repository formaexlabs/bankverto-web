alter table public.transactions
  add column if not exists merchant_name_source text,
  add column if not exists merchant_name_confidence numeric(5,4),
  add column if not exists merchant_name_incomplete boolean not null default false;

alter table public.transactions drop constraint if exists transactions_merchant_name_source_check;
alter table public.transactions add constraint transactions_merchant_name_source_check
  check (merchant_name_source is null or merchant_name_source in ('statement_evidence','source_fragment','document_evidence','merchant_memory','manual'));

alter table public.transactions drop constraint if exists transactions_merchant_name_confidence_check;
alter table public.transactions add constraint transactions_merchant_name_confidence_check
  check (merchant_name_confidence is null or merchant_name_confidence between 0 and 1);

create or replace function public.finalize_document_processing(p_document_id uuid, p_workspace_id uuid, p_page_count integer, p_rows jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare inserted_count integer;
begin
  if p_page_count is null or p_page_count < 1 then raise exception 'invalid_page_count'; end if;
  if not exists (select 1 from public.documents where id=p_document_id and workspace_id=p_workspace_id) then raise exception 'document_not_found'; end if;
  perform public.enforce_document_page_quota(p_document_id,p_page_count);
  delete from public.transactions where document_id=p_document_id and workspace_id=p_workspace_id;
  insert into public.transactions (
    document_id,workspace_id,transaction_date,value_date,transaction_time,bank_reference,running_balance,statement_sequence,
    merchant_raw,merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,description,
    amount,currency,direction,category_id,confidence,source_page,source_row,review_required,transaction_type,
    transaction_label,payment_rail,identity_type,recurring,subscription,duplicate_candidate,ai_confidence,ai_provider,ai_model
  ) select p_document_id,p_workspace_id,(x->>'transaction_date')::date,nullif(x->>'value_date','')::date,
    nullif(x->>'transaction_time',''),nullif(x->>'bank_reference',''),nullif(x->>'running_balance','')::numeric,
    nullif(x->>'statement_sequence','')::integer,x->>'merchant_raw',x->>'merchant_name',
    nullif(x->>'merchant_name_source',''),nullif(x->>'merchant_name_confidence','')::numeric,
    coalesce((x->>'merchant_name_incomplete')::boolean,false),x->>'description',
    (x->>'amount')::numeric,coalesce(x->>'currency','INR'),
    (case when x->>'direction'='credit' then 'credit' else 'debit' end)::public.transaction_direction,
    nullif(x->>'category_id','')::uuid,(x->>'confidence')::numeric,nullif(x->>'source_page','')::integer,
    nullif(x->>'source_row','')::integer,coalesce((x->>'review_required')::boolean,false),nullif(x->>'transaction_type',''),
    nullif(x->>'transaction_label',''),nullif(x->>'payment_rail',''),nullif(x->>'identity_type',''),
    coalesce((x->>'recurring')::boolean,false),coalesce((x->>'subscription')::boolean,false),
    coalesce((x->>'duplicate_candidate')::boolean,false),nullif(x->>'ai_confidence','')::numeric,
    nullif(x->>'ai_provider',''),nullif(x->>'ai_model','') from jsonb_array_elements(p_rows) x;
  get diagnostics inserted_count = row_count;
  update public.documents set page_count=p_page_count where id=p_document_id and workspace_id=p_workspace_id;
  return inserted_count;
end; $$;
