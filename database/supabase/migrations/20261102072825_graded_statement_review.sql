BEGIN;
-- Unknown dates/directions stay in private document metadata, never canonical
-- transactions. A separate RPC prevents older servers from dropping draft rows.
ALTER TABLE public.statement_source_cleanup ADD COLUMN not_before timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.statement_source_cleanup DROP CONSTRAINT statement_source_cleanup_reason_check;
ALTER TABLE public.statement_source_cleanup ADD CONSTRAINT statement_source_cleanup_reason_check
 CHECK(reason IN ('completed','recovery_expired','review_pending'));
CREATE INDEX statement_source_cleanup_not_before_idx ON public.statement_source_cleanup(not_before,document_id);

CREATE FUNCTION public.finalize_processing_job_with_review(p_job_id uuid,p_worker_id text,p_page_count integer,p_rows jsonb,p_metadata jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j public.processing_jobs%rowtype; pending jsonb; r jsonb; fields jsonb;
 v_count integer; v_total integer; v_field text; v_value text;
BEGIN
 SELECT * INTO j FROM public.processing_jobs WHERE id=p_job_id FOR UPDATE;
 IF j.id IS NULL OR j.status::text<>'processing' OR j.worker_id IS DISTINCT FROM p_worker_id OR j.lease_until IS NULL OR j.lease_until<=now()
 THEN RAISE EXCEPTION 'processing_lease_lost'; END IF;
 pending:=p_metadata->'statement'->'review_pending_rows';
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_typeof(pending) IS DISTINCT FROM 'array'
 THEN RAISE EXCEPTION 'invalid_review_rows'; END IF;
 v_total:=jsonb_array_length(p_rows)+jsonb_array_length(pending);
 IF v_total NOT BETWEEN 1 AND 100000 OR jsonb_array_length(pending)=0
 OR (p_metadata->'statement'->>'source_row_count')::integer IS DISTINCT FROM v_total
 OR p_metadata->'statement'->'ai_enrichment'->>'status' IS DISTINCT FROM 'completed'
 THEN RAISE EXCEPTION 'invalid_review_rows'; END IF;
 -- Every source row is accounted for exactly once, including review-only rows.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_rows||pending) x
   WHERE coalesce(x->>'statement_sequence','') !~ '^[0-9]{1,6}$')
 THEN RAISE EXCEPTION 'invalid_review_rows'; END IF;
 IF (SELECT count(DISTINCT (x->>'statement_sequence')::integer) FROM jsonb_array_elements(p_rows||pending) x)<>v_total
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_rows||pending) x WHERE (x->>'statement_sequence')::integer NOT BETWEEN 1 AND v_total)
 THEN RAISE EXCEPTION 'source_row_coverage_conflict'; END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(pending) LOOP
  fields:=r->'review_pending_fields';
  IF jsonb_typeof(fields) IS DISTINCT FROM 'array' OR jsonb_array_length(fields)=0
  OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(fields) x WHERE x NOT IN ('transaction_date','direction','column_roles'))
  OR r->>'document_id' IS DISTINCT FROM j.document_id::text OR r->>'workspace_id' IS DISTINCT FROM j.workspace_id::text
  OR (fields ? 'transaction_date') IS DISTINCT FROM (r->>'transaction_date' IS NULL)
  OR (fields ? 'direction') IS DISTINCT FROM (r->>'direction' IS NULL)
  OR (fields ? 'column_roles' AND r->'extraction_evidence'->'column_resolution'->>'financial_roles_verified' IS DISTINCT FROM 'false')
  OR (r->>'direction' IS NOT NULL AND r->>'direction' NOT IN ('debit','credit'))
  OR not (coalesce(r->>'currency','') = any(array['ADP','AED','AFA','AFN','ALK','ALL','AMD','ANG','AOA','AOK','AON','AOR','ARA','ARL','ARM','ARP','ARS','ATS','AUD','AWG','AZM','AZN','BAD','BAM','BAN','BBD','BDT','BEC','BEF','BEL','BGL','BGM','BGN','BGO','BHD','BIF','BMD','BND','BOB','BOL','BOP','BOV','BRB','BRC','BRE','BRL','BRN','BRR','BRZ','BSD','BTN','BUK','BWP','BYB','BYN','BYR','BZD','CAD','CDF','CHE','CHF','CHW','CLE','CLF','CLP','CNH','CNX','CNY','COP','COU','CRC','CSD','CSK','CUC','CUP','CVE','CYP','CZK','DDM','DEM','DJF','DKK','DOP','DZD','ECS','ECV','EEK','EGP','ERN','ESA','ESB','ESP','ETB','EUR','FIM','FJD','FKP','FRF','GBP','GEK','GEL','GHC','GHS','GIP','GMD','GNF','GNS','GQE','GRD','GTQ','GWE','GWP','GYD','HKD','HNL','HRD','HRK','HTG','HUF','IDR','IEP','ILP','ILR','ILS','INR','IQD','IRR','ISJ','ISK','ITL','JMD','JOD','JPY','KES','KGS','KHR','KMF','KPW','KRH','KRO','KRW','KWD','KYD','KZT','LAK','LBP','LKR','LRD','LSL','LTL','LTT','LUC','LUF','LUL','LVL','LVR','LYD','MAD','MAF','MCF','MDC','MDL','MGA','MGF','MKD','MKN','MLF','MMK','MNT','MOP','MRO','MRU','MTL','MTP','MUR','MVP','MVR','MWK','MXN','MXP','MXV','MYR','MZE','MZM','MZN','NAD','NGN','NIC','NIO','NLG','NOK','NPR','NZD','OMR','PAB','PEI','PEN','PES','PGK','PHP','PKR','PLN','PLZ','PTE','PYG','QAR','RHD','ROL','RON','RSD','RUB','RUR','RWF','SAR','SBD','SCR','SDD','SDG','SDP','SEK','SGD','SHP','SIT','SKK','SLE','SLL','SOS','SRD','SRG','SSP','STD','STN','SUR','SVC','SYP','SZL','THB','TJR','TJS','TMM','TMT','TND','TOP','TPE','TRL','TRY','TTD','TWD','TZS','UAH','UAK','UGS','UGX','USD','USN','USS','UYI','UYP','UYU','UYW','UZS','VEB','VED','VEF','VES','VND','VNN','VUV','WST','XAD','XAF','XAG','XAU','XBA','XBB','XBC','XBD','XCD','XCG','XDR','XEU','XFO','XFU','XOF','XPD','XPF','XPT','XRE','XSU','XTS','XUA','XXX','YDD','YER','YUD','YUM','YUN','YUR','ZAL','ZAR','ZMK','ZMW','ZRN','ZRZ','ZWD','ZWG','ZWL','ZWR']::text[]))
  OR coalesce(r->>'description','')='' OR r->'review_required' IS DISTINCT FROM 'true'::jsonb
  THEN RAISE EXCEPTION 'invalid_review_rows'; END IF;
  IF r->>'transaction_date' IS NOT NULL THEN PERFORM (r->>'transaction_date')::date; END IF;
  FOREACH v_field IN ARRAY ARRAY['amount','running_balance'] LOOP
   IF v_field='running_balance' AND r->>v_field IS NULL THEN CONTINUE; END IF;
   v_value:=r->>v_field;
   IF jsonb_typeof(r->v_field) IS DISTINCT FROM 'string' OR length(v_value)>22
   OR v_value !~ '^-?[0-9]+([.][0-9]{1,4})?$' OR (v_field='amount' AND left(v_value,1)='-')
   THEN RAISE EXCEPTION 'invalid_financial_fields'; END IF;
   IF abs(v_value::numeric)>=10000000000000000 THEN RAISE EXCEPTION 'invalid_financial_fields'; END IF;
  END LOOP;
  IF r->>'ai_provider' IS DISTINCT FROM 'cloudflare_workers_ai'
  OR r->>'ai_model' IS DISTINCT FROM '@cf/qwen/qwen3-30b-a3b-fp8'
  OR coalesce(r->>'ai_confidence','') !~ '^(0([.][0-9]+)?|1([.]0+)?)$'
  THEN RAISE EXCEPTION 'required_ai_enrichment_missing'; END IF;
 END LOOP;
 p_metadata:=jsonb_set(p_metadata,'{statement,review_pending_count}',to_jsonb(jsonb_array_length(pending)));
 p_metadata:=jsonb_set(p_metadata,'{statement,review_source_expires_at}',to_jsonb(now()+interval '7 days'));
 IF jsonb_array_length(p_rows)>0 THEN
  v_count:=public.finalize_processing_job(p_job_id,p_worker_id,p_page_count,p_rows,p_metadata);
 ELSE
  -- The existing inner finalizer supports an empty insert while retaining its
  -- transactional page quota and document lock. No placeholder transaction.
  v_count:=public.finalize_document_processing(j.document_id,j.workspace_id,p_page_count,p_rows);
  UPDATE public.documents SET status='completed',password_required=false,error_code=NULL,error_message=NULL,
   statement_metadata=p_metadata->'statement',extraction_engine=p_metadata->>'engine',extraction_version=p_metadata->>'extractor_version',
   extraction_pipeline_version=p_metadata->>'pipeline_version',processing_version=p_metadata->>'processing_version',extracted_at=now()
   WHERE id=j.document_id AND workspace_id=j.workspace_id;
  UPDATE public.processing_jobs SET status='completed',stage='completed',progress=100,completed_at=now(),error_code=NULL,error_message=NULL,
   input_secret_ciphertext=NULL,input_secret_nonce=NULL,input_secret_expires_at=NULL,lease_until=NULL,worker_id=NULL WHERE id=j.id;
 END IF;
 RETURN v_count;
