-- Server-only, source-grounded category suggestions. Financial data and narration
-- are never edited, and suggestions never supersede workspace/user decisions.
-- One non-retriable AI category pass per source/document. This prevents
-- repeated provider charges from review refreshes and parallel workers.
create table if not exists public.statement_category_ai_attempts (
  document_id uuid primary key references public.documents(id) on delete cascade,
  source_sha256 text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
  started_at timestamptz not null default now()
);
alter table public.statement_category_ai_attempts enable row level security;
revoke all on public.statement_category_ai_attempts from anon,authenticated;
grant select,insert on public.statement_category_ai_attempts to service_role;

create or replace function public.begin_statement_category_ai_attempt(
  p_document_id uuid, p_source_sha256 text
) returns boolean language plpgsql security invoker set search_path = ''
as $function$
declare doc public.documents%rowtype;
begin
  if p_document_id is null or p_source_sha256 !~ '^[0-9a-f]{64}$'
  then return false; end if;
  select * into doc from public.documents
  where id=p_document_id and status='completed';
  if not found or doc.source_sha256 is distinct from p_source_sha256
    or not exists (
      select 1 from public.processing_jobs j
      where j.document_id=doc.id and j.workspace_id=doc.workspace_id
        and j.status='completed' and j.completed_at=doc.extracted_at
    )
  then return false; end if;
  insert into public.statement_category_ai_attempts(document_id,source_sha256)
    values(doc.id,p_source_sha256) on conflict(document_id) do nothing;
  return found;
end;
$function$;

revoke all on function public.begin_statement_category_ai_attempt(uuid,text)
  from public,anon,authenticated;
grant execute on function public.begin_statement_category_ai_attempt(uuid,text)
  to service_role;

create or replace function public.claim_statement_category_candidates(
  p_document_id uuid, p_after_sequence integer default 0
) returns jsonb language plpgsql security invoker set search_path = ''
as $function$
declare
  doc public.documents%rowtype;
  result jsonb;
begin
  if p_document_id is null or p_after_sequence is null or p_after_sequence not between 0 and 10000
  then return null; end if;
  select * into doc from public.documents
  where id=p_document_id and status='completed';
  if not found or doc.source_sha256 is null
    or not exists (select 1 from public.processing_jobs j where j.document_id=doc.id
       and j.workspace_id=doc.workspace_id and j.status='completed'
       and j.completed_at=doc.extracted_at)
    or not exists (select 1 from public.workspaces w where w.id=doc.workspace_id
      and w.workspace_type in ('personal','ca'))
  then return null; end if;
  select jsonb_agg(to_jsonb(r) order by statement_sequence) into result from (
    select t.statement_sequence, t.direction::text as direction,
      left(coalesce(nullif(btrim(t.merchant_raw),''),t.description,''),400) as narration
    from public.transactions t
    where t.document_id=doc.id and t.workspace_id=doc.workspace_id
      and t.category_id is null and t.category_source is null
      and t.review_required and t.category_review_required
      and t.statement_sequence>p_after_sequence and t.statement_sequence<=10000
      and t.direction::text in ('debit','credit')
      and t.processing_version in ('bankverto-groq-v1','bankverto-standalone-v1',
        'bankverto-cloudflare-v2','bankverto-native-v1')
    order by t.statement_sequence limit 40
  ) r;
  if result is null then return null; end if;
  return jsonb_build_object('source_sha256',doc.source_sha256,'rows',result);
end;
$function$;

create or replace function public.save_statement_category_suggestions(
  p_document_id uuid,p_source_sha256 text,p_proposals jsonb
) returns integer language plpgsql security invoker set search_path = ''
as $function$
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
      or (select count(*) from jsonb_object_keys(p))<>3
      or coalesce(p->>'sequence','') !~ '^[1-9][0-9]{0,4}$'
      or jsonb_typeof(p->'category') is distinct from 'string'
      or p->>'category' not in (
        'Groceries','Food & Dining','Shopping','Travel','Transport','Utilities',
        'Subscriptions','Entertainment','Education','Healthcare','Personal Care',
        'Home & Maintenance','Housing','Insurance','Fees & Charges',
        'Professional Services','Taxes & Government','Cash & ATM','Income',
        'Refunds & Reversals','Investments','Transfers'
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
      p->>'category' as category,p->>'evidence' as evidence
    from jsonb_array_elements(p_proposals) as item(p)
  ), accepted as (
    select t.id as transaction_id, c.id as category_id,p.evidence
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
       'Cash & ATM','Insurance','Taxes & Government')
      or (
        case p.category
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
  set category_id=a.category_id,category_source='ai',category_confidence=null,
      category_review_required=true,review_required=true,
      category_rationale='AI-suggested from source merchant evidence; verify purpose',
      ai_provider=coalesce(t.ai_provider,'cloudflare_workers_ai'),
      ai_model=coalesce(t.ai_model,'@cf/qwen/qwen3.8-27b')
  from accepted a where t.id=a.transaction_id;
  get diagnostics saved=row_count;
  return saved;
end;
$function$;

revoke all on function public.claim_statement_category_candidates(uuid,integer),
  public.save_statement_category_suggestions(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.claim_statement_category_candidates(uuid,integer),
  public.save_statement_category_suggestions(uuid,text,jsonb) to service_role;
