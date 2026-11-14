CREATE OR REPLACE FUNCTION public.save_modal_gemma_transaction_descriptions(p_job_id uuid, p_source_sha256 text, p_labels jsonb)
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
       or coalesce(label->>'cue','') !~ '^[a-z][a-z0-9_]{1,44}$'
       or (label ? 'inferred_by_model' and jsonb_typeof(label->'inferred_by_model') <> 'boolean')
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

  with taxonomy(cue, flow, description) as (
    values
      ('upi_lite_load', 'debit', 'UPI Lite balance top-up'),
      ('upi_lite_unload', 'credit', 'UPI Lite balance returned'),
      ('wallet_load', 'debit', 'Wallet balance top-up'),
      ('wallet_withdrawal', 'credit', 'Wallet balance transferred to bank'),
      ('upi_autopay', 'debit', 'UPI AutoPay debit'),
      ('upi_refund', 'credit', 'UPI refund received'),
      ('neft_return', 'credit', 'NEFT transfer returned'),
      ('rtgs_return', 'credit', 'RTGS transfer returned'),
      ('imps_return', 'credit', 'IMPS transfer reversed'),
      ('atm_reversal', 'credit', 'Cash withdrawal reversed'),
      ('mandate_return_fee', 'debit', 'Mandate return fee charged'),
      ('cheque_return_fee', 'debit', 'Cheque return fee charged'),
      ('minimum_balance_fee', 'debit', 'Minimum balance fee charged'),
      ('card_annual_fee', 'debit', 'Card annual fee charged'),
      ('loan_processing_fee', 'debit', 'Loan processing fee charged'),
      ('loan_prepayment', 'debit', 'Loan prepayment'),
      ('loan_penal_charge', 'debit', 'Loan penalty charged'),
      ('property_tax', 'debit', 'Municipal or property tax payment'),
      ('customs_duty', 'debit', 'Customs duty payment'),
      ('stamp_duty', 'debit', 'Stamp duty payment'),
      ('gst_interest', 'debit', 'GST interest payment'),
      ('gst_late_fee', 'debit', 'GST late fee payment'),
      ('export_incentive', 'credit', 'Export incentive received'),
      ('export_receipt', 'credit', 'Export proceeds received'),
      ('import_payment', 'debit', 'Import invoice payment'),
      ('ipo_application', 'debit', 'IPO application or allotment debit'),
      ('ipo_refund', 'credit', 'IPO application refund received'),
      ('ppf_contribution', 'debit', 'Public Provident Fund contribution'),
      ('ppf_maturity', 'credit', 'Public Provident Fund proceeds received'),
      ('sgb_interest', 'credit', 'Sovereign Gold Bond interest credited'),
      ('sgb_redemption', 'credit', 'Sovereign Gold Bond redemption received'),
      ('bond_coupon', 'credit', 'Bond coupon received'),
      ('capital_infusion', 'credit', 'Capital contribution received'),
      ('drawings', 'debit', 'Owner drawings'),
      ('reimbursement_credit', 'credit', 'Reimbursement received'),
      ('reimbursement_debit', 'debit', 'Reimbursement paid'),
      ('security_deposit_paid', 'debit', 'Security deposit paid'),
      ('security_deposit_refund', 'credit', 'Security deposit refunded'),
      ('utility_payment', 'debit', 'Utility bill payment'),
      ('telecom_recharge', 'debit', 'Mobile recharge'),
      ('payout', 'credit', 'Platform payout received'),
      ('gst_payment', 'debit', 'GST payment'),
      ('gst_refund', 'credit', 'GST refund received'),
      ('tds_payment', 'debit', 'Withholding tax remittance'),
      ('tds_deduction', 'debit', 'TDS deducted'),
      ('advance_tax', 'debit', 'Advance income tax payment'),
      ('self_assessment_tax', 'debit', 'Self-assessment income tax payment'),
      ('epf_contribution', 'debit', 'Provident fund contribution'),
      ('epf_withdrawal', 'credit', 'Provident fund withdrawal received'),
      ('esi_contribution', 'debit', 'Employee State Insurance contribution'),
      ('professional_tax', 'debit', 'Professional tax payment'),
      ('pension_contribution', 'debit', 'National Pension System contribution'),
      ('pension_received', 'credit', 'Pension received'),
      ('deposit_opening', 'debit', 'Deposit principal placed'),
      ('deposit_sweep_in', 'credit', 'Deposit sweep proceeds received'),
      ('deposit_sweep_out', 'debit', 'Funds swept into term deposit'),
      ('deposit_interest', 'credit', 'Deposit interest credited'),
      ('sip_investment', 'debit', 'Mutual fund SIP contribution'),
      ('loan_emi', 'debit', 'Loan EMI payment'),
      ('loan_principal', 'debit', 'Loan principal repaid'),
      ('loan_interest', 'debit', 'Loan interest paid'),
      ('credit_card_bill', 'debit', 'Credit card bill payment'),
      ('cheque_payment', 'debit', 'Cheque payment'),
      ('cheque_return_debit', 'debit', 'Cheque deposit reversed'),
      ('cheque_return_credit', 'credit', 'Cheque payment reversed'),
      ('bbps_payment', 'debit', 'Bharat BillPay payment'),
      ('netc_recharge', 'debit', 'FASTag balance top-up'),
      ('netc_toll', 'debit', 'Toll payment'),
      ('insurance_premium', 'debit', 'Insurance premium paid'),
      ('insurance_claim', 'credit', 'Insurance claim proceeds received'),
      ('supplier_payment', 'debit', 'Supplier payment'),
      ('invoice_receipt', 'credit', 'Customer invoice payment received'),
      ('rent_paid', 'debit', 'Rent payment'),
      ('rent_received', 'credit', 'Rent received'),
      ('merchant_settlement', 'credit', 'Merchant settlement received'),
      ('subsidy_received', 'credit', 'Subsidy received'),
      ('apbs_credit', 'credit', 'APBS credit received'),
      ('aeps_cash', 'debit', 'AePS cash withdrawal'),
      ('nach_debit', 'debit', 'Automated debit'),
      ('nach_credit', 'credit', 'Automated credit'),
      ('neft_out', 'debit', 'NEFT transfer sent'),
      ('neft_in', 'credit', 'NEFT transfer received'),
      ('imps_out', 'debit', 'IMPS transfer sent'),
      ('imps_in', 'credit', 'IMPS transfer received'),
      ('rtgs_out', 'debit', 'RTGS transfer sent'),
      ('rtgs_in', 'credit', 'RTGS transfer received'),
      ('upi_reversal', 'credit', 'UPI reversal credited'),
      ('interest_credit', 'credit', 'Bank interest credited'),
      ('interest_debit', 'debit', 'Bank interest charged'),
      ('principal_redemption', 'credit', 'Principal redemption received'),
      ('deposit_maturity', 'credit', 'Deposit proceeds received'),
      ('investment_redemption', 'credit', 'Investment redemption proceeds received'),
      ('dividend_reinvestment', 'debit', 'Dividend reinvestment'),
      ('investment_purchase', 'debit', 'Investment purchase'),
      ('dividend', 'credit', 'Dividend received'),
      ('loan_proceeds', 'credit', 'Loan proceeds received'),
      ('loan_payment', 'debit', 'Loan repayment'),
      ('tax_payment', 'debit', 'Tax payment'),
      ('tax_recovery', 'debit', 'Tax recovery'),
      ('tax_refund', 'credit', 'Tax refund received'),
      ('bank_fee', 'debit', 'Bank fee charged'),
      ('bank_fee_refund', 'credit', 'Bank fee refunded'),
      ('refund', 'credit', 'Refund received'),
      ('reversal_credit', 'credit', 'Payment reversal credited'),
      ('reversal_debit', 'debit', 'Payment reversal debited'),
      ('payroll_credit', 'credit', 'Payroll received'),
      ('payroll_debit', 'debit', 'Payroll paid'),
      ('bill_payment', 'debit', 'Bill payment'),
      ('direct_debit', 'debit', 'Direct debit payment'),
      ('card_purchase', 'debit', 'Card purchase'),
      ('cash_withdrawal', 'debit', 'Cash withdrawal'),
      ('cash_deposit', 'credit', 'Cash deposit'),
      ('cheque_deposit', 'credit', 'Cheque deposit'),
      ('transfer_in', 'credit', 'Bank transfer received'),
      ('transfer_out', 'debit', 'Bank transfer sent'),
      ('french_transfer_in', 'credit', 'Bank transfer received'),
      ('french_transfer_out', 'debit', 'Bank transfer sent'),
      ('upi_in', 'credit', 'UPI payment received'),
      ('upi_out', 'debit', 'UPI payment sent'),
      ('zelle_in', 'credit', 'Zelle payment received'),
      ('zelle_out', 'debit', 'Zelle payment sent')
  )
  update public.transactions as t
  set transaction_label = taxonomy.description,
      ai_provider = case when item.label->'inferred_by_model' = 'true'::jsonb then 'cloudflare_workers_ai' end,
      ai_model = case when item.label->'inferred_by_model' = 'true'::jsonb then '@cf/google/gemma-4-26b-a4b-it' end
  from jsonb_array_elements(p_labels) as item(label)
  join taxonomy on taxonomy.cue = item.label->>'cue'
  where t.document_id = document.id and t.workspace_id = document.workspace_id
    and t.statement_sequence = (item.label->>'sequence')::integer
    and t.direction::text = taxonomy.flow
    and t.processing_version = 'bankverto-standalone-v1'
    and t.transaction_label is null
    and t.review_required is distinct from false;
  get diagnostics saved = row_count;
  return saved;
end;
$function$;

revoke all on function public.save_modal_gemma_transaction_descriptions(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.save_modal_gemma_transaction_descriptions(uuid,text,jsonb) to service_role;
