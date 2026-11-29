-- Workers AI remains the semantic authority; this migration only validates the
-- trusted batch envelope and keeps category assignment separate from review metadata.
create or replace function public.save_statement_semantic_batch(p_document_id uuid,p_dispatch_id uuid,p_source_sha256 text,p_batch_id uuid,p_proposals jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare doc public.documents%rowtype; p jsonb; seq integer; conf numeric; title text; counterparty text; reason text; cat uuid; saved integer:=0; changed integer; local_match boolean;
begin
  if jsonb_typeof(p_proposals) is distinct from 'array' or jsonb_array_length(p_proposals)>60 then raise exception 'invalid_semantic_batch';end if;
  select * into doc from public.documents where id=p_document_id and status='completed' for update;
  if not found or p_source_sha256 is null or doc.source_sha256 is distinct from p_source_sha256
    or not exists(select 1 from public.processing_jobs j where j.document_id=doc.id and j.workspace_id=doc.workspace_id and j.status='completed' and j.completed_at=doc.extracted_at) then return 0;end if;
  perform public.assert_financial_document_unlocked(doc.id);
  perform 1 from public.statement_semantic_dispatch q where q.document_id=doc.id and q.dispatch_id=p_dispatch_id and q.state='running' and q.lease_until>clock_timestamp() for update;
  if not found or not public.statement_semantic_consent_valid(doc.id) then raise exception 'semantic_dispatch_or_consent_invalid';end if;
  perform 1 from public.document_processing_consents c where c.document_id=doc.id and c.user_id=doc.uploaded_by and c.notice_version='2026-11-25-unified-semantic-1' and c.semantic_revoked_at is null for share;
  if not found then raise exception 'semantic_dispatch_or_consent_invalid';end if;
  for p in select value from jsonb_array_elements(p_proposals) loop
    if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'sequence','') !~ '^[1-9][0-9]{0,4}$' then continue;end if;
    seq:=(p->>'sequence')::integer;
    if (select count(*) from jsonb_array_elements(p_proposals) v where v->>'sequence'=p->>'sequence')<>1 then continue;end if;
    if not exists(select 1 from public.statement_semantic_ai_attempts a where a.document_id=doc.id and a.source_sha256=p_source_sha256 and a.batch_id=p_batch_id and a.statement_sequence=seq and a.completed_at is null and a.skipped_at is null) then continue;end if;
    title:=p->>'title'; counterparty:=p->>'counterparty'; reason:=nullif(btrim(p->>'review_reason'),''); conf:=null;
    if title is null or length(title) not between 2 and 72 or title ~ '[@<>/\\|[:cntrl:]]' or title ~ '[0-9]{4,}|([0-9][ -]*){6,}' then title:=null;end if;
    if p->'is_p2p' is distinct from 'false'::jsonb or counterparty is null or length(counterparty) not between 2 and 72 or counterparty ~ '[@<>/\\|[:cntrl:]]' or counterparty ~ '[0-9]{4,}|([0-9][ -]*){6,}' then counterparty:=null;end if;
    if jsonb_typeof(p->'confidence')='number' then conf:=(p->>'confidence')::numeric; if conf not between 0 and 1 then conf:=null;end if; end if;
    select c.id into cat from public.categories c where c.workspace_id is null and c.name<>'Other' and (c.name=p->>'category' or lower(regexp_replace(c.name,'[^a-zA-Z0-9]+','-','g'))=lower(p->>'category_slug')) and exists(select 1 from public.transactions t where t.document_id=doc.id and t.workspace_id=doc.workspace_id and t.statement_sequence=seq and (c.kind::text='transfer' or (c.kind::text='expense' and t.direction::text='debit') or (c.kind::text='income' and t.direction::text='credit'))) order by c.id limit 1;
    select exists(select 1 from public.statement_semantic_ai_attempts a where a.document_id=doc.id and a.source_sha256=p_source_sha256 and a.batch_id=p_batch_id and a.statement_sequence=seq and a.related_statement_sequence is not null) into local_match;
    if local_match then cat:=null; title:='Possible bank adjustment'; end if;
    if title is null and cat is null then continue;end if;
    update public.transactions t set
      transaction_label=coalesce(title,t.transaction_label),
      description=coalesce(title,t.description),
      semantic_counterparty=case when not local_match and p->>'model' in ('@cf/google/gemma-4-26b-a4b-it','@cf/zai-org/glm-4.7-flash') then coalesce(counterparty,t.semantic_counterparty) else t.semantic_counterparty end,
      category_id=case when t.category_id is null and t.category_source is null then cat else t.category_id end,
      category_source=case when t.category_id is null and t.category_source is null and cat is not null then 'ai' else t.category_source end,
      category_confidence=case when t.category_id is null and t.category_source is null and cat is not null then conf else t.category_confidence end,
      category_review_required=case when t.category_id is null and t.category_source is null and cat is not null then not (coalesce(conf,0)>=0.85 and exists(select 1 from public.workspaces w where w.id=doc.workspace_id and w.workspace_type='personal')) else t.category_review_required end,
      category_rationale=case when t.category_id is null and t.category_source is null and cat is not null and coalesce(conf,0)<0.60 then left(reason,180) else t.category_rationale end,
      ai_provider=case when local_match then t.ai_provider else coalesce(t.ai_provider,'cloudflare_workers_ai') end,
      ai_model=case when local_match then t.ai_model else coalesce(t.ai_model,case when p->>'model' in ('@cf/google/gemma-4-26b-a4b-it','@cf/zai-org/glm-4.7-flash') then p->>'model' else '@cf/qwen/qwen3.8-27b' end) end,
      semantic_model=case when local_match then t.semantic_model when p->>'model' in ('@cf/google/gemma-4-26b-a4b-it','@cf/zai-org/glm-4.7-flash') then p->>'model' else '@cf/qwen/qwen3.8-27b' end
    where t.document_id=doc.id and t.workspace_id=doc.workspace_id and t.statement_sequence=seq and (select count(*) from public.transactions d where d.document_id=doc.id and d.workspace_id=doc.workspace_id and d.statement_sequence=seq)=1 and nullif(btrim(t.manual_description),'') is null and coalesce(t.merchant_name_source,'') not in ('manual','merchant_memory','workspace_rule') and coalesce(t.category_source,'') not in ('user','manual','workspace_rule','merchant_memory');
    get diagnostics changed=row_count;saved:=saved+changed;
  end loop;
  update public.statement_semantic_ai_attempts set completed_at=now() where document_id=doc.id and source_sha256=p_source_sha256 and batch_id=p_batch_id and completed_at is null and skipped_at is null;
  return saved;
