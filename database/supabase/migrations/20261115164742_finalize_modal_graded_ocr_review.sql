CREATE OR REPLACE FUNCTION public.finalize_modal_processing_job(p_job_id uuid, p_worker_id text, p_result jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  job public.processing_jobs%rowtype;
  document public.documents%rowtype;
  date_review boolean := p_result->>'status' = 'review'
    and p_result->'issues' = '[{"code":"MISSING_TRANSACTION_DATES"}]'::jsonb;
  graded_review boolean := coalesce(p_result->>'status' = 'review'
    and jsonb_typeof(p_result->'graded_review_rows') = 'array', false);
  source_rows jsonb := case when graded_review then p_result->'graded_review_rows'
                           when date_review then p_result->'date_review_rows'
                           else p_result->'verified_transactions' end;
  financial jsonb := p_result->'financial';
  statement_currency text := coalesce(p_result->>'currency','XXX');
  totals_only boolean := coalesce(financial->>'method' = 'statement_totals', false);
  source_only boolean := coalesce(financial->>'method' = 'source_rows', false);
  unchecked_review boolean := graded_review and coalesce(jsonb_typeof(financial) = 'null', true);
  evidence_conflict boolean := graded_review and exists (
    select 1 from jsonb_array_elements(coalesce(p_result->'issues', '[]'::jsonb)) issue
    where issue->>'code' in ('BALANCE_CHAIN_MISMATCH', 'AMBIGUOUS_BALANCE_ANCHORS',
      'TRANSACTION_COUNT_MISMATCH', 'TRANSACTION_TOTAL_MISMATCH', 'CONFLICTING_TRANSACTION_SUMMARIES')
  );
  ledger_rows jsonb;
  pending_rows jsonb;
  review_metadata jsonb;
  page_count integer;
  saved_count integer;
begin
  select * into job from public.processing_jobs where id=p_job_id for update;
  if job.id is null or job.status <> 'processing'
     or p_worker_id is null or p_worker_id not like 'modal-ocr:%'
     or job.worker_id is distinct from p_worker_id
     or job.lease_until is null or job.lease_until <= now() then
    raise exception 'processing_lease_lost';
  end if;

  select * into document from public.documents
  where id=job.document_id and workspace_id=job.workspace_id for update;
  if document.id is null or document.source_sha256 is null
     or document.source_sha256 is distinct from p_result->>'sha256' then
    raise exception 'source_checksum_mismatch';
  end if;

  if p_result->>'schema' is distinct from 'bankverto-standalone-v1'
     or (not graded_review and date_review is distinct from true and (
       p_result->>'status' is distinct from 'verified'
       or p_result->'issues' is distinct from '[]'::jsonb))
     or jsonb_typeof(source_rows) is distinct from 'array'
     or jsonb_typeof(p_result->'pages') is distinct from 'array'
     or coalesce(financial->>'method','running_balance') not in ('running_balance','statement_totals','source_rows')
     or ((totals_only or source_only) and date_review)
     or (not unchecked_review and coalesce(financial->>'printed_order','') not in ('ascending','descending'))
     or (not unchecked_review and not source_only and (
         coalesce(financial->>'opening','') !~ '^-?[0-9]{1,16}[.][0-9]{2}$'
         or coalesce(financial->>'closing','') !~ '^-?[0-9]{1,16}[.][0-9]{2}$'))
     or (source_only and (financial ? 'opening' or financial ? 'closing') and (
         coalesce(financial->>'opening','') !~ '^-?[0-9]{1,16}[.][0-9]{2}$'
         or coalesce(financial->>'closing','') !~ '^-?[0-9]{1,16}[.][0-9]{2}$')) then
    raise exception 'invalid_modal_result';
  end if;

  if statement_currency !~ '^[A-Z]{3}$' then
    raise exception 'invalid_modal_currency';
  end if;

  page_count := jsonb_array_length(p_result->'pages');
  if page_count not between 1 and 200 or jsonb_array_length(source_rows) not between 1 and 4000 then
    raise exception 'invalid_modal_result_size';
  end if;

  if exists (
    select 1 from jsonb_array_elements(source_rows) as input(row)
    where jsonb_typeof(row) is distinct from 'object'
       or (
         coalesce(row->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
         and ((date_review is true and row->'source'->'date' = '[]'::jsonb)
              or (graded_review and row->'needs_review' = 'true'::jsonb
                  and row->'review_fields' ? 'transaction_date')) is not true
       )
       or (
         coalesce(row->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
         and row->'date' is distinct from 'null'::jsonb
       )
       or length(trim(coalesce(row->>'description',''))) not between 1 and 8192
       or (coalesce(row->>'direction','') not in ('credit','debit')
           and (unchecked_review and row->'direction' = 'null'::jsonb
               and row->'review_fields' ? 'direction') is not true)
       or (unchecked_review and (row->'needs_review' = 'true'::jsonb) is not true)
       or ((row->'needs_review' = 'true'::jsonb) is true and (
           not graded_review or jsonb_typeof(row->'review_fields') is distinct from 'array'
           or row->'review_fields' = '[]'::jsonb
           or not (row->'review_fields' <@ '["column_roles","direction","transaction_date"]'::jsonb)
           or coalesce(row->>'review_reason','') not in (
               'ocr_row_unverified','algebraic_amount_healed_from_balance','unverified_balance_transition',
               'transaction_date_unverified','transaction_direction_unverified')))
       or coalesce(row->>'amount','') !~ '^[0-9]{1,16}[.][0-9]{2}$'
       or ((totals_only or source_only) and row->'balance' is distinct from 'null'::jsonb)
       or (not totals_only and not source_only and (
          (not unchecked_review or row->'balance' is distinct from 'null'::jsonb)
          and coalesce(row->>'balance','') !~ '^-?[0-9]{1,16}[.][0-9]{2}$'))
       or coalesce(row->>'page','') !~ '^[1-9][0-9]{0,2}$'
       or jsonb_typeof(row->'source') is distinct from 'object'
  ) then
    raise exception 'invalid_modal_transaction';
  end if;

  if exists (
    with entries as (
      select row, ordinal, (row->>'amount')::numeric as amount,
        (row->>'balance')::numeric as balance,
        (row->>'date')::date as txn_date,
        case when financial->>'printed_order'='descending' then -ordinal else ordinal end as sequence
      from jsonb_array_elements(source_rows) with ordinality as input(row,ordinal)
    ), reconciled as (
      select *, max(txn_date) over (order by sequence rows between unbounded preceding and 1 preceding) as previous_date,
        (financial->>'opening')::numeric +
        sum(case when row->>'direction'='credit' then amount else -amount end)
          over (order by sequence rows unbounded preceding) as expected_balance,
        row_number() over (order by sequence desc) as reverse_position
      from entries
    )
    select 1 from reconciled
    where amount <= 0 or amount >= 10000000000000000
       or abs(balance) >= 10000000000000000 or (row->>'page')::integer > page_count
       or (not unchecked_review and (
           (not totals_only and not source_only and expected_balance <> balance) or txn_date < previous_date
           or (reverse_position=1 and expected_balance <> (financial->>'closing')::numeric)))
  ) then
    raise exception 'modal_balance_reconciliation_failed';
  end if;

  if totals_only then
    if exists (
      select 1 from (values ('debit'),('credit')) as roles(role)
      where coalesce(financial->'counts'->>role,'') !~ '^[0-9]{1,5}$'
        or coalesce(financial->'totals'->>role,'') !~ '^[0-9]{1,20}[.][0-9]{2}$'
    ) then
      raise exception 'invalid_modal_statement_totals';
    end if;

    if exists (
      select 1 from (values ('debit'),('credit')) as roles(role)
      left join lateral (
        select count(*) as row_count, coalesce(sum((row->>'amount')::numeric),0) as amount
        from jsonb_array_elements(source_rows) as input(row)
        where row->>'direction' = role
      ) as extracted on true
      where extracted.row_count <> (financial->'counts'->>role)::integer
        or extracted.amount <> (financial->'totals'->>role)::numeric
    ) then
      raise exception 'modal_statement_totals_mismatch';
    end if;
  end if;

  -- Use explicit narration cues for the two unambiguous bank events.
  -- The existing CA enrichment can label other supported events afterwards.
  with formatted_rows as (
    select ordinal, jsonb_build_object(
    'transaction_date',row->>'date','description',row->>'description',
    'merchant_raw',row->>'description','amount',row->>'amount',
    'running_balance',row->>'balance','direction',row->>'direction',
    'currency',statement_currency,'source_page',(row->>'page')::integer,
    'source_row',ordinal,'statement_sequence',ordinal,'confidence',
      case when coalesce(row->>'confidence','') ~ '^(0([.][0-9]+)?|1([.]0+)?)$'
           then (row->>'confidence')::numeric else 1 end,
    'extraction_evidence',(row->'source') || jsonb_strip_nulls(jsonb_build_object(
      'source_row_index',row->'source_row_index','evidence_token_ids',row->'evidence_token_ids',
      'raw_text',row->'raw_text','bbox',row->'bbox','confidence',row->'confidence',
      'balance_verified',row->'balance_verified','corrections',row->'corrections',
      'review_reason',row->'review_reason',
      'printed_transaction_date', (
        select string_agg(token->>'text', ' ' order by position)
        from jsonb_array_elements(coalesce(row->'source'->'date', '[]'::jsonb))
          with ordinality as printed(token,position)
      )
    )), 'review_required',true,
    'review_reason', row->>'review_reason',
    'review_pending_fields', case when row->'needs_review' = 'true'::jsonb then row->'review_fields'
        when row->>'date' is null then '["transaction_date"]'::jsonb end,
    'transaction_label',event.label,'category_id',category.id,
    'category_source',case when category.id is not null then 'deterministic_event' end,
    'category_rationale',case when category.id is not null then 'Explicit bank narration' end,
    'category_review_required',category.id is null,'processing_version','bankverto-standalone-v1',
    'extraction_pipeline_version','docling-fast'
    ) as entry
    from jsonb_array_elements(source_rows) with ordinality as input(row,ordinal)
    cross join lateral (
      select case
        when row->>'description' ~* '^interest (paid|received|credit|debit)([[:space:][:punct:]]|$)' then 'Bank interest'
        when row->>'description' ~* '^tax recovery([[:space:][:punct:]]|$)' then 'Tax recovery'
      end as label
    ) event
    left join lateral (
      select c.id from public.categories c
      where c.workspace_id is null and (
        (event.label='Bank interest' and row->>'direction'='credit' and c.name='Income' and c.kind='income')
        or (event.label='Tax recovery' and row->>'direction'='debit' and c.name='Taxes & Government' and c.kind='expense')
      )
      order by c.id limit 1
    ) category on true
  )
  select coalesce(jsonb_agg(entry - 'review_pending_fields' order by ordinal)
                    filter (where entry->>'review_pending_fields' is null), '[]'::jsonb),
         coalesce(jsonb_agg(entry || jsonb_build_object(
           'review_fields', (entry->'review_pending_fields') || '["financial"]'::jsonb
         ) order by ordinal) filter (where entry->>'review_pending_fields' is not null), '[]'::jsonb)
  into ledger_rows, pending_rows
  from formatted_rows;

  if date_review is true and not graded_review and (jsonb_array_length(ledger_rows) = 0
       or jsonb_array_length(pending_rows) = 0) then
    raise exception 'invalid_modal_date_review';
  end if;

  if graded_review and jsonb_array_length(pending_rows) = 0 then
    raise exception 'invalid_modal_graded_review';
  end if;

  review_metadata := jsonb_build_object(
    'balance_reconciliation',financial,'currency',statement_currency
  );
  if totals_only then
    review_metadata := review_metadata || jsonb_build_object(
      'layout_induction_pages', (
        select count(*) from jsonb_array_elements(p_result->'pages') page
        where page->>'interpretation'='hybrid-layout-induction'
      )
    );
  end if;
  if source_only or unchecked_review then
    review_metadata := review_metadata || jsonb_build_object(
      'extraction_quality', jsonb_build_object('missing_checks', case when source_only
        then '["running_balance_chain","row_coverage"]'::jsonb else '["row_coverage"]'::jsonb end)
    );
  end if;
  if date_review is true or graded_review then
    review_metadata := review_metadata || jsonb_build_object(
      'opening_balance', financial->>'opening', 'closing_balance', financial->>'closing',
      'source_row_count', jsonb_array_length(source_rows),
      'verified_row_count', jsonb_array_length(ledger_rows),
      'review_pending_rows', pending_rows, 'review_pending_count', jsonb_array_length(pending_rows),
      'review_source_expires_at', now()+interval '7 days',
      'review_evidence_conflict', evidence_conflict
    );
  end if;

  saved_count := public.finalize_document_processing(job.document_id,job.workspace_id,page_count,ledger_rows);
  if saved_count is distinct from jsonb_array_length(ledger_rows) then
    raise exception 'transaction_count_mismatch';
  end if;

  update public.documents set status='completed', password_required=false,
    error_code=null, error_message=null, extracted_at=now(), extraction_engine='opendataloader',
    processing_version='bankverto-standalone-v1', extraction_pipeline_version='docling-fast',
    statement_metadata=review_metadata
  where id=job.document_id and workspace_id=job.workspace_id;

  update public.processing_jobs set status='completed', stage='completed', progress=100, completed_at=now(),
    error_code=null, error_message=null, input_secret_ciphertext=null, input_secret_nonce=null,
    input_secret_expires_at=null, lease_until=null, worker_id=null
  where id=job.id;

  if statement_currency='XXX' and exists (select 1 from public.workspaces where id=job.workspace_id and workspace_type='ca') then
    insert into public.ca_reconciliation_items(workspace_id,transaction_id,status,note)
    select workspace_id,id,'open','Currency could not be established from the source'
    from public.transactions where document_id=job.document_id and workspace_id=job.workspace_id;
  end if;

  return saved_count;
end;
$function$;

REVOKE ALL ON FUNCTION public.finalize_modal_processing_job(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_modal_processing_job(uuid,text,jsonb) TO service_role;

-- The existing confirmation RPC inserts a row and then shrinks the draft.
-- A rejected draft update rolls back the insert in the same transaction.
CREATE FUNCTION public.guard_modal_conflicting_statement_review()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $guard$
BEGIN
  IF OLD.status::text = 'completed' AND NEW.status::text = 'completed'
     AND OLD.statement_metadata->'review_evidence_conflict' = 'true'::jsonb
     AND jsonb_array_length(coalesce(NEW.statement_metadata->'review_pending_rows', '[]'::jsonb))
       < jsonb_array_length(OLD.statement_metadata->'review_pending_rows')
     AND OLD.extracted_at IS NOT DISTINCT FROM NEW.extracted_at THEN
    RAISE EXCEPTION 'statement_source_evidence_conflict';
  END IF;
  RETURN NEW;
END;
$guard$;

REVOKE ALL ON FUNCTION public.guard_modal_conflicting_statement_review() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER modal_conflicting_statement_review_guard
BEFORE UPDATE OF statement_metadata ON public.documents
FOR EACH ROW EXECUTE FUNCTION public.guard_modal_conflicting_statement_review();
