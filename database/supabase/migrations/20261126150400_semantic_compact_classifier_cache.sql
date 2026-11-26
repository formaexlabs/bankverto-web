-- Scoped encrypted signature cache. No raw narration, references, amounts or global cross-tenant result sharing.
create table public.semantic_signature_cache (
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  client_id uuid references public.ca_clients(id) on delete cascade,
  source_document_id uuid not null references public.documents(id) on delete cascade,
  signature_hash text not null check(signature_hash ~ '^[a-f0-9]{64}$'),
  sealed_result text not null check(length(sealed_result) between 40 and 4096),
  expires_at timestamptz not null default now()+interval '7 days',
  unique nulls not distinct(user_id,workspace_id,client_id,signature_hash)
);
alter table public.semantic_signature_cache enable row level security;
revoke all on public.semantic_signature_cache from public,anon,authenticated;
grant select,insert,delete on public.semantic_signature_cache to service_role;
grant select on public.account_semantic_preferences to service_role;
create index semantic_signature_cache_expiry_idx on public.semantic_signature_cache(expires_at);
create index semantic_signature_cache_source_idx on public.semantic_signature_cache(source_document_id);
create index semantic_signature_cache_workspace_idx on public.semantic_signature_cache(workspace_id);
create index semantic_signature_cache_client_idx on public.semantic_signature_cache(client_id) where client_id is not null;

-- A CA cache is only available for an unambiguous, currently attached client.
create function public.statement_semantic_cache_scope(p_document_id uuid)
returns table(user_id uuid,workspace_id uuid,client_id uuid)
language sql stable security invoker set search_path='' as $$
  select d.uploaded_by,d.workspace_id,
    (select cd.client_id from public.client_documents cd where cd.document_id=d.id limit 1)
  from public.documents d join public.workspaces w on w.id=d.workspace_id
  join public.account_semantic_preferences p on p.user_id=d.uploaded_by and p.enabled
    and p.notice_version='2026-11-26-account-semantic-1'
  where d.id=p_document_id and d.status='completed' and public.statement_semantic_consent_valid(d.id)
    and ((w.workspace_type='personal' and w.owner_id=d.uploaded_by and not exists(select 1 from public.client_documents cd where cd.document_id=d.id))
    or (w.workspace_type='ca' and (select count(*) from public.client_documents cd where cd.document_id=d.id)=1
      and exists(select 1 from public.client_documents cd join public.ca_clients c on c.id=cd.client_id and c.workspace_id=d.workspace_id and c.status='active' where cd.document_id=d.id)));
$$;
revoke all on function public.statement_semantic_cache_scope(uuid) from public,anon,authenticated;
grant execute on function public.statement_semantic_cache_scope(uuid) to service_role;
create function public.read_statement_semantic_cache(p_document_id uuid,p_hashes text[])
returns table(signature_hash text,sealed_result text)
language sql stable security invoker set search_path='' as $$
  select c.signature_hash,c.sealed_result
  from public.statement_semantic_cache_scope(p_document_id) s join public.semantic_signature_cache c
    on c.user_id=s.user_id and c.workspace_id=s.workspace_id and c.client_id is not distinct from s.client_id
  where cardinality(p_hashes) between 1 and 40 and c.signature_hash=any(p_hashes) and c.expires_at>now()
    and exists(select 1 from public.statement_semantic_cache_scope(c.source_document_id) src
      where src.user_id=s.user_id and src.workspace_id=s.workspace_id and src.client_id is not distinct from s.client_id);
$$;
revoke all on function public.read_statement_semantic_cache(uuid,text[]) from public,anon,authenticated;
grant execute on function public.read_statement_semantic_cache(uuid,text[]) to service_role;
create function public.write_statement_semantic_cache(p_document_id uuid,p_entries jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare account_id uuid; sc record; inserted integer;
begin
  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries)>40 then return 0;end if;
  select uploaded_by into account_id from public.documents where id=p_document_id;
  if account_id is null then return 0;end if;
  -- Same lock as preference withdrawal; no repopulation after revocation.
  perform pg_advisory_xact_lock(hashtextextended(account_id::text,20261126));
  select * into sc from public.statement_semantic_cache_scope(p_document_id);
  if not found then return 0;end if;
  delete from public.semantic_signature_cache c where c.user_id=sc.user_id and c.workspace_id=sc.workspace_id
    and c.client_id is not distinct from sc.client_id and c.expires_at<=now();
  insert into public.semantic_signature_cache(user_id,workspace_id,client_id,source_document_id,signature_hash,sealed_result)
  select sc.user_id,sc.workspace_id,sc.client_id,p_document_id,e->>'signature_hash',e->>'sealed_result'
  from jsonb_array_elements(p_entries) e
  where e->>'signature_hash' ~ '^[a-f0-9]{64}$' and length(e->>'sealed_result') between 40 and 4096
  on conflict do nothing;
  get diagnostics inserted=row_count;
  return inserted;
