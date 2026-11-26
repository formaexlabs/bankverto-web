-- Forward-only: optional AI summary provenance and a new sixty-row consented claim contract.
-- Keep old claim RPC for already deployed workers; no customer data rewrites.
-- AI counterparty is a separate suggestion, never a verified or manually curated identity.
alter table public.transactions add column semantic_counterparty text check(
  semantic_counterparty is null or (length(semantic_counterparty) between 2 and 72 and semantic_counterparty !~ '[@<>/\\|[:cntrl:]]' and semantic_counterparty !~ '[0-9]{4,}|([0-9][ -]*){6,}'));

create or replace function public.save_statement_semantic_batch(p_document_id uuid,p_dispatch_id uuid,p_source_sha256 text,p_batch_id uuid,p_proposals jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare doc public.documents%rowtype; p jsonb; seq integer; conf numeric; title text; counterparty text; ev text; cat uuid; saved integer:=0; changed integer; local_match boolean;
begin
  if jsonb_typeof(p_proposals) is distinct from 'array' or jsonb_array_length(p_proposals)>60 then raise exception 'invalid_semantic_batch';end if;
  select * into doc from public.documents where id=p_document_id and status='completed' for update;
  if not found or p_source_sha256 is null or doc.source_sha256 is distinct from p_source_sha256
    or not exists(select 1 from public.processing_jobs j where j.document_id=doc.id and j.workspace_id=doc.workspace_id and j.status='completed' and j.completed_at=doc.extracted_at)
  then return 0;end if;
  perform public.assert_financial_document_unlocked(doc.id);
  perform 1 from public.statement_semantic_dispatch q where q.document_id=doc.id and q.dispatch_id=p_dispatch_id
    and q.state='running' and q.lease_until>clock_timestamp() for update;
  if not found or not public.statement_semantic_consent_valid(doc.id) then raise exception 'semantic_dispatch_or_consent_invalid';end if;
  -- Serialize the final write with a concurrent consent withdrawal.
  -- If withdrawal committed first, this locked read observes the revocation.
  perform 1 from public.document_processing_consents c
    where c.document_id=doc.id and c.user_id=doc.uploaded_by
      and c.notice_version='2026-11-25-unified-semantic-1' and c.semantic_revoked_at is null
    for share;
  if not found then raise exception 'semantic_dispatch_or_consent_invalid';end if;

  for p in select value from jsonb_array_elements(p_proposals) loop
    if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'sequence','') !~ '^[1-9][0-9]{0,4}$' then continue;end if;
    seq:=(p->>'sequence')::integer;
    if (select count(*) from jsonb_array_elements(p_proposals) v where v->>'sequence'=p->>'sequence')<>1 then continue;end if;
    if not exists(select 1 from public.statement_semantic_ai_attempts a where a.document_id=doc.id and a.source_sha256=p_source_sha256 and a.batch_id=p_batch_id and a.statement_sequence=seq and a.completed_at is null and a.skipped_at is null) then continue;end if;
    ev:=p->>'evidence';title:=p->>'title';counterparty:=p->>'counterparty';conf:=null;cat:=null;
    if ev is null or length(ev) not between 2 and 100 or ev ~ '[0-9@<>/\\|:\[\][:cntrl:]]' then continue;end if;
    if title is null or length(title) not between 2 and 72 or title ~ '[@<>/\\|[:cntrl:]]' or title ~ '[0-9]{4,}|([0-9][ -]*){6,}' or title ~* '^(unknown|transaction|payment|debit|credit|needs review|transaction needs review|other|uncategorized|none)$' then title:=null;end if;
    if p->'is_p2p' is distinct from 'false'::jsonb or counterparty is null or length(counterparty) not between 2 and 72 or counterparty ~ '[@<>/\\|[:cntrl:]]' or counterparty ~ '[0-9]{4,}|([0-9][ -]*){6,}' then counterparty:=null;end if;
    if jsonb_typeof(p->'confidence')='number' then
      conf:=(p->>'confidence')::numeric;
      if conf not between 0 and 1 then conf:=null;end if;
    end if;
    if p->'is_p2p'='false'::jsonb and p->>'kind' in ('merchant_purchase','bank_event','financial_obligation','investment','tax_or_govt','income','refund_or_reversal','cash','transfer') then
      select c.id into cat from public.categories c
      where c.workspace_id is null and c.name=p->>'category' and c.name<>'Other'
        and exists(select 1 from public.transactions t where t.document_id=doc.id and t.workspace_id=doc.workspace_id and t.statement_sequence=seq and
          (c.kind::text='transfer' or (c.kind::text='expense' and t.direction::text='debit') or (c.kind::text='income' and t.direction::text='credit')))
      order by c.id limit 1;
    end if;
    select exists(select 1 from public.statement_semantic_ai_attempts a where a.document_id=doc.id and a.source_sha256=p_source_sha256 and a.batch_id=p_batch_id and a.statement_sequence=seq and a.related_statement_sequence is not null) into local_match;
    if local_match then
      cat:=null; title:='Possible bank adjustment';
    end if;
    if title is null and cat is null then continue;end if;
    update public.transactions t set
      transaction_label=coalesce(title,t.transaction_label),
      semantic_counterparty=case when not local_match and p->>'model' in ('@cf/google/gemma-4-26b-a4b-it','@cf/zai-org/glm-4.7-flash') then coalesce(counterparty,t.semantic_counterparty) else t.semantic_counterparty end,
      category_id=case when t.category_id is null and t.category_source is null then cat else t.category_id end,
      category_source=case when t.category_id is null and t.category_source is null and cat is not null then 'ai' else t.category_source end,
      category_confidence=case when t.category_id is null and t.category_source is null and cat is not null then conf else t.category_confidence end,
      category_review_required=case when t.category_id is null and t.category_source is null and cat is not null then
        not (coalesce(conf,0)>=0.85 and exists(select 1 from public.workspaces w where w.id=doc.workspace_id and w.workspace_type='personal'))
        else t.category_review_required end,
      category_rationale=case when t.category_id is null and t.category_source is null and cat is not null then 'AI classification based on source evidence; not independently verified' else t.category_rationale end,
      ai_provider=case when local_match then t.ai_provider else coalesce(t.ai_provider,'cloudflare_workers_ai') end,
      ai_model=case when local_match then t.ai_model else coalesce(t.ai_model,case when p->>'model' in ('@cf/google/gemma-4-26b-a4b-it','@cf/zai-org/glm-4.7-flash') then p->>'model' else '@cf/qwen/qwen3.8-27b' end) end,
      semantic_model=case when local_match then t.semantic_model when p->>'model' in ('@cf/google/gemma-4-26b-a4b-it','@cf/zai-org/glm-4.7-flash') then p->>'model' else '@cf/qwen/qwen3.8-27b' end
    where t.document_id=doc.id and t.workspace_id=doc.workspace_id and t.statement_sequence=seq
      and (select count(*) from public.transactions d where d.document_id=doc.id and d.workspace_id=doc.workspace_id and d.statement_sequence=seq)=1
      and nullif(btrim(t.manual_description),'') is null
      and coalesce(t.merchant_name_source,'') not in ('manual','merchant_memory','workspace_rule')
      and coalesce(t.category_source,'') not in ('user','manual','workspace_rule','merchant_memory')
      and position(lower(ev) in lower(coalesce(nullif(btrim(t.merchant_raw),''),t.description,'')))>0;
    get diagnostics changed=row_count;saved:=saved+changed;
  end loop;
  update public.statement_semantic_ai_attempts set completed_at=now()
  where document_id=doc.id and source_sha256=p_source_sha256 and batch_id=p_batch_id and completed_at is null and skipped_at is null;
  return saved;
