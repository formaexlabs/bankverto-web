-- Track explicit non-category review requests separately from category suggestions.
-- Existing rows intentionally retain NULL provenance; never infer old review reasons.
alter table public.transactions add column non_category_review_required boolean;
comment on column public.transactions.non_category_review_required is
  'Independent review flag. NULL denotes historical/unknown provenance; preserve the aggregate in that case.';

create function public.record_explicit_transaction_review()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.non_category_review_required := new.review_required;
  return new;
end;
$$;
revoke all on function public.record_explicit_transaction_review() from public,anon,authenticated;

create trigger zy_record_explicit_transaction_review
before update of review_required on public.transactions
for each row execute function public.record_explicit_transaction_review();

create or replace function public.keep_uncategorized_transactions_under_review()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op='INSERT' then
    new.non_category_review_required := coalesce(new.non_category_review_required,new.review_required,false);
  end if;
  -- Unknown legacy flags stay as they are until an explicit review request.
  new.review_required := coalesce(new.non_category_review_required,new.review_required,false)
    or coalesce(new.category_review_required,false);
  return new;
end;
$$;

CREATE OR REPLACE FUNCTION public.update_transaction_review(p_transaction_id uuid, p_patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user uuid:=auth.uid();
  v_tx public.transactions%rowtype;
  v_workspace_type text;
  v_owner uuid;
  v_category uuid;
  v_merchant_name text;
  v_description text;
  v_manual_description text;
  v_review boolean;
  v_result jsonb;
begin
  if v_user is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if p_transaction_id is null
     or p_patch is null
     or jsonb_typeof(p_patch)<>'object'
     or not exists(select 1 from jsonb_object_keys(p_patch))
  then
    raise exception 'invalid_transaction_patch';
  end if;
  if exists(select 1 from jsonb_object_keys(p_patch) k where k not in ('merchant_name','description','manual_description','category_id','review_required')) then
    raise exception 'invalid_transaction_patch';
  end if;

  select * into v_tx from public.transactions where id=p_transaction_id for update;
  if v_tx.id is null then raise exception 'transaction_not_found' using errcode='P0002'; end if;

  select workspace_type,owner_id into v_workspace_type,v_owner from public.workspaces where id=v_tx.workspace_id;
  if v_workspace_type='personal' then
    if v_owner is distinct from v_user and not public.is_admin() then raise exception 'transaction_access_denied' using errcode='42501'; end if;
  elsif v_workspace_type='ca' then
    if not public.is_ca_workspace_manager(v_tx.workspace_id) and not public.is_admin() then raise exception 'transaction_access_denied' using errcode='42501'; end if;
  else
    raise exception 'transaction_access_denied' using errcode='42501';
  end if;

  if p_patch ? 'merchant_name' then
    if jsonb_typeof(p_patch->'merchant_name')<>'string' then raise exception 'invalid_merchant_name'; end if;
    v_merchant_name:=trim(p_patch->>'merchant_name');
    if length(v_merchant_name) not between 1 and 300 then raise exception 'invalid_merchant_name'; end if;
  end if;

  if p_patch ? 'description' then
    if jsonb_typeof(p_patch->'description')<>'string' then raise exception 'invalid_description'; end if;
    v_description:=p_patch->>'description';
    if length(v_description)>2000 then raise exception 'invalid_description'; end if;
  end if;

  if p_patch ? 'manual_description' then
    if jsonb_typeof(p_patch->'manual_description') not in ('string','null') then raise exception 'invalid_description'; end if;
    v_manual_description:=nullif(btrim(p_patch->>'manual_description'),'');
    if jsonb_typeof(p_patch->'manual_description')='string' and (v_manual_description is null or length(v_manual_description)>2000) then raise exception 'invalid_description'; end if;
  end if;

  if p_patch ? 'review_required' then
    if jsonb_typeof(p_patch->'review_required')<>'boolean' then raise exception 'invalid_review_flag'; end if;
    v_review:=(p_patch->>'review_required')::boolean;
  end if;

  if p_patch ? 'category_id' then
    if jsonb_typeof(p_patch->'category_id')='null' then
      v_category:=null;
    elsif jsonb_typeof(p_patch->'category_id')='string'
      and (p_patch->>'category_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    then
      v_category:=(p_patch->>'category_id')::uuid;
      if not exists(select 1 from public.categories c where c.id=v_category and (c.workspace_id is null or c.workspace_id=v_tx.workspace_id)) then
        raise exception 'category_not_available';
      end if;
    else
      raise exception 'invalid_category';
    end if;
  end if;

  update public.transactions t
  set
    merchant_name=case when p_patch ? 'merchant_name' then v_merchant_name else t.merchant_name end,
    merchant_name_source=case when p_patch ? 'merchant_name' then 'manual' else t.merchant_name_source end,
    merchant_name_confidence=case when p_patch ? 'merchant_name' then 1 else t.merchant_name_confidence end,
    merchant_name_incomplete=case when p_patch ? 'merchant_name' then false else t.merchant_name_incomplete end,
    description=case when p_patch ? 'description' then v_description else t.description end,
    manual_description=case when p_patch ? 'manual_description' then v_manual_description else t.manual_description end,
    category_id=case when p_patch ? 'category_id' then v_category else t.category_id end,
    category_source=case when p_patch ? 'category_id' then 'manual' else t.category_source end,
    category_confidence=case when p_patch ? 'category_id' and v_category is not null then 1 when p_patch ? 'category_id' then null else t.category_confidence end,
    category_review_required=case when p_patch ? 'category_id' then v_category is null else t.category_review_required end,
    category_rationale=case when p_patch ? 'category_id' and v_category is not null then 'Confirmed manually in the transaction ledger' when p_patch ? 'category_id' then 'Category cleared manually' else t.category_rationale end
  where t.id=v_tx.id;

  -- A category/description edit must not masquerade as an explicit review request.
  if p_patch ? 'review_required' then
    update public.transactions set review_required=v_review where id=v_tx.id;
  end if;

  select jsonb_build_object(
    'id',t.id,'merchant_raw',t.merchant_raw,'merchant_name',t.merchant_name,
    'merchant_name_source',t.merchant_name_source,'merchant_name_confidence',t.merchant_name_confidence,
    'merchant_name_incomplete',t.merchant_name_incomplete,'description',t.description,
    'transaction_label',t.transaction_label,'manual_description',t.manual_description,
    'category_id',t.category_id,'category_source',t.category_source,
    'category_confidence',t.category_confidence,'category_review_required',t.category_review_required,
    'category_rationale',t.category_rationale,'review_required',t.review_required
  ) into v_result
  from public.transactions t where t.id=v_tx.id;

  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_statement_category_suggestions(p_document_id uuid, p_source_sha256 text, p_proposals jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  doc public.documents%rowtype;
  saved integer;
begin
  if p_document_id is null or p_source_sha256 !~ '^[0-9a-f]{64}$'
    or jsonb_typeof(p_proposals) is distinct from 'array'
    or jsonb_array_length(p_proposals) not between 1 and 40
  then raise exception 'invalid_category_suggestions'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_proposals) as item(p)
    where jsonb_typeof(p) is distinct from 'object'
      or (select count(*) from jsonb_object_keys(p)) not between 3 and 5
      or exists (select 1 from jsonb_object_keys(p) k where k not in ('sequence','category','evidence','title','confidence'))
      or (p ? 'title' and (jsonb_typeof(p->'title') is distinct from 'string' or length(p->>'title') not between 3 and 80 or p->>'title' ~ '[0-9@<>/\\:|[:cntrl:]]'))
      or (p ? 'confidence' and (jsonb_typeof(p->'confidence') is distinct from 'number' or case when jsonb_typeof(p->'confidence')='number' then (p->>'confidence')::numeric not between 0 and 1 else true end))
      or coalesce(p->>'sequence','') !~ '^[1-9][0-9]{0,4}$'
      or jsonb_typeof(p->'category') is distinct from 'string'
      or p->>'category' not in (
        'Groceries','Food & Dining','Shopping','Travel','Transport','Utilities',
        'Subscriptions','Entertainment','Education','Healthcare','Personal Care',
        'Home & Maintenance','Housing','Insurance','Fees & Charges',
        'Professional Services','Taxes & Government','Cash & ATM','Income',
        'Refunds & Reversals','Investments','Transfers',
        'Salary & Payroll','Interest Income','Dividends & Returns','Business & Client Receipts','Reimbursements','Software & SaaS','Loans & EMIs','Credit Card Payments','Cash Deposits'
      )
      or jsonb_typeof(p->'evidence') is distinct from 'string'
      or length(p->>'evidence') not between 3 and 100
      or p->>'evidence' ~ '[0-9]{5,}|[/@:|]'
      or p->>'evidence' ~* '^(payment|merchant|store|shop|debit|credit|upi|pos|card|neft|rtgs|imps|transaction|purchase|transfer|bank|unknown|person)$'
  ) or (
    select count(distinct (p->>'sequence')::integer)
    from jsonb_array_elements(p_proposals) as item(p)
  ) <> jsonb_array_length(p_proposals)
  then raise exception 'invalid_category_suggestions'; end if;
  select * into doc from public.documents
  where id=p_document_id and status='completed' for update;
  if not found or doc.source_sha256 is distinct from p_source_sha256
    or not exists (select 1 from public.processing_jobs j where j.document_id=doc.id
       and j.workspace_id=doc.workspace_id and j.status='completed'
       and j.completed_at=doc.extracted_at)
    or not exists (select 1 from public.workspaces w where w.id=doc.workspace_id
      and w.workspace_type in ('personal','ca'))
  then return 0; end if;

  perform public.assert_financial_document_unlocked(doc.id);
  with proposed as (
    select (p->>'sequence')::integer as seq,
      p->>'category' as category,p->>'evidence' as evidence,p->>'title' as title,
      (p->>'confidence')::numeric as confidence
    from jsonb_array_elements(p_proposals) as item(p)
  ), accepted as (
    select t.id as transaction_id, c.id as category_id,p.evidence,p.title,p.confidence,
      (p.category in ('Salary & Payroll','Interest Income','Dividends & Returns','Cash Deposits')
       and coalesce(p.confidence,0)>=0.85
       and exists(select 1 from public.workspaces w where w.id=doc.workspace_id and w.workspace_type='personal')) as routine
    from proposed p
    join public.transactions t
      on t.document_id=doc.id and t.workspace_id=doc.workspace_id
       and t.statement_sequence=p.seq
       -- Never let a nonunique statement ordinal update multiple ledger rows.
       and (select count(*) from public.transactions dupe where dupe.document_id=doc.id
          and dupe.workspace_id=doc.workspace_id and dupe.statement_sequence=p.seq)=1
       and t.category_id is null and t.category_source is null
       and t.review_required and t.category_review_required
       and t.processing_version in ('bankverto-groq-v1','bankverto-standalone-v1',
          'bankverto-cloudflare-v2','bankverto-native-v1')
       and position(lower(p.evidence) in lower(coalesce(t.merchant_raw,t.description,'')))>0
    join public.categories c on c.workspace_id is null
       and c.name=p.category
       and (c.kind::text='transfer'
         or (c.kind::text='expense' and t.direction::text='debit')
         or (c.kind::text='income' and t.direction::text='credit'))
    where (p.category not in ('Income','Transfers','Investments','Refunds & Reversals',
       'Cash & ATM','Insurance','Taxes & Government',
       'Salary & Payroll','Interest Income','Dividends & Returns','Business & Client Receipts','Reimbursements','Loans & EMIs','Credit Card Payments','Cash Deposits')
      or (
        case p.category
          when 'Salary & Payroll' then coalesce(t.merchant_raw,t.description,'') ~* '\m(salary|payroll|wages)\M'
          when 'Interest Income' then coalesce(t.merchant_raw,t.description,'') ~* '\m(credit interest|interest credited|interest paid|int\.? *pd)\M'
          when 'Dividends & Returns' then coalesce(t.merchant_raw,t.description,'') ~* '\mdividends?\M'
          when 'Business & Client Receipts' then coalesce(t.merchant_raw,t.description,'') ~* '\m(business receipt|client receipt)\M'
          when 'Reimbursements' then coalesce(t.merchant_raw,t.description,'') ~* '\mreimbursement\M'
          when 'Loans & EMIs' then coalesce(t.merchant_raw,t.description,'') ~* '\m(loan|emi)\M'
          when 'Credit Card Payments' then coalesce(t.merchant_raw,t.description,'') ~* '\mcredit card (payment|settlement)\M'
          when 'Cash Deposits' then t.direction::text='credit' and coalesce(t.merchant_raw,t.description,'') ~* '\mcash deposit\M'
          when 'Income' then coalesce(t.merchant_raw,t.description,'') ~* '\m(salary|payroll|wages|dividend|interest|commission)\M'
          when 'Transfers' then coalesce(t.merchant_raw,t.description,'') ~* '\m(self.transfer|own account|internal transfer)\M'
          when 'Investments' then coalesce(t.merchant_raw,t.description,'') ~* '\m(mutual fund|sip|broker|equity|investment|fixed deposit|ppf)\M'
          when 'Refunds & Reversals' then coalesce(t.merchant_raw,t.description,'') ~* '\m(refund|reversal|return|chargeback)\M'
          when 'Cash & ATM' then coalesce(t.merchant_raw,t.description,'') ~* '\m(atm|cash withdrawal|cash deposit)\M'
          when 'Insurance' then coalesce(t.merchant_raw,t.description,'') ~* '\m(insurance|premium|policy)\M'
          when 'Taxes & Government' then coalesce(t.merchant_raw,t.description,'') ~* '\m(gst|tax|government|municipal)\M'
          else false
        end))
  )
  update public.transactions t
  set category_id=a.category_id,category_source='ai',category_confidence=a.confidence,
      category_review_required=not a.routine,
      category_rationale=case when a.routine then 'AI categorized from explicit bank event; not independently verified' else 'AI-suggested from source merchant evidence; verify purpose' end,
      transaction_label=case when nullif(btrim(t.manual_description),'') is null and (t.transaction_label is null or t.transaction_label ~* '^(UPI payment (sent|received)|Bank transfer (sent|received)|Card purchase|Automated (debit|credit)|Direct debit payment)$') then coalesce(a.title,t.transaction_label) else t.transaction_label end,
      ai_provider=coalesce(t.ai_provider,'cloudflare_workers_ai'),
      ai_model=coalesce(t.ai_model,'@cf/qwen/qwen3.8-27b')
  from accepted a where t.id=a.transaction_id and t.category_id is null and t.category_source is null;
  get diagnostics saved=row_count;
  return saved;
end;
$function$;

-- New Personal Finance rows have category-only review unless there is independent
-- evidence requiring attention. CA and unknown workspace types keep the prior review policy.
-- This does not reject conversion, change ledger amounts, or verify model extraction.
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
     or (p_financial->>'opening_balance_source' is not null and p_financial->>'opening_balance_source'<>'statement_label_model')
     or (p_financial->>'closing_balance_source' is not null and p_financial->>'closing_balance_source'<>'statement_label_model')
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

