-- Persist merchant-name evidence and require successful NVIDIA gpt-oss-20b
-- enrichment before a processing job may finalize. Definitions are based on
-- the deployed 2026-09-30 functions and preserve service-role-only execution.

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

CREATE OR REPLACE FUNCTION public.finalize_processing_job(
  p_job_id uuid,
  p_worker_id text,
  p_page_count integer,
  p_rows jsonb,
  p_metadata jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare j public.processing_jobs%rowtype; v_count integer;
begin
  select * into j from public.processing_jobs where id=p_job_id for update;
  if j.id is null or j.status<>'processing'
     or j.worker_id is distinct from p_worker_id
     or j.lease_until<=now() or j.lease_until is null
  then raise exception 'processing_lease_lost'; end if;

  if p_rows is null or jsonb_typeof(p_rows)<>'array'
     or jsonb_array_length(p_rows)=0 or jsonb_array_length(p_rows)>100000
  then raise exception 'invalid_transaction_rows'; end if;

  if exists(
    select 1 from jsonb_array_elements(p_rows) x
    where x->>'direction' not in ('debit','credit')
       or x->>'direction' is null
       or x->>'amount' is null
       or x->>'currency' is null
       or x->>'amount' !~ '^[0-9]+([.][0-9]{1,3})?$'
       or x->>'currency' !~ '^[A-Z]{3}$'
  ) then raise exception 'invalid_financial_fields'; end if;

  if exists(
    select 1 from jsonb_array_elements(p_rows) x
    where coalesce(x->>'ai_provider','') <> 'nvidia_nim'
       or coalesce(x->>'ai_model','') <> 'openai/gpt-oss-20b'
       or coalesce(x->>'ai_confidence','') !~ '^(0([.][0-9]+)?|1([.]0+)?)$'
  ) then raise exception 'required_ai_enrichment_missing'; end if;

  perform 1 from public.documents
  where id=j.document_id and workspace_id=j.workspace_id
  for update;

  v_count:=public.finalize_document_processing(
    j.document_id,j.workspace_id,p_page_count,p_rows
  );
  if v_count<>jsonb_array_length(p_rows)
  then raise exception 'transaction_count_mismatch'; end if;

  update public.documents
  set status='completed',password_required=false,error_code=null,error_message=null,
      statement_metadata=coalesce(p_metadata->'statement','{}'::jsonb),
      extraction_engine=p_metadata->>'engine',
      extraction_version=p_metadata->>'extractor_version',
      extraction_pipeline_version=p_metadata->>'pipeline_version',
      processing_version=p_metadata->>'processing_version',
      extracted_at=now()
  where id=j.document_id;

  update public.processing_jobs
  set status='completed',stage='completed',progress=100,completed_at=now(),
      error_code=null,error_message=null,input_secret_ciphertext=null,
      input_secret_nonce=null,input_secret_expires_at=null,lease_until=null,worker_id=null
  where id=j.id;

  if exists(
    select 1 from public.workspaces
    where id=j.workspace_id and workspace_type='ca'
  ) then
    insert into public.ca_reconciliation_items(workspace_id,transaction_id,status,note)
    select workspace_id,id,'open',
      case
        when currency='XXX' then 'Currency could not be established from the source'
        when confidence<=0.5 then 'Source balances do not reconcile; inspect original statement'
        when merchant_name_incomplete then 'Counterparty name is incomplete in source evidence'
        else 'Extraction or classification requires review'
      end
    from public.transactions
    where document_id=j.document_id
      and (review_required or category_review_required or duplicate_candidate);
  end if;

  return v_count;
end;
$function$;

REVOKE ALL ON FUNCTION public.finalize_processing_job(uuid,text,integer,jsonb,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_processing_job(uuid,text,integer,jsonb,jsonb)
  TO service_role;
