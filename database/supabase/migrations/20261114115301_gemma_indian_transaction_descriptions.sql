CREATE OR REPLACE FUNCTION public.claim_modal_gemma_transaction_enrichment(p_document_id uuid)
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
      and (transaction_label is null
        or (category_id is null and category_source is null and category_review_required))
      and review_required is distinct from false and statement_sequence between 1 and 10000
  ) t;
  if rows is null then return null; end if;
  insert into public.modal_ca_enrichment_claims values (job.id) on conflict do nothing;
  if not found then return null; end if;
  return jsonb_build_object('job_id', job.id, 'source_sha256', document.source_sha256, 'rows', rows);
end;
$function$;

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
      ('pharmacy_payment', 'debit', 'Pharmacy purchase'),
      ('diagnostics_payment', 'debit', 'Diagnostic test payment'),
      ('childcare_payment', 'debit', 'Childcare or preschool fees paid'),
      ('tuition_refund', 'credit', 'Education fee refund received'),
      ('fuel_purchase', 'debit', 'Fuel purchase'),
      ('ev_charging', 'debit', 'Electric vehicle charging payment'),
      ('transit_pass', 'debit', 'Public transport pass payment'),
      ('parking_payment', 'debit', 'Parking fee paid'),
      ('society_maintenance', 'debit', 'Housing society maintenance paid'),
      ('hotel_payment', 'debit', 'Accommodation payment'),
      ('meal_delivery', 'debit', 'Food delivery payment'),
      ('retail_refund', 'credit', 'Retail purchase refunded'),
      ('insurance_premium_refund', 'credit', 'Insurance premium refunded'),
      ('payroll_reversal', 'credit', 'Payroll payment returned'),
      ('salary_bonus', 'credit', 'Employment bonus received'),
      ('contractor_payment', 'debit', 'Contractor payment'),
      ('audit_fee_refund', 'credit', 'Professional fee refund received'),
      ('freight_payment', 'debit', 'Freight or delivery invoice paid'),
      ('equipment_purchase', 'debit', 'Equipment purchase payment'),
      ('equipment_sale', 'credit', 'Equipment sale proceeds received'),
      ('merchant_reserve_held', 'debit', 'Merchant reserve withheld'),
      ('merchant_reserve_released', 'credit', 'Merchant reserve released'),
      ('invoice_financing_repayment', 'debit', 'Invoice financing repayment'),
      ('bank_guarantee_margin', 'debit', 'Bank guarantee margin deposited'),
      ('bank_guarantee_margin_release', 'credit', 'Bank guarantee margin released or refunded'),
      ('escrow_funding', 'debit', 'Escrow funding payment'),
      ('escrow_release', 'credit', 'Escrow proceeds received'),
      ('fc_remittance_fee', 'debit', 'International remittance fee charged'),
      ('mandate_setup_fee', 'debit', 'Mandate setup fee charged'),
      ('card_replacement_fee', 'debit', 'Replacement card fee charged'),
      ('surcharge', 'debit', 'Payment surcharge charged'),
      ('surcharge_refund', 'credit', 'Payment surcharge refunded'),
      ('deposit_premature', 'credit', 'Proceeds from early deposit closure received'),
      ('tax_demand', 'debit', 'Income tax demand payment'),
      ('municipal_fee', 'debit', 'Municipal licence or permit fee paid'),
      ('nps_withdrawal', 'credit', 'National Pension System withdrawal received'),
      ('mf_distribution', 'credit', 'Mutual fund distribution received'),
      ('mf_switch_in', 'debit', 'Mutual fund switch-in purchase'),
      ('mf_switch_out', 'credit', 'Mutual fund switch-out proceeds'),
      ('retail_purchase', 'debit', 'Retail purchase'),
      ('entertainment_payment', 'debit', 'Entertainment ticket payment'),
      ('personal_care', 'debit', 'Personal care payment'),
      ('own_transfer_in', 'credit', 'Transfer received from own account'),
      ('own_transfer_out', 'debit', 'Transfer sent to own account'),
      ('domestic_remittance_in', 'credit', 'Domestic remittance received'),
      ('foreign_remittance_in', 'credit', 'Foreign remittance received'),
      ('foreign_remittance_out', 'debit', 'Foreign remittance sent'),
      ('cash_handling_fee', 'debit', 'Cash handling fee charged'),
      ('payment_gateway_fee', 'debit', 'Payment processing fee charged'),
      ('loan_interest_subvention', 'credit', 'Interest subsidy received'),
      ('merchant_cash_deposit', 'credit', 'Cash collections deposited'),
      ('cash_on_delivery', 'credit', 'Cash-on-delivery settlement received'),
      ('international_card_fee', 'debit', 'International card fee charged'),
      ('gst_cash_ledger', 'debit', 'GST cash ledger deposit'),
      ('gst_cash_ledger_refund', 'credit', 'GST cash ledger refund received'),
      ('income_tax_refund', 'credit', 'Income tax refund received'),
      ('tds_interest', 'debit', 'TDS interest payment'),
      ('tds_late_fee', 'debit', 'TDS late fee payment'),
      ('salary_advance', 'debit', 'Employee advance paid'),
      ('supplier_advance', 'debit', 'Supplier advance paid'),
      ('customer_advance', 'credit', 'Customer advance received'),
      ('supplier_refund', 'credit', 'Supplier refund received'),
      ('customer_refund', 'debit', 'Customer refund paid'),
      ('supplier_credit_note', 'credit', 'Supplier credit-note refund received'),
      ('factoring_proceeds', 'credit', 'Invoice financing proceeds received'),
      ('fx_purchase', 'debit', 'Foreign currency purchased'),
      ('fx_sale', 'credit', 'Foreign currency sale proceeds received'),
      ('forex_markup', 'debit', 'Foreign exchange markup charged'),
      ('lc_fee', 'debit', 'Letter of credit fee charged'),
      ('guarantee_fee', 'debit', 'Bank guarantee fee charged'),
      ('od_interest', 'debit', 'Overdraft or cash-credit interest charged'),
      ('pos_chargeback_credit', 'credit', 'Card chargeback credited'),
      ('pos_chargeback_debit', 'debit', 'Card chargeback debited'),
      ('reward_credit', 'credit', 'Cashback received'),
      ('reward_reversal', 'debit', 'Cashback reversed'),
      ('esop_purchase', 'debit', 'Employee stock option exercise payment'),
      ('demat_fee', 'debit', 'Demat fee charged'),
      ('brokerage', 'debit', 'Brokerage fee charged'),
      ('school_fees', 'debit', 'Education fee payment'),
      ('medical_bill', 'debit', 'Medical bill payment'),
      ('internet_subscription', 'debit', 'Subscription payment'),
      ('professional_fees', 'debit', 'Professional fee payment'),
      ('professional_receipt', 'credit', 'Professional fee received'),
      ('groceries_payment', 'debit', 'Grocery purchase'),
      ('restaurant_payment', 'debit', 'Dining bill payment'),
      ('travel_payment', 'debit', 'Travel ticket payment'),
      ('home_repair', 'debit', 'Home maintenance payment'),
      ('donation_paid', 'debit', 'Donation paid'),
      ('upi_lite_load', 'debit', 'UPI Lite balance top-up'),
      ('upi_lite_unload', 'credit', 'UPI Lite balance returned'),
      ('wallet_load', 'debit', 'Wallet balance top-up'),
      ('wallet_withdrawal', 'credit', 'Wallet balance transferred to bank'),
      ('upi_autopay', 'debit', 'UPI AutoPay debit'),
      ('upi_refund', 'credit', 'UPI refund received'),
      ('upi_refund_debit', 'debit', 'UPI refund sent'),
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
      ('upi_reversal_debit', 'debit', 'UPI reversal debited'),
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
  ), category_mapping(cue, name, kind) as (
    values
      ('advance_tax', 'Taxes & Government', 'expense'),
      ('aeps_cash', 'Cash & ATM', 'expense'),
      ('atm_reversal', 'Refunds & Reversals', 'transfer'),
      ('audit_fee_refund', 'Refunds & Reversals', 'transfer'),
      ('bank_fee', 'Fees & Charges', 'expense'),
      ('bank_fee_refund', 'Refunds & Reversals', 'transfer'),
      ('bond_coupon', 'Income', 'income'),
      ('brokerage', 'Fees & Charges', 'expense'),
      ('card_annual_fee', 'Fees & Charges', 'expense'),
      ('card_replacement_fee', 'Fees & Charges', 'expense'),
      ('cash_handling_fee', 'Fees & Charges', 'expense'),
      ('cash_withdrawal', 'Cash & ATM', 'expense'),
      ('cheque_return_credit', 'Refunds & Reversals', 'transfer'),
      ('cheque_return_debit', 'Refunds & Reversals', 'transfer'),
      ('cheque_return_fee', 'Fees & Charges', 'expense'),
      ('customer_refund', 'Refunds & Reversals', 'transfer'),
      ('customs_duty', 'Taxes & Government', 'expense'),
      ('demat_fee', 'Fees & Charges', 'expense'),
      ('deposit_interest', 'Income', 'income'),
      ('diagnostics_payment', 'Healthcare', 'expense'),
      ('dividend', 'Income', 'income'),
      ('dividend_reinvestment', 'Investments', 'transfer'),
      ('entertainment_payment', 'Entertainment', 'expense'),
      ('esop_purchase', 'Investments', 'transfer'),
      ('ev_charging', 'Transport', 'expense'),
      ('export_receipt', 'Income', 'income'),
      ('fc_remittance_fee', 'Fees & Charges', 'expense'),
      ('forex_markup', 'Fees & Charges', 'expense'),
      ('fuel_purchase', 'Transport', 'expense'),
      ('groceries_payment', 'Groceries', 'expense'),
      ('gst_cash_ledger_refund', 'Refunds & Reversals', 'transfer'),
      ('gst_interest', 'Taxes & Government', 'expense'),
      ('gst_late_fee', 'Taxes & Government', 'expense'),
      ('gst_payment', 'Taxes & Government', 'expense'),
      ('gst_refund', 'Refunds & Reversals', 'transfer'),
      ('guarantee_fee', 'Fees & Charges', 'expense'),
      ('home_repair', 'Home & Maintenance', 'expense'),
      ('hotel_payment', 'Travel', 'expense'),
      ('imps_return', 'Refunds & Reversals', 'transfer'),
      ('income_tax_refund', 'Refunds & Reversals', 'transfer'),
      ('insurance_premium', 'Insurance', 'expense'),
      ('insurance_premium_refund', 'Refunds & Reversals', 'transfer'),
      ('interest_credit', 'Income', 'income'),
      ('interest_debit', 'Fees & Charges', 'expense'),
      ('international_card_fee', 'Fees & Charges', 'expense'),
      ('internet_subscription', 'Subscriptions', 'expense'),
      ('investment_purchase', 'Investments', 'transfer'),
      ('investment_redemption', 'Investments', 'transfer'),
      ('invoice_receipt', 'Income', 'income'),
      ('ipo_application', 'Investments', 'transfer'),
      ('ipo_refund', 'Refunds & Reversals', 'transfer'),
      ('lc_fee', 'Fees & Charges', 'expense'),
      ('loan_interest', 'Fees & Charges', 'expense'),
      ('loan_penal_charge', 'Fees & Charges', 'expense'),
      ('loan_processing_fee', 'Fees & Charges', 'expense'),
      ('mandate_return_fee', 'Fees & Charges', 'expense'),
      ('mandate_setup_fee', 'Fees & Charges', 'expense'),
      ('meal_delivery', 'Food & Dining', 'expense'),
      ('medical_bill', 'Healthcare', 'expense'),
      ('mf_distribution', 'Income', 'income'),
      ('mf_switch_in', 'Investments', 'transfer'),
      ('mf_switch_out', 'Investments', 'transfer'),
      ('minimum_balance_fee', 'Fees & Charges', 'expense'),
      ('municipal_fee', 'Taxes & Government', 'expense'),
      ('neft_return', 'Refunds & Reversals', 'transfer'),
      ('netc_toll', 'Transport', 'expense'),
      ('nps_withdrawal', 'Investments', 'transfer'),
      ('od_interest', 'Fees & Charges', 'expense'),
      ('own_transfer_in', 'Transfers', 'transfer'),
      ('own_transfer_out', 'Transfers', 'transfer'),
      ('parking_payment', 'Transport', 'expense'),
      ('payment_gateway_fee', 'Fees & Charges', 'expense'),
      ('payroll_credit', 'Income', 'income'),
      ('payroll_reversal', 'Refunds & Reversals', 'transfer'),
      ('pension_contribution', 'Investments', 'transfer'),
      ('pension_received', 'Income', 'income'),
      ('personal_care', 'Personal Care', 'expense'),
      ('pharmacy_payment', 'Healthcare', 'expense'),
      ('pos_chargeback_credit', 'Refunds & Reversals', 'transfer'),
      ('pos_chargeback_debit', 'Refunds & Reversals', 'transfer'),
      ('ppf_contribution', 'Investments', 'transfer'),
      ('ppf_maturity', 'Investments', 'transfer'),
      ('professional_fees', 'Professional Services', 'expense'),
      ('professional_receipt', 'Income', 'income'),
      ('professional_tax', 'Taxes & Government', 'expense'),
      ('property_tax', 'Taxes & Government', 'expense'),
      ('refund', 'Refunds & Reversals', 'transfer'),
      ('rent_paid', 'Housing', 'expense'),
      ('rent_received', 'Income', 'income'),
      ('restaurant_payment', 'Food & Dining', 'expense'),
      ('retail_purchase', 'Shopping', 'expense'),
      ('retail_refund', 'Refunds & Reversals', 'transfer'),
      ('reversal_credit', 'Refunds & Reversals', 'transfer'),
      ('reversal_debit', 'Refunds & Reversals', 'transfer'),
      ('reward_reversal', 'Refunds & Reversals', 'transfer'),
      ('rtgs_return', 'Refunds & Reversals', 'transfer'),
      ('salary_bonus', 'Income', 'income'),
      ('school_fees', 'Education', 'expense'),
      ('security_deposit_refund', 'Refunds & Reversals', 'transfer'),
      ('self_assessment_tax', 'Taxes & Government', 'expense'),
      ('sgb_interest', 'Income', 'income'),
      ('sgb_redemption', 'Investments', 'transfer'),
      ('sip_investment', 'Investments', 'transfer'),
      ('society_maintenance', 'Home & Maintenance', 'expense'),
      ('stamp_duty', 'Taxes & Government', 'expense'),
      ('supplier_credit_note', 'Refunds & Reversals', 'transfer'),
      ('supplier_refund', 'Refunds & Reversals', 'transfer'),
      ('surcharge', 'Fees & Charges', 'expense'),
      ('surcharge_refund', 'Refunds & Reversals', 'transfer'),
      ('tax_demand', 'Taxes & Government', 'expense'),
      ('tax_payment', 'Taxes & Government', 'expense'),
      ('tax_refund', 'Refunds & Reversals', 'transfer'),
      ('tds_interest', 'Taxes & Government', 'expense'),
      ('tds_late_fee', 'Taxes & Government', 'expense'),
      ('tds_payment', 'Taxes & Government', 'expense'),
      ('telecom_recharge', 'Utilities', 'expense'),
      ('transit_pass', 'Transport', 'expense'),
      ('travel_payment', 'Travel', 'expense'),
      ('tuition_refund', 'Refunds & Reversals', 'transfer'),
      ('upi_refund', 'Refunds & Reversals', 'transfer'),
      ('upi_refund_debit', 'Refunds & Reversals', 'transfer'),
      ('upi_reversal', 'Refunds & Reversals', 'transfer'),
      ('upi_reversal_debit', 'Refunds & Reversals', 'transfer'),
      ('utility_payment', 'Utilities', 'expense')
  )
  update public.transactions as t
  set transaction_label = coalesce(t.transaction_label, taxonomy.description),
      category_id = case when t.category_id is null and t.category_source is null
                         then suggested_category.id else t.category_id end,
      category_source = case when t.category_id is null and t.category_source is null and suggested_category.id is not null
                             then case when item.label->'inferred_by_model' = 'true'::jsonb then 'ai' else 'deterministic_event' end
                             else t.category_source end,
      category_review_required = case when t.category_id is null and t.category_source is null and suggested_category.id is not null
                                      then true else t.category_review_required end,
      category_rationale = case when t.category_id is null and t.category_source is null and suggested_category.id is not null
                                then 'Suggested from the bank narration' else t.category_rationale end,
      ai_provider = case when t.transaction_label is null and item.label->'inferred_by_model' = 'true'::jsonb then 'cloudflare_workers_ai' else t.ai_provider end,
      ai_model = case when t.transaction_label is null and item.label->'inferred_by_model' = 'true'::jsonb then '@cf/google/gemma-4-26b-a4b-it' else t.ai_model end
  from jsonb_array_elements(p_labels) as item(label)
  join taxonomy on taxonomy.cue = item.label->>'cue'
  left join category_mapping on category_mapping.cue = taxonomy.cue
  left join lateral (
    select c.id from public.categories c
    where c.workspace_id is null and c.name = category_mapping.name and c.kind::text = category_mapping.kind
    order by c.id limit 1
  ) suggested_category on true
  where t.document_id = document.id and t.workspace_id = document.workspace_id
    and t.statement_sequence = (item.label->>'sequence')::integer
    and t.direction::text = taxonomy.flow
    and t.processing_version = 'bankverto-standalone-v1'
    and (t.transaction_label is null
      or (t.category_id is null and t.category_source is null
          and t.category_review_required and suggested_category.id is not null))
    and t.review_required is distinct from false;
  get diagnostics saved = row_count;
  return saved;
end;
$function$;

revoke all on function public.claim_modal_gemma_transaction_enrichment(uuid),
  public.save_modal_gemma_transaction_descriptions(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.claim_modal_gemma_transaction_enrichment(uuid),
  public.save_modal_gemma_transaction_descriptions(uuid,text,jsonb) to service_role;