END;$$;
REVOKE ALL ON FUNCTION public.finalize_processing_job_with_review(uuid,text,integer,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_processing_job_with_review(uuid,text,integer,jsonb,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.schedule_successful_source_cleanup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF new.status::text='completed' THEN
  INSERT INTO public.statement_source_cleanup(document_id,job_id,storage_path,reason,not_before)
   SELECT d.id,new.id,d.storage_path,
    CASE WHEN jsonb_array_length(coalesce(d.statement_metadata->'review_pending_rows','[]'::jsonb))>0 THEN 'review_pending' ELSE 'completed' END,
    CASE WHEN jsonb_array_length(coalesce(d.statement_metadata->'review_pending_rows','[]'::jsonb))>0 THEN (d.statement_metadata->>'review_source_expires_at')::timestamptz ELSE now() END
   FROM public.documents d WHERE d.id=new.document_id AND d.source_deleted_at IS NULL
   ON CONFLICT(document_id) DO UPDATE SET not_before=CASE WHEN statement_source_cleanup.reason='review_pending' AND excluded.reason='review_pending' THEN least(statement_source_cleanup.not_before,excluded.not_before) ELSE excluded.not_before END,reason=excluded.reason;
  DELETE FROM public.processing_chunks WHERE job_id=new.id;
  DELETE FROM public.processing_enrichment_batches WHERE job_id=new.id;
 END IF;
 RETURN new;
END;$$;
REVOKE ALL ON FUNCTION public.schedule_successful_source_cleanup() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.pending_statement_source_cleanup(p_job_id uuid DEFAULT NULL)
RETURNS TABLE(document_id uuid,storage_path text) LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT c.document_id,c.storage_path FROM public.statement_source_cleanup c
 WHERE (p_job_id IS NULL OR c.job_id=p_job_id) AND c.not_before<=now()
  AND public.source_cleanup_retry_due('bank-statements',c.storage_path)
  AND NOT EXISTS(SELECT 1 FROM public.documents d WHERE d.id=c.document_id AND d.source_retention_hold)
  AND NOT EXISTS(SELECT 1 FROM public.processing_jobs j WHERE j.document_id=c.document_id AND j.status::text='processing' AND j.lease_until>now())
 ORDER BY c.not_before,c.document_id LIMIT 100;
$$;

CREATE FUNCTION public.guard_pending_statement_signoff() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF new.reopened_at IS NULL AND EXISTS(SELECT 1 FROM public.documents d WHERE d.id=new.document_id
   AND jsonb_array_length(coalesce(d.statement_metadata->'review_pending_rows','[]'::jsonb))>0)
 THEN RAISE EXCEPTION 'statement_review_rows_pending'; END IF;
 RETURN new;
END;$$;
REVOKE ALL ON FUNCTION public.guard_pending_statement_signoff() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER pending_statement_signoff_guard BEFORE INSERT OR UPDATE ON public.document_review_signoffs
 FOR EACH ROW EXECUTE FUNCTION public.guard_pending_statement_signoff();

-- Human completion changes only missing facts, with current authorization and
-- an audit reason. Existing printed financial values cannot be overwritten.
CREATE FUNCTION public.complete_statement_review_row(p_document_id uuid,p_sequence integer,p_date text,p_direction text,p_confirm_columns boolean,p_reason text)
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
 -- Test both possible source orders. Missing facts cannot fail a check, and
 -- known contradictory dates/balance links cannot be hidden by completion.
 SELECT jsonb_agg(x ORDER BY (x->>'statement_sequence')::integer) INTO v_all FROM (
  SELECT jsonb_build_object('transaction_date',t.transaction_date,'direction',t.direction,'amount',t.amount::text,
   'running_balance',t.running_balance::text,'statement_sequence',t.statement_sequence) x FROM public.transactions t WHERE t.document_id=d.id
  UNION ALL SELECT value FROM jsonb_array_elements(v_pending||jsonb_build_array(v_candidate))) src;
 FOR orientation IN 0..1 LOOP
  v_ok:=true;v_previous:=NULL;
  FOR r IN SELECT value FROM jsonb_array_elements(v_all) WITH ORDINALITY ORDER BY CASE WHEN orientation=0 THEN ordinality ELSE -ordinality END LOOP
   IF v_previous IS NULL AND NOT(coalesce(r->'review_pending_fields','[]'::jsonb) ? 'column_roles')
    AND d.statement_metadata->>'opening_balance' IS NOT NULL AND r->>'running_balance' IS NOT NULL AND r->>'direction' IS NOT NULL
    AND (d.statement_metadata->>'opening_balance')::numeric+
      (CASE WHEN r->>'direction'='credit' THEN (r->>'amount')::numeric ELSE -(r->>'amount')::numeric END)
       <>(r->>'running_balance')::numeric THEN v_ok:=false; END IF;
   IF v_previous IS NOT NULL AND NOT(coalesce(r->'review_pending_fields','[]'::jsonb) ? 'column_roles')
     AND NOT(coalesce(v_previous->'review_pending_fields','[]'::jsonb) ? 'column_roles') THEN
    IF EXISTS(SELECT 1 FROM jsonb_array_elements(v_all) x WHERE x->>'running_balance' IS NOT NULL)
     AND r->>'transaction_date' IS NOT NULL AND v_previous->>'transaction_date' IS NOT NULL
     AND (r->>'transaction_date')::date<(v_previous->>'transaction_date')::date THEN v_ok:=false;END IF;
    IF r->>'running_balance' IS NOT NULL AND v_previous->>'running_balance' IS NOT NULL AND r->>'direction' IS NOT NULL
     AND (r->>'running_balance')::numeric<>(v_previous->>'running_balance')::numeric+
      (CASE WHEN r->>'direction'='credit' THEN (r->>'amount')::numeric ELSE -(r->>'amount')::numeric END) THEN v_ok:=false;END IF;
   END IF;
   v_previous:=r;
  END LOOP;
  IF d.statement_metadata->>'closing_balance' IS NOT NULL AND v_previous->>'running_balance' IS NOT NULL
   AND NOT(coalesce(v_previous->'review_pending_fields','[]'::jsonb) ? 'column_roles')
   AND (d.statement_metadata->>'closing_balance')::numeric<>(v_previous->>'running_balance')::numeric THEN v_ok:=false;END IF;
  v_any:=v_any OR v_ok;
 END LOOP;
 IF NOT v_any THEN RAISE EXCEPTION 'ledger_reconciliation_failed';END IF;
 IF d.statement_metadata->>'opening_balance' IS NOT NULL AND d.statement_metadata->>'closing_balance' IS NOT NULL
  AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v_all) x WHERE x->>'direction' IS NULL OR coalesce(x->'review_pending_fields','[]'::jsonb) ? 'column_roles')
  AND (d.statement_metadata->>'opening_balance')::numeric+
   (SELECT sum(CASE WHEN x->>'direction'='credit' THEN (x->>'amount')::numeric ELSE -(x->>'amount')::numeric END) FROM jsonb_array_elements(v_all) x)
   <>(d.statement_metadata->>'closing_balance')::numeric
 THEN RAISE EXCEPTION 'ledger_reconciliation_failed';END IF;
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
 RETURN v_transaction;
