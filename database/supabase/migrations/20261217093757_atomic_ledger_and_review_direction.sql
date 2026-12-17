-- Atomic ledger finalization and missing-direction repair.
--
-- 1. The worker now sends every ledger row in ONE finalize call, so a statement is never
--    'completed' while rows are still being written. PostgREST hoists a function-level
--    statement_timeout, which lifts the 8s API role limit for these two writers only.
-- 2. `NULL NOT IN (...)` is NULL, so a row with no debit/credit direction was never flagged
--    for review and confirming it silently saved a DEBIT.
do $migration$
declare
  target record;
  body text;
begin
  for target in
    select * from (values
      ('public.finalize_cloudflare_statement_checkpoints(uuid,text,text,integer,jsonb,jsonb)'),
      ('public.finalize_native_statement_with_balances(uuid,text,text,text,jsonb,jsonb)')
    ) v(fn)
  loop
    if to_regprocedure(target.fn) is not null then
      execute format('alter function %s set statement_timeout = %L', target.fn, '120s');
    end if;
  end loop;

  for target in
    select * from (values
      ('public.finalize_cloudflare_statement_checkpoints(uuid,text,text,integer,jsonb,jsonb)',
       $a$item->>'direction' NOT IN ('debit', 'credit')$a$,
       $b$coalesce(item->>'direction', '') NOT IN ('debit', 'credit')$b$),
      ('public.append_statement_transactions_chunk(uuid,uuid,text,jsonb,integer)',
       $a$item->>'direction' NOT IN ('debit', 'credit')$a$,
       $b$coalesce(item->>'direction', '') NOT IN ('debit', 'credit')$b$),
      ('public.complete_ai_statement_review_row(uuid,integer,text,text,text,text,text)',
       $a$IF p_date IS NOT NULL AND (p_date::date$a$,
       $b$IF coalesce(v_candidate->>'direction', p_direction, '') NOT IN ('debit', 'credit') THEN RAISE EXCEPTION 'source_confirmation_required'; END IF;
 IF p_date IS NOT NULL AND (p_date::date$b$),
      ('public.complete_statement_review_row(uuid,integer,text,text,boolean,text)',
       $a$IF p_date IS NOT NULL AND (p_date::date$a$,
       $b$IF coalesce(v_candidate->>'direction', p_direction, '') NOT IN ('debit', 'credit') THEN RAISE EXCEPTION 'source_confirmation_required'; END IF;
 IF p_date IS NOT NULL AND (p_date::date$b$)
    ) v(fn, needle, replacement)
  loop
    if to_regprocedure(target.fn) is null then continue; end if;
    body := pg_get_functiondef(to_regprocedure(target.fn));
    if position(target.needle in body) = 0 then
      raise exception 'patch anchor missing in %', target.fn;
    end if;
    execute replace(body, target.needle, target.replacement);
  end loop;
end
$migration$;

-- Ask for the direction on rows that are already waiting for review.
do $backfill$
declare
  d record;
begin
  for d in
    select id, statement_metadata -> 'review_pending_rows' as pending
    from public.documents
    where jsonb_typeof(statement_metadata -> 'review_pending_rows') = 'array'
      and exists (
        select 1 from jsonb_array_elements(statement_metadata -> 'review_pending_rows') r
        where coalesce(r ->> 'direction', '') not in ('debit', 'credit')
          and not coalesce(r -> 'review_pending_fields', '[]'::jsonb) ? 'direction'
      )
  loop
    begin
      update public.documents
      set statement_metadata = jsonb_set(statement_metadata, '{review_pending_rows}', (
        select jsonb_agg(
          case when coalesce(r ->> 'direction', '') not in ('debit', 'credit')
                 and not coalesce(r -> 'review_pending_fields', '[]'::jsonb) ? 'direction'
            then r || jsonb_build_object(
              'review_pending_fields', coalesce(r -> 'review_pending_fields', '[]'::jsonb) || '["direction"]'::jsonb,
              'review_fields', coalesce(r -> 'review_fields', '[]'::jsonb) || '["direction"]'::jsonb)
            else r end
          order by o)
        from jsonb_array_elements(d.pending) with ordinality x(r, o)
      ))
      where id = d.id;
    exception when others then
      -- A signed-off or period-locked statement stays untouched.
      raise notice 'review direction backfill skipped for %: %', d.id, sqlerrm;
    end;
  end loop;
end
$backfill$;
