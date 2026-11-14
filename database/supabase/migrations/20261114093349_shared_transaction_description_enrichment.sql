-- Shared AI descriptions based on direction-checked source evidence.
CREATE OR REPLACE FUNCTION public.claim_modal_description_enrichment(p_document_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  job public.processing_jobs%rowtype;
  document public.documents%rowtype;
  rows jsonb;
begin
  select * into job from public.processing_jobs
    where document_id = p_document_id and status = 'completed'
    order by completed_at desc nulls last, id limit 1 for update;
  if not found or job.completed_at is null then return null; end if;
  select * into document from public.documents
    where id = job.document_id and workspace_id = job.workspace_id for update;
  if not found or document.status <> 'completed'
     or document.source_sha256 is null
     or document.extracted_at is distinct from job.completed_at
     or document.processing_version is distinct from 'bankverto-standalone-v1'
     or coalesce(document.statement_metadata->>'review_pending_count', '0') <> '0'
     or not exists (select 1 from public.workspaces where id = job.workspace_id and workspace_type in ('personal', 'ca'))
  then return null; end if;
  select jsonb_agg(to_jsonb(t) order by t.statement_sequence) into rows from (
    select statement_sequence, direction, coalesce(merchant_raw, description, '') as description
    from public.transactions
    where document_id = document.id and workspace_id = document.workspace_id
      and processing_version = 'bankverto-standalone-v1'
      and transaction_label is null and review_required is distinct from false and statement_sequence between 1 and 10000
  ) t;
  if rows is null then return null; end if;
  insert into public.modal_ca_enrichment_claims values (job.id) on conflict do nothing;
  if not found then return null; end if;
  return jsonb_build_object('job_id', job.id, 'source_sha256', document.source_sha256, 'rows', rows);
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_modal_transaction_descriptions(p_job_id uuid, p_source_sha256 text, p_labels jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  job public.processing_jobs%rowtype;
  document public.documents%rowtype;
  saved integer;
begin
  if jsonb_typeof(p_labels) is distinct from 'array' then
    raise exception 'invalid_transaction_descriptions';
  end if;
  if jsonb_array_length(p_labels) not between 1 and 10000 then
    raise exception 'invalid_transaction_descriptions';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_labels) as item(label)
    where jsonb_typeof(label) is distinct from 'object'
       or coalesce(label->>'sequence','') !~ '^[1-9][0-9]{0,4}$'
       or coalesce(label->>'cue','') not in
         ('interest_credit','interest_debit','principal_redemption','deposit_maturity','investment_redemption','dividend_reinvestment','investment_purchase','dividend','loan_proceeds','loan_payment','tax_payment','tax_recovery','tax_refund','bank_fee','bank_fee_refund','refund','reversal_credit','reversal_debit','payroll_credit','payroll_debit','bill_payment','direct_debit','card_purchase','cash_withdrawal','cash_deposit','cheque_deposit','transfer_in','transfer_out','french_transfer_in','french_transfer_out','upi_in','upi_out','zelle_in','zelle_out')
  ) then
    raise exception 'invalid_transaction_descriptions';
  end if;
  if (select count(distinct (label->>'sequence')::integer)
      from jsonb_array_elements(p_labels) as item(label)) <> jsonb_array_length(p_labels) then
    raise exception 'invalid_transaction_descriptions';
  end if;

  select * into job from public.processing_jobs where id = p_job_id for update;
  if not found or job.status <> 'completed' or job.completed_at is null then
    return 0;
  end if;

  select * into document from public.documents
  where id = job.document_id and workspace_id = job.workspace_id for update;
  if not found or document.status <> 'completed'
     or document.source_sha256 is null or document.source_sha256 is distinct from p_source_sha256
     or document.extracted_at is distinct from job.completed_at
     or document.processing_version is distinct from 'bankverto-standalone-v1'
     or coalesce(document.statement_metadata->>'review_pending_count', '0') <> '0'
     or not exists (select 1 from public.workspaces where id = job.workspace_id and workspace_type in ('personal', 'ca'))
  then
    return 0;
  end if;

  perform public.assert_financial_document_unlocked(document.id);

  update public.transactions as t set transaction_label = case item.label->>'cue'
    when 'interest_credit' then 'Bank interest credited'
    when 'interest_debit' then 'Bank interest charged'
    when 'principal_redemption' then 'Principal redemption received'
    when 'deposit_maturity' then 'Deposit proceeds received'
    when 'investment_redemption' then 'Investment redemption proceeds received'
    when 'dividend_reinvestment' then 'Dividend reinvestment'
    when 'investment_purchase' then 'Investment purchase'
    when 'dividend' then 'Dividend received'
    when 'loan_proceeds' then 'Loan proceeds received'
    when 'loan_payment' then 'Loan repayment'
    when 'tax_payment' then 'Tax payment'
    when 'tax_recovery' then 'Tax recovery'
    when 'tax_refund' then 'Tax refund received'
    when 'bank_fee' then 'Bank fee charged'
    when 'bank_fee_refund' then 'Bank fee refunded'
    when 'refund' then 'Refund received'
    when 'reversal_credit' then 'Payment reversal credited'
    when 'reversal_debit' then 'Payment reversal debited'
    when 'payroll_credit' then 'Payroll received'
    when 'payroll_debit' then 'Payroll paid'
    when 'bill_payment' then 'Bill payment'
    when 'direct_debit' then 'Direct debit payment'
    when 'card_purchase' then 'Card purchase'
    when 'cash_withdrawal' then 'Cash withdrawal'
    when 'cash_deposit' then 'Cash deposit'
    when 'cheque_deposit' then 'Cheque deposit'
    when 'transfer_in' then 'Bank transfer received'
    when 'transfer_out' then 'Bank transfer sent'
    when 'french_transfer_in' then 'Bank transfer received'
    when 'french_transfer_out' then 'Bank transfer sent'
    when 'upi_in' then 'UPI payment received'
    when 'upi_out' then 'UPI payment sent'
    when 'zelle_in' then 'Zelle payment received'
    when 'zelle_out' then 'Zelle payment sent'
  end,
  ai_provider = 'cloudflare_workers_ai',
  ai_model = '@cf/qwen/qwen3.8-27b'
  from jsonb_array_elements(p_labels) as item(label)
  where t.document_id = document.id and t.workspace_id = document.workspace_id
    and t.statement_sequence = (item.label->>'sequence')::integer
    and t.processing_version = 'bankverto-standalone-v1'
    and t.transaction_label is null
    and t.review_required is distinct from false
    and ((t.direction = 'credit' and item.label->>'cue' in ('interest_credit','principal_redemption','deposit_maturity','investment_redemption','dividend','loan_proceeds','tax_refund','bank_fee_refund','refund','reversal_credit','payroll_credit','cash_deposit','cheque_deposit','transfer_in','french_transfer_in','upi_in','zelle_in'))
      or (t.direction = 'debit' and item.label->>'cue' in ('interest_debit','dividend_reinvestment','investment_purchase','loan_payment','tax_payment','tax_recovery','bank_fee','reversal_debit','payroll_debit','bill_payment','direct_debit','card_purchase','cash_withdrawal','transfer_out','french_transfer_out','upi_out','zelle_out')));
  get diagnostics saved = row_count;
  return saved;
end;
$function$;

revoke all on function public.claim_modal_description_enrichment(uuid),
  public.save_modal_transaction_descriptions(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.claim_modal_description_enrichment(uuid),
  public.save_modal_transaction_descriptions(uuid,text,jsonb) to service_role;