END;$$;
REVOKE ALL ON FUNCTION public.complete_statement_review_row(uuid,integer,text,text,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.complete_statement_review_row(uuid,integer,text,text,boolean,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.source_cleanup_health()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 WITH pending AS(
  SELECT c.not_before AS due_at FROM public.statement_source_cleanup c
   WHERE c.not_before<=now() AND NOT EXISTS(SELECT 1 FROM public.documents d WHERE d.id=c.document_id AND d.source_retention_hold)
  UNION ALL SELECT o.created_at+interval '24 hours' FROM storage.objects o
   WHERE o.bucket_id='bank-statements' AND o.created_at<now()-interval '24 hours'
    AND NOT EXISTS(SELECT 1 FROM public.documents d WHERE d.storage_path=o.name)
    AND NOT EXISTS(SELECT 1 FROM public.statement_source_cleanup c WHERE c.storage_path=o.name)
  UNION ALL SELECT expires_at FROM public.exports WHERE status::text='completed' AND expires_at<=now() AND storage_path IS NOT NULL
  UNION ALL SELECT expires_at FROM public.format_support_uploads WHERE source_deleted_at IS NULL AND (status='withdrawn' OR expires_at<=now())
 ), summary AS(SELECT count(*) AS pending_count,coalesce(greatest(0,extract(epoch FROM now()-min(due_at)))::bigint,0) AS oldest FROM pending)
 SELECT jsonb_build_object('pending_count',pending_count,'oldest_pending_age_seconds',oldest,'backlog_alert',oldest>86400,
  'retry_pending_count',(SELECT count(*) FROM public.source_cleanup_retries)) FROM summary;
$$;
COMMIT;