end;$$;
revoke all on function public.save_statement_semantic_batch(uuid,uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_statement_semantic_batch(uuid,uuid,text,uuid,jsonb) to service_role;

create or replace function public.claim_statement_semantic_context_batch(p_document_id uuid,p_dispatch_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare doc public.documents%rowtype; b uuid:=gen_random_uuid(); payload jsonb; workspace_kind text;
begin
  select * into doc from public.documents where id=p_document_id and status='completed' for update;
  select w.workspace_type into workspace_kind from public.workspaces w where w.id=doc.workspace_id;
  if not found or doc.source_sha256 is null or doc.source_sha256 !~ '^[0-9a-f]{64}$' then return null;end if;
  perform public.assert_financial_document_unlocked(doc.id);
  perform 1 from public.statement_semantic_dispatch q where q.document_id=doc.id and q.dispatch_id=p_dispatch_id and q.state='running' and q.lease_until>clock_timestamp() for update;
  if not found or not public.statement_semantic_consent_valid(doc.id) then raise exception 'semantic_dispatch_or_consent_invalid';end if;
  with eligible as (select t.statement_sequence from public.transactions t where t.document_id=doc.id and t.workspace_id=doc.workspace_id and t.statement_sequence between 1 and 10000 and t.direction::text in ('debit','credit') and nullif(btrim(t.manual_description),'') is null and coalesce(t.merchant_name_source,'') not in ('manual','merchant_memory','workspace_rule') and coalesce(t.category_source,'') not in ('user','manual','workspace_rule','merchant_memory') and not exists(select 1 from public.statement_semantic_ai_attempts a where a.document_id=doc.id and a.source_sha256=doc.source_sha256 and a.statement_sequence=t.statement_sequence) order by t.statement_sequence limit 60), claimed as (insert into public.statement_semantic_ai_attempts(document_id,source_sha256,statement_sequence,batch_id,related_statement_sequence) select doc.id,doc.source_sha256,e.statement_sequence,b,null from eligible e on conflict do nothing returning statement_sequence,related_statement_sequence) select jsonb_agg(jsonb_build_object('statement_sequence',t.statement_sequence,'direction',t.direction::text,'narration',left(coalesce(nullif(btrim(t.merchant_raw),''),t.description,''),1500),'amount',t.amount::text,'currency',t.currency,'possible_adjustment',c.related_statement_sequence is not null) order by t.statement_sequence) into payload from claimed c join public.transactions t on t.document_id=doc.id and t.workspace_id=doc.workspace_id and t.statement_sequence=c.statement_sequence;
  if payload is null then return null;end if;
  return jsonb_build_object('source_sha256',doc.source_sha256,'batch_id',b,'workspace_type',workspace_kind,'rows',payload);
end;$$;
revoke all on function public.claim_statement_semantic_context_batch(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_statement_semantic_context_batch(uuid,uuid) to service_role;
