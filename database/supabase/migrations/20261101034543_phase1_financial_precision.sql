-- Phase 1: exact numeric(20,4) source values, validated before finalization.
BEGIN;
ALTER TABLE public.transactions ALTER COLUMN running_balance TYPE numeric(20,4);

CREATE OR REPLACE FUNCTION public.finalize_processing_job(p_job_id uuid, p_worker_id text, p_page_count integer, p_rows jsonb, p_metadata jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare j public.processing_jobs%rowtype; v_count integer;
  v_row jsonb; v_field text; v_value text;
begin
  select * into j from public.processing_jobs where id=p_job_id for update;
  if j.id is null or j.status<>'processing'
     or j.worker_id is distinct from p_worker_id
     or j.lease_until<=now() or j.lease_until is null
  then raise exception 'processing_lease_lost'; end if;

  if p_rows is null or jsonb_typeof(p_rows)<>'array'
     or jsonb_array_length(p_rows)=0 or jsonb_array_length(p_rows)>100000
  then raise exception 'invalid_transaction_rows'; end if;

  -- Same canonical string/precision contract as processing financial.py.
  -- Validate syntax before casts so malformed input has one stable error code.
  for v_row in select value from jsonb_array_elements(p_rows) loop
    if jsonb_typeof(v_row) is distinct from 'object'
       or coalesce(v_row->>'direction','') not in ('debit','credit')
       or not (coalesce(v_row->>'currency','') = any(array['ADP','AED','AFA','AFN','ALK','ALL','AMD','ANG','AOA','AOK','AON','AOR','ARA','ARL','ARM','ARP','ARS','ATS','AUD','AWG','AZM','AZN','BAD','BAM','BAN','BBD','BDT','BEC','BEF','BEL','BGL','BGM','BGN','BGO','BHD','BIF','BMD','BND','BOB','BOL','BOP','BOV','BRB','BRC','BRE','BRL','BRN','BRR','BRZ','BSD','BTN','BUK','BWP','BYB','BYN','BYR','BZD','CAD','CDF','CHE','CHF','CHW','CLE','CLF','CLP','CNH','CNX','CNY','COP','COU','CRC','CSD','CSK','CUC','CUP','CVE','CYP','CZK','DDM','DEM','DJF','DKK','DOP','DZD','ECS','ECV','EEK','EGP','ERN','ESA','ESB','ESP','ETB','EUR','FIM','FJD','FKP','FRF','GBP','GEK','GEL','GHC','GHS','GIP','GMD','GNF','GNS','GQE','GRD','GTQ','GWE','GWP','GYD','HKD','HNL','HRD','HRK','HTG','HUF','IDR','IEP','ILP','ILR','ILS','INR','IQD','IRR','ISJ','ISK','ITL','JMD','JOD','JPY','KES','KGS','KHR','KMF','KPW','KRH','KRO','KRW','KWD','KYD','KZT','LAK','LBP','LKR','LRD','LSL','LTL','LTT','LUC','LUF','LUL','LVL','LVR','LYD','MAD','MAF','MCF','MDC','MDL','MGA','MGF','MKD','MKN','MLF','MMK','MNT','MOP','MRO','MRU','MTL','MTP','MUR','MVP','MVR','MWK','MXN','MXP','MXV','MYR','MZE','MZM','MZN','NAD','NGN','NIC','NIO','NLG','NOK','NPR','NZD','OMR','PAB','PEI','PEN','PES','PGK','PHP','PKR','PLN','PLZ','PTE','PYG','QAR','RHD','ROL','RON','RSD','RUB','RUR','RWF','SAR','SBD','SCR','SDD','SDG','SDP','SEK','SGD','SHP','SIT','SKK','SLE','SLL','SOS','SRD','SRG','SSP','STD','STN','SUR','SVC','SYP','SZL','THB','TJR','TJS','TMM','TMT','TND','TOP','TPE','TRL','TRY','TTD','TWD','TZS','UAH','UAK','UGS','UGX','USD','USN','USS','UYI','UYP','UYU','UYW','UZS','VEB','VED','VEF','VES','VND','VNN','VUV','WST','XAD','XAF','XAG','XAU','XBA','XBB','XBC','XBD','XCD','XCG','XDR','XEU','XFO','XFU','XOF','XPD','XPF','XPT','XRE','XSU','XTS','XUA','XXX','YDD','YER','YUD','YUM','YUN','YUR','ZAL','ZAR','ZMK','ZMW','ZRN','ZRZ','ZWD','ZWG','ZWL','ZWR']::text[]))
    then raise exception 'invalid_financial_fields'; end if;
    foreach v_field in array array['amount','running_balance'] loop
      if v_field='running_balance' and
         (v_row->v_field is null or v_row->v_field='null'::jsonb)
      then continue; end if;
      v_value := v_row->>v_field;
      if jsonb_typeof(v_row->v_field) is distinct from 'string'
         or length(v_value)>22
         or v_value !~ '^-?[0-9]+([.][0-9]{1,4})?$'
         or (v_field='amount' and left(v_value,1)='-')
      then raise exception 'invalid_financial_fields'; end if;
      if abs(v_value::numeric)>=10000000000000000
      then raise exception 'invalid_financial_fields'; end if;
    end loop;
  end loop;

  if exists(
    select 1 from jsonb_array_elements(p_rows) x
    where coalesce(x->>'ai_provider','') <> 'cloudflare_workers_ai'
       or coalesce(x->>'ai_model','') <> '@cf/qwen/qwen3-30b-a3b-fp8'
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

REVOKE ALL ON FUNCTION public.finalize_processing_job(uuid,text,integer,jsonb,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_processing_job(uuid,text,integer,jsonb,jsonb) TO service_role;
COMMIT;
