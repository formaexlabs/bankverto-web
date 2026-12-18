-- Categorisation: one AI request per unique counterparty (not per row), results fan out to
-- every row of the same counterparty inside Postgres, stale claims are recoverable, and
-- "complete" means no eligible group remains. Also exports running balance / reference /
-- value date for single-statement exports.

create or replace function public.semantic_group_key(p_direction text, p_merchant_name text, p_merchant_raw text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(p_direction, '') || '|' || case
    when nullif(btrim(p_merchant_name), '') is not null and p_merchant_name !~* 'counterparty'
      then lower(btrim(p_merchant_name))
    else left(regexp_replace(lower(coalesce(p_merchant_raw, '')), '[0-9]+', '#', 'g'), 40)
  end
$$;

create or replace function public.semantic_eligible_rows(p_document_id uuid)
returns table(statement_sequence integer, grp text)
language sql stable set search_path = '' as $$
  with d as (select id, workspace_id, source_sha256 from public.documents where id = p_document_id),
  g as (
    select t.*, public.semantic_group_key(t.direction::text, t.merchant_name, t.merchant_raw) as grp
    from public.transactions t join d on d.id = t.document_id and d.workspace_id = t.workspace_id
  ),
  done as (
    select distinct g.grp from g join d on true
    join public.statement_semantic_ai_attempts a
      on a.document_id = d.id and a.source_sha256 = d.source_sha256 and a.statement_sequence = g.statement_sequence
  )
  select g.statement_sequence, g.grp from g
  where g.statement_sequence between 1 and 10000
    and g.direction::text in ('debit', 'credit')
    and g.category_id is null
    and g.reviewed_at is null
    and nullif(btrim(g.manual_description), '') is null
    and coalesce(g.merchant_name_source, '') not in ('manual', 'merchant_memory', 'workspace_rule')
    and coalesce(g.category_source, '') not in ('user', 'manual', 'workspace_rule', 'merchant_memory')
    and not exists (select 1 from done where done.grp = g.grp)
    and (select count(*) from g x where x.statement_sequence = g.statement_sequence) = 1
$$;

create or replace function public.claim_statement_semantic_context_batch(p_document_id uuid, p_dispatch_id uuid)
returns jsonb language plpgsql set search_path = '' as $function$
DECLARE
  doc public.documents%rowtype;
  b uuid := gen_random_uuid();
  payload jsonb;
  workspace_kind text;
BEGIN
  SELECT * INTO doc FROM public.documents WHERE id = p_document_id AND status = 'completed' FOR UPDATE;
  IF NOT FOUND OR doc.id IS NULL OR doc.source_sha256 IS NULL OR doc.source_sha256 !~ '^[0-9a-f]{64}$' THEN
    RETURN NULL;
  END IF;
  SELECT w.workspace_type INTO workspace_kind FROM public.workspaces w WHERE w.id = doc.workspace_id;
  IF workspace_kind IS NULL THEN RETURN NULL; END IF;
  PERFORM public.assert_financial_document_unlocked(doc.id);
  PERFORM 1 FROM public.statement_semantic_dispatch q WHERE q.document_id = doc.id AND q.dispatch_id = p_dispatch_id AND q.state = 'running' AND q.lease_until > clock_timestamp() FOR UPDATE;
  IF NOT FOUND OR NOT public.statement_semantic_consent_valid(doc.id) THEN
    RAISE EXCEPTION 'semantic_dispatch_or_consent_invalid';
  END IF;
  WITH reps AS (
    SELECT DISTINCT ON (e.grp) e.statement_sequence
    FROM public.semantic_eligible_rows(doc.id) e
    ORDER BY e.grp, e.statement_sequence
  ), eligible AS (
    SELECT statement_sequence FROM reps ORDER BY statement_sequence LIMIT 35
  ), claimed AS (
    INSERT INTO public.statement_semantic_ai_attempts(document_id, source_sha256, statement_sequence, batch_id, related_statement_sequence)
    SELECT doc.id, doc.source_sha256, e.statement_sequence, b, null FROM eligible e
    ON CONFLICT DO NOTHING
    RETURNING statement_sequence, related_statement_sequence
  )
  SELECT jsonb_agg(
    jsonb_build_object(
      'statement_sequence', t.statement_sequence,
      'direction', t.direction::text,
      'narration', left(coalesce(nullif(btrim(t.merchant_raw), ''), t.description, ''), 1500),
      'amount', t.amount::text,
      'currency', t.currency,
      'possible_adjustment', c.related_statement_sequence IS NOT NULL
    ) ORDER BY t.statement_sequence
  ) INTO payload
  FROM claimed c
  JOIN public.transactions t
    ON t.document_id = doc.id AND t.workspace_id = doc.workspace_id AND t.statement_sequence = c.statement_sequence;

  IF payload IS NULL THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('source_sha256', doc.source_sha256, 'batch_id', b, 'workspace_type', workspace_kind, 'rows', payload);
END;
$function$;

-- Copy a saved representative's category to every other uncategorised row of its counterparty group.
create or replace function public.propagate_semantic_group_categories(p_document_id uuid, p_dispatch_id uuid)
returns integer language plpgsql set search_path = '' as $function$
declare doc public.documents%rowtype; n integer;
begin
  select * into doc from public.documents where id = p_document_id and status = 'completed' for update;
  if not found then return 0; end if;
  perform 1 from public.statement_semantic_dispatch q where q.document_id = doc.id and q.dispatch_id = p_dispatch_id and q.state = 'running' and q.lease_until > clock_timestamp();
  if not found or not public.statement_semantic_consent_valid(doc.id) then return 0; end if;
  with reps as (
    select distinct on (public.semantic_group_key(r.direction::text, r.merchant_name, r.merchant_raw))
      public.semantic_group_key(r.direction::text, r.merchant_name, r.merchant_raw) as grp,
      r.category_id, r.category_confidence, r.category_review_required, r.category_rationale, r.ai_model
    from public.transactions r
    join public.statement_semantic_ai_attempts a on a.document_id = doc.id and a.source_sha256 = doc.source_sha256
      and a.statement_sequence = r.statement_sequence and a.completed_at is not null
    where r.document_id = doc.id and r.workspace_id = doc.workspace_id and r.category_id is not null and r.category_source = 'ai'
    order by public.semantic_group_key(r.direction::text, r.merchant_name, r.merchant_raw), r.statement_sequence
  )
  update public.transactions t set
    category_id = reps.category_id, category_source = 'ai',
    category_confidence = reps.category_confidence,
    category_review_required = reps.category_review_required,
    category_rationale = reps.category_rationale,
    ai_provider = coalesce(t.ai_provider, 'cloudflare_workers_ai'),
    ai_model = coalesce(t.ai_model, reps.ai_model)
  from reps
  where t.document_id = doc.id and t.workspace_id = doc.workspace_id and t.category_id is null
    and t.reviewed_at is null and nullif(btrim(t.manual_description), '') is null
    and coalesce(t.category_source, '') not in ('user', 'manual', 'workspace_rule', 'merchant_memory')
    and public.semantic_group_key(t.direction::text, t.merchant_name, t.merchant_raw) = reps.grp;
  get diagnostics n = row_count;
  return n;
end;
$function$;

-- Release claims whose worker died (timeout/crash) so those rows are retried instead of stuck.
create or replace function public.recover_stale_semantic_dispatches(p_document_id uuid default null)
returns integer language plpgsql set search_path = '' as $function$
declare n integer;
begin
  delete from public.statement_semantic_ai_attempts
   where completed_at is null and skipped_at is null
     and attempted_at < now() - interval '15 minutes'
     and (p_document_id is null or document_id = p_document_id);
  update public.statement_semantic_dispatch q set state = 'pending', dispatch_id = null, lease_until = null, updated_at = clock_timestamp()
   where q.state = 'interrupted'
     and (p_document_id is null or q.document_id = p_document_id)
     and not exists (select 1 from public.statement_semantic_ai_attempts a where a.document_id = q.document_id and a.completed_at is null and a.skipped_at is null);
  get diagnostics n = row_count;
  return n;
end;
$function$;

do $$
declare def text; patched text;
begin
  -- finish: "complete" only when no eligible counterparty group remains
  def := pg_get_functiondef('public.finish_statement_semantic_dispatch(uuid,uuid,text)'::regprocedure);
  patched := regexp_replace(def, 'IF p_outcome = ''complete'' AND EXISTS \([\s\S]*?\) THEN\s+next_state := ''pending'';', 'IF p_outcome = ''complete'' AND EXISTS (SELECT 1 FROM public.semantic_eligible_rows(p_document_id)) THEN
    next_state := ''pending'';');
  if patched = def then raise exception 'finish anchor missing'; end if;
  execute patched;

  -- resume: release uncertain claims for retry instead of permanently skipping their rows
  def := pg_get_functiondef('public.resume_statement_semantic_dispatch(uuid,timestamptz)'::regprocedure);
  patched := regexp_replace(def, 'update public\.statement_semantic_ai_attempts set skipped_at=clock_timestamp\(\),skipped_by=auth\.uid\(\)\s+where (document_id=doc\.id and source_sha256=doc\.source_sha256 and completed_at is null and skipped_at is null);', 'delete from public.statement_semantic_ai_attempts where \1;');
  if patched = def then raise exception 'resume anchor missing'; end if;
  execute patched;

  -- single-statement export: include balance, reference and value date
  def := pg_get_functiondef('public.export_statement_transaction_snapshot(uuid,text)'::regprocedure);
  patched := replace(def, '''payment_rail'', t.payment_rail,', '''payment_rail'', t.payment_rail,
    ''running_balance'', t.running_balance::text,
    ''bank_reference'', t.bank_reference,
    ''value_date'', t.value_date,');
  if patched = def then raise exception 'export anchor missing'; end if;
  execute patched;
end $$;

revoke all on function public.semantic_group_key(text,text,text), public.semantic_eligible_rows(uuid),
  public.propagate_semantic_group_categories(uuid,uuid), public.recover_stale_semantic_dispatches(uuid) from public, anon, authenticated;
grant execute on function public.semantic_group_key(text,text,text), public.semantic_eligible_rows(uuid),
  public.propagate_semantic_group_categories(uuid,uuid), public.recover_stale_semantic_dispatches(uuid) to service_role;
