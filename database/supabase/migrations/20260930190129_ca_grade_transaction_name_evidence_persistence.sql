ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS merchant_name_evidence text;

CREATE OR REPLACE FUNCTION public.finalize_document_processing(
  p_document_id uuid,
  p_workspace_id uuid,
  p_page_count integer,
  p_rows jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
    confidence,source_page,source_row,review_required,transaction_type,transaction_label,payment_rail,identity_type,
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
    nullif(x->>'source_row','')::integer,coalesce((x->>'review_required')::boolean,false),nullif(x->>'transaction_type',''),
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

REVOKE ALL ON FUNCTION public.finalize_document_processing(uuid,uuid,integer,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_document_processing(uuid,uuid,integer,jsonb)
  TO service_role;