end;
$$;
revoke all on function public.write_statement_semantic_cache(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.write_statement_semantic_cache(uuid,jsonb) to service_role;

create function public.purge_withdrawn_semantic_cache() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not new.enabled then delete from public.semantic_signature_cache where user_id=new.user_id;end if;
  return new;
end; $$;
revoke all on function public.purge_withdrawn_semantic_cache() from public,anon,authenticated;
create trigger purge_withdrawn_semantic_cache after insert or update on public.account_semantic_preferences
  for each row execute function public.purge_withdrawn_semantic_cache();
create function public.prune_statement_semantic_cache() returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
  delete from public.semantic_signature_cache where ctid in (select ctid from public.semantic_signature_cache where expires_at<=now() limit 1000);
  get diagnostics n=row_count;return n;
end; $$;
revoke all on function public.prune_statement_semantic_cache() from public,anon,authenticated;
grant execute on function public.prune_statement_semantic_cache() to service_role;

-- Preserve extraction provenance and record the semantic model separately.
alter table public.transactions add column semantic_model text check(semantic_model in ('@cf/google/gemma-4-26b-a4b-it','@cf/zai-org/glm-4.7-flash','@cf/qwen/qwen3.8-27b'));

create or replace function public.save_statement_semantic_batch(p_document_id uuid,p_dispatch_id uuid,p_source_sha256 text,p_batch_id uuid,p_proposals jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare doc public.documents%rowtype; p jsonb; seq integer; conf numeric; title text; ev text; cat uuid; saved integer:=0; changed integer; local_match boolean;
begin
  if jsonb_typeof(p_proposals) is distinct from 'array' or jsonb_array_length(p_proposals)>20 then raise exception 'invalid_semantic_batch';end if;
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
    select exists(select 1 from public.statement_semantic_ai_attempts a where a.document_id=doc.id and a.source_sha256=p_source_sha256 and a.batch_id=p_batch_id and a.statement_sequence=seq and a.related_statement_sequence is not null) into local_match;
    if local_match then
      cat:=null; title:='Possible bank adjustment';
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


create or replace function public.claim_statement_semantic_batch(p_document_id uuid,p_dispatch_id uuid)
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

  -- Match against all rows in this document, not just the current batch.
  -- Exact decimal magnitude, currency, opposite directions and a unique
  -- explicit reference pair are necessary; nothing from this join leaves SQL
  -- except the presence of a possible adjustment. No ledger link is created.
  with reference_rows as materialized (
    select t.statement_sequence,t.direction::text direction,t.amount,t.currency,
      count(*) over(partition by t.statement_sequence) sequence_count,
      substring(coalesce(nullif(btrim(t.merchant_raw),''),t.description,'')
        from '(?i)^(?:CRA|REV(?:ERSAL)?|REFUND|ADJUSTMENT|ADJ|CBK|CHBK|RET|DISP|UPI|IMPS|NEFT|RTGS|ACH|SEPA|WIRE|SWIFT|PIX|ZELLE|INTERAC)[ /:-]+(?:(?:UPI|IMPS|NEFT|RTGS|ACH|SEPA|WIRE|SWIFT|PIX|ZELLE|INTERAC)[ /:-]+)?([0-9]{8,18})(?=[ /:-]|$)') ref,
      coalesce(nullif(btrim(t.merchant_raw),''),t.description,'') ~* '^(CRA|REV(ERSAL)?|REFUND|ADJUSTMENT|ADJ|CBK|CHBK|RET|DISP)([ /:-]|$)' adjustment
    from public.transactions t where t.document_id=doc.id and t.workspace_id=doc.workspace_id
  ), unique_refs as (
    select ref from reference_rows where ref is not null group by ref having count(*)=2
  ), matches as (
    select a.statement_sequence,orig.statement_sequence related_sequence
    from reference_rows a join unique_refs u on u.ref=a.ref
      join reference_rows orig on orig.ref=a.ref and orig.statement_sequence<>a.statement_sequence
    where a.adjustment and not orig.adjustment and a.sequence_count=1 and orig.sequence_count=1
      and a.statement_sequence between 1 and 10000 and orig.statement_sequence between 1 and 10000
      and a.direction in ('debit','credit') and orig.direction in ('debit','credit') and a.direction<>orig.direction
      and a.amount<>0 and abs(a.amount)=abs(orig.amount)
      and nullif(a.currency,'') is not null and a.currency<>'XXX' and a.currency=orig.currency
  ), eligible as (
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
    insert into public.statement_semantic_ai_attempts(document_id,source_sha256,statement_sequence,batch_id,related_statement_sequence)
    select doc.id,doc.source_sha256,e.statement_sequence,b,m.related_sequence from eligible e
    left join matches m on m.statement_sequence=e.statement_sequence
    on conflict do nothing returning statement_sequence,related_statement_sequence
  )
  select jsonb_agg(jsonb_build_object('statement_sequence',t.statement_sequence,'direction',t.direction::text,'narration',left(coalesce(nullif(btrim(t.merchant_raw),''),t.description,''),1500),'possible_adjustment',c.related_statement_sequence is not null) order by t.statement_sequence)
  into payload from claimed c join public.transactions t on t.document_id=doc.id and t.workspace_id=doc.workspace_id and t.statement_sequence=c.statement_sequence;
  if payload is null then return null;end if;
  return jsonb_build_object('source_sha256',doc.source_sha256,'batch_id',b,'rows',payload);
end;
$$;
revoke all on function public.claim_statement_semantic_batch(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_statement_semantic_batch(uuid,uuid) to service_role;
