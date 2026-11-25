-- Experimental unified text enrichment. No existing ledger values are rewritten.
-- Claims are durable and non-replayable, including ambiguous provider failures.
create table public.statement_semantic_ai_attempts (
  document_id uuid not null references public.documents(id) on delete cascade,
  source_sha256 text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
  statement_sequence integer not null check (statement_sequence between 1 and 10000),
  batch_id uuid not null,
  attempted_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key(document_id,source_sha256,statement_sequence)
);
alter table public.statement_semantic_ai_attempts enable row level security;
revoke all on public.statement_semantic_ai_attempts from public,anon,authenticated;
grant select,insert,update on public.statement_semantic_ai_attempts to service_role;

create function public.claim_statement_semantic_batch(p_document_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare doc public.documents%rowtype; b uuid:=gen_random_uuid(); payload jsonb;
begin
  select * into doc from public.documents where id=p_document_id and status='completed' for update;
  if not found or doc.source_sha256 is null or doc.source_sha256 !~ '^[0-9a-f]{64}$'
    or not exists(select 1 from public.processing_jobs j where j.document_id=doc.id and j.workspace_id=doc.workspace_id and j.status='completed' and j.completed_at=doc.extracted_at)
    or not exists(select 1 from public.workspaces w where w.id=doc.workspace_id and w.workspace_type in ('personal','ca'))
  then return null;end if;
  perform public.assert_financial_document_unlocked(doc.id);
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
    order by t.statement_sequence limit 20
  ), claimed as (
    insert into public.statement_semantic_ai_attempts(document_id,source_sha256,statement_sequence,batch_id)
    select doc.id,doc.source_sha256,statement_sequence,b from eligible
    on conflict do nothing returning statement_sequence
  )
  select jsonb_agg(jsonb_build_object('statement_sequence',t.statement_sequence,'direction',t.direction::text,'narration',left(coalesce(nullif(btrim(t.merchant_raw),''),t.description,''),1500)) order by t.statement_sequence)
  into payload from claimed c join public.transactions t on t.document_id=doc.id and t.workspace_id=doc.workspace_id and t.statement_sequence=c.statement_sequence;
  if payload is null then return null;end if;
  return jsonb_build_object('source_sha256',doc.source_sha256,'batch_id',b,'rows',payload);
end;
$$;
revoke all on function public.claim_statement_semantic_batch(uuid) from public,anon,authenticated;
grant execute on function public.claim_statement_semantic_batch(uuid) to service_role;

create function public.save_statement_semantic_batch(p_document_id uuid,p_source_sha256 text,p_batch_id uuid,p_proposals jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare doc public.documents%rowtype; p jsonb; seq integer; conf numeric; title text; ev text; cat uuid; saved integer:=0; changed integer;
begin
  if jsonb_typeof(p_proposals) is distinct from 'array' or jsonb_array_length(p_proposals)>20 then raise exception 'invalid_semantic_batch';end if;
  select * into doc from public.documents where id=p_document_id and status='completed' for update;
  if not found or p_source_sha256 is null or doc.source_sha256 is distinct from p_source_sha256
    or not exists(select 1 from public.processing_jobs j where j.document_id=doc.id and j.workspace_id=doc.workspace_id and j.status='completed' and j.completed_at=doc.extracted_at)
  then return 0;end if;
  perform public.assert_financial_document_unlocked(doc.id);
  for p in select value from jsonb_array_elements(p_proposals) loop
    if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'sequence','') !~ '^[1-9][0-9]{0,4}$' then continue;end if;
    seq:=(p->>'sequence')::integer;
    if (select count(*) from jsonb_array_elements(p_proposals) v where v->>'sequence'=p->>'sequence')<>1 then continue;end if;
    if not exists(select 1 from public.statement_semantic_ai_attempts a where a.document_id=doc.id and a.source_sha256=p_source_sha256 and a.batch_id=p_batch_id and a.statement_sequence=seq and a.completed_at is null) then continue;end if;
    ev:=p->>'evidence';title:=p->>'title';conf:=null;cat:=null;
    if ev is null or length(ev) not between 2 and 100 or ev ~ '[0-9@<>/\\|:\[\][:cntrl:]]' then continue;end if;
    if title is null or length(title) not between 2 and 72 or title ~ '[0-9@<>/\\|[:cntrl:]]' or title ~* '^(unknown|transaction|payment|debit|credit|needs review|transaction needs review|other|uncategorized|none)$' then title:=null;end if;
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
    if title is null and cat is null then continue;end if;
    update public.transactions t set
      transaction_label=coalesce(title,t.transaction_label),
      category_id=case when t.category_id is null and t.category_source is null then cat else t.category_id end,
      category_source=case when t.category_id is null and t.category_source is null and cat is not null then 'ai' else t.category_source end,
      category_confidence=case when t.category_id is null and t.category_source is null and cat is not null then conf else t.category_confidence end,
      category_review_required=case when t.category_id is null and t.category_source is null and cat is not null then
        not (coalesce(conf,0)>=0.85 and exists(select 1 from public.workspaces w where w.id=doc.workspace_id and w.workspace_type='personal'))
        else t.category_review_required end,
      category_rationale=case when t.category_id is null and t.category_source is null and cat is not null then 'AI classification based on source evidence; not independently verified' else t.category_rationale end,
      ai_provider=coalesce(t.ai_provider,'cloudflare_workers_ai'),
      ai_model=coalesce(t.ai_model,'@cf/qwen/qwen3.8-27b')
    where t.document_id=doc.id and t.workspace_id=doc.workspace_id and t.statement_sequence=seq
      and (select count(*) from public.transactions d where d.document_id=doc.id and d.workspace_id=doc.workspace_id and d.statement_sequence=seq)=1
      and nullif(btrim(t.manual_description),'') is null
      and coalesce(t.merchant_name_source,'') not in ('manual','merchant_memory','workspace_rule')
      and coalesce(t.category_source,'') not in ('user','manual','workspace_rule','merchant_memory')
      and position(lower(ev) in lower(coalesce(nullif(btrim(t.merchant_raw),''),t.description,'')))>0;
    get diagnostics changed=row_count;saved:=saved+changed;
  end loop;
  update public.statement_semantic_ai_attempts set completed_at=now()
  where document_id=doc.id and source_sha256=p_source_sha256 and batch_id=p_batch_id and completed_at is null;
  return saved;
end;
$$;
revoke all on function public.save_statement_semantic_batch(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_statement_semantic_batch(uuid,text,uuid,jsonb) to service_role;