end;
$$;
revoke all on function public.save_statement_semantic_batch(uuid,uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_statement_semantic_batch(uuid,uuid,text,uuid,jsonb) to service_role;

create or replace function public.claim_statement_semantic_context_batch(p_document_id uuid,p_dispatch_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare doc public.documents%rowtype; b uuid:=gen_random_uuid(); payload jsonb;
begin
  select * into doc from public.documents where id=p_document_id and status='completed' for update;
  if not found or doc.source_sha256 is null or doc.source_sha256 !~ '^[0-9a-f]{64}$'
    or not exists(select 1 from public.processing_jobs j where j.document_id=doc.id and j.workspace_id=doc.workspace_id and j.status='completed' and j.completed_at=doc.extracted_at)
    or not exists(select 1 from public.workspaces w where w.id=doc.workspace_id and w.workspace_type in ('personal','ca'))
  then return null;end if;
  perform public.assert_financial_document_unlocked(doc.id);
  perform 1 from public.statement_semantic_dispatch q where q.document_id=doc.id and q.dispatch_id=p_dispatch_id
    and q.state='running' and q.lease_until>clock_timestamp() for update;
  if not found or not public.statement_semantic_consent_valid(doc.id) then raise exception 'semantic_dispatch_or_consent_invalid';end if;

  -- Claim contiguous eligible source rows; no inferred or arithmetic-linked adjustments.
  with eligible as (
    select t.statement_sequence
    from public.transactions t
    where t.document_id=doc.id and t.workspace_id=doc.workspace_id
      and t.statement_sequence between 1 and 10000
      and t.direction::text in ('debit','credit')
      and nullif(btrim(t.manual_description),'') is null
      and coalesce(t.merchant_name_source,'') not in ('manual','merchant_memory','workspace_rule')
      and coalesce(t.category_source,'') not in ('user','manual','workspace_rule','merchant_memory')
      and not exists(select 1 from public.statement_semantic_ai_attempts a where a.document_id=doc.id and a.source_sha256=doc.source_sha256 and a.statement_sequence=t.statement_sequence)
      and (select count(*) from public.transactions d where d.document_id=doc.id and d.workspace_id=doc.workspace_id and d.statement_sequence=t.statement_sequence)=1
    order by t.statement_sequence limit 60
  ), claimed as (
    insert into public.statement_semantic_ai_attempts(document_id,source_sha256,statement_sequence,batch_id,related_statement_sequence)
    select doc.id,doc.source_sha256,e.statement_sequence,b,null from eligible e
    on conflict do nothing returning statement_sequence,related_statement_sequence
  )
  select jsonb_agg(jsonb_build_object('statement_sequence',t.statement_sequence,'direction',t.direction::text,'narration',left(coalesce(nullif(btrim(t.merchant_raw),''),t.description,''),1500),'possible_adjustment',c.related_statement_sequence is not null) order by t.statement_sequence)
  into payload from claimed c join public.transactions t on t.document_id=doc.id and t.workspace_id=doc.workspace_id and t.statement_sequence=c.statement_sequence;
  if payload is null then return null;end if;
  return jsonb_build_object('source_sha256',doc.source_sha256,'batch_id',b,'rows',payload);
end;
$$;
revoke all on function public.claim_statement_semantic_context_batch(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_statement_semantic_context_batch(uuid,uuid) to service_role;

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
      or coalesce(item->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or jsonb_typeof(item->'description') is distinct from 'string'
      or length(trim(item->>'description')) not between 1 and 1500
      or coalesce(item->>'direction','') not in ('debit','credit')
      or jsonb_typeof(item->'amount') is distinct from 'string'
      or coalesce(item->>'amount','') !~ '^[0-9]{1,16}([.][0-9]{1,4})?$'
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

  select jsonb_agg(jsonb_build_object(
    'transaction_date', item->>'date', 'description', item->>'description', 'merchant_raw', item->>'description',
    'direction', item->>'direction', 'amount', item->>'amount', 'running_balance', item->>'balance',
    'currency', coalesce(item->>'currency',currency_code,'XXX'), 'source_page', (item->>'page')::int, 'source_row', (item->>'pageRow')::int,
    'statement_sequence', ordinal, 'extraction_evidence', jsonb_build_object('source_row_index',(item->>'pageRow')::int),
    'transaction_label', item->>'label',
    'ai_provider', case when item->>'label' is not null then 'cloudflare_workers_ai' end,
    'ai_model', case when item->>'label' is not null then '@cf/qwen/qwen3.8-27b' end,
    'review_required', (
      not exists(select 1 from public.workspaces w where w.id=job.workspace_id and w.workspace_type='personal')
      or coalesce(item->>'currency',currency_code,'XXX')='XXX'
      or coalesce(p_financial->>'net_change_check','')='mismatch'
      or coalesce(p_financial->>'opening_balance_check','') in ('mismatch','ambiguous')
      or coalesce(p_financial->>'closing_balance_check','') in ('mismatch','ambiguous')
    ), 'category_review_required', true, 'processing_version','bankverto-groq-v1',
    'extraction_pipeline_version','groq-vision-v1'
  ) order by ordinal) into ledger_rows
  from jsonb_array_elements(p_rows) with ordinality as entries(item,ordinal);

  perform public.assert_financial_document_unlocked(document.id);
  saved_count := public.finalize_document_processing(document.id,job.workspace_id,p_page_count,ledger_rows);
  if saved_count is distinct from jsonb_array_length(p_rows) then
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
      'net_change_check',p_financial->>'net_change_check'))
    where id=document.id and workspace_id=job.workspace_id;
  update public.processing_jobs set status='completed',stage='completed',progress=100,completed_at=saved_at,
    error_code=null,error_message=null,input_secret_ciphertext=null,input_secret_nonce=null,
    input_secret_expires_at=null,lease_until=null,worker_id=null
    where id=job.id;
  return saved_count;
end;
$function$;
revoke all on function public.finalize_cloudflare_statement_checkpoints(uuid,text,text,integer,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.finalize_cloudflare_statement_checkpoints(uuid,text,text,integer,jsonb,jsonb) to service_role;

-- Include accepted AI provenance and suggested counterparties in the existing user-scoped list.
CREATE OR REPLACE FUNCTION public.search_personal_transactions(p_page integer DEFAULT 1, p_page_size integer DEFAULT 100, p_query text DEFAULT NULL::text, p_review_only boolean DEFAULT false, p_direction text DEFAULT NULL::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_min_amount numeric DEFAULT NULL::numeric, p_max_amount numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_workspace uuid;
  v_page integer := greatest(1,least(coalesce(p_page,1),10000));
  v_size integer := greatest(1,least(coalesce(p_page_size,100),100));
  v_query text := nullif(trim(coalesce(p_query,'')),'');
  v_result jsonb;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501';
  END IF;
  IF v_query IS NOT NULL AND length(v_query)>200 THEN
    RAISE EXCEPTION 'invalid_transaction_query';
  END IF;
  IF p_direction IS NOT NULL AND p_direction NOT IN ('credit','debit') THEN
    RAISE EXCEPTION 'invalid_transaction_direction';
  END IF;
  IF p_from IS NOT NULL AND p_to IS NOT NULL AND p_from>p_to THEN
    RAISE EXCEPTION 'invalid_transaction_date_range';
  END IF;
  IF (p_min_amount IS NOT NULL AND p_min_amount<0)
     OR (p_max_amount IS NOT NULL AND p_max_amount<0)
     OR (p_min_amount IS NOT NULL AND p_max_amount IS NOT NULL AND p_min_amount>p_max_amount) THEN
    RAISE EXCEPTION 'invalid_transaction_amount_range';
  END IF;

  SELECT w.id INTO v_workspace
  FROM public.workspaces w
  WHERE w.owner_id=v_user AND w.workspace_type='personal'
  ORDER BY w.created_at,w.id
  LIMIT 1;

  IF v_workspace IS NULL THEN
    RETURN jsonb_build_object('count',0,'rows','[]'::jsonb);
  END IF;

  WITH filtered AS (
    SELECT
      t.id,t.transaction_date,t.value_date,t.transaction_time,t.bank_reference,
      t.running_balance,t.statement_sequence,t.source_page,t.source_row,
      t.merchant_name,t.merchant_name_source,t.merchant_name_confidence,
      t.merchant_name_incomplete,t.merchant_raw,t.description,t.manual_description,t.amount,t.currency,
      t.direction,t.confidence,t.review_required,t.category_id,t.category_source,
      t.category_confidence,t.category_review_required,t.category_rationale,
      t.transaction_label,t.semantic_model,t.semantic_counterparty,t.transaction_type,t.payment_rail,t.identity_type
    FROM public.transactions t
    WHERE t.workspace_id=v_workspace
      AND (
        v_query IS NULL
        OR coalesce(t.merchant_name,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.merchant_raw,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.description,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.manual_description,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.transaction_label,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.semantic_counterparty,'') ILIKE '%'||v_query||'%'
        OR coalesce(t.bank_reference,'') ILIKE '%'||v_query||'%'
      )
      AND (
        NOT coalesce(p_review_only,false)
        OR t.review_required
        OR t.category_review_required
        OR t.merchant_name_incomplete
      )
      AND (p_direction IS NULL OR t.direction::text=p_direction)
      AND (p_from IS NULL OR t.transaction_date>=p_from)
      AND (p_to IS NULL OR t.transaction_date<=p_to)
      AND (p_min_amount IS NULL OR abs(t.amount)>=p_min_amount)
      AND (p_max_amount IS NULL OR abs(t.amount)<=p_max_amount)
  ),
  page_rows AS (
    SELECT *
    FROM filtered
    ORDER BY transaction_date DESC,statement_sequence DESC NULLS LAST,id DESC
    OFFSET (v_page-1)*v_size
    LIMIT v_size
  )
  SELECT jsonb_build_object(
    'count',(SELECT count(*) FROM filtered),
    'rows',coalesce(
      (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.transaction_date DESC,p.statement_sequence DESC NULLS LAST,p.id DESC)
       FROM page_rows p),
      '[]'::jsonb
    )
  )
  INTO v_result;

  RETURN v_result;
END;
$function$;
REVOKE ALL ON FUNCTION public.search_personal_transactions(integer,integer,text,boolean,text,date,date,numeric,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.search_personal_transactions(integer,integer,text,boolean,text,date,date,numeric,numeric) TO authenticated,service_role;
