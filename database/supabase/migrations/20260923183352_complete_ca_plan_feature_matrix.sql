delete from public.plan_feature_entitlements
where plan_id in (select id from public.billing_plans where family='ca');

insert into public.plan_feature_entitlements(plan_id,feature_key)
select p.id,f.feature_key
from public.billing_plans p
join lateral (
  select unnest(
    case
      when p.code like 'ca_solo%' then array[
        'bulk_statement_processing','batch_processing','global_bank_support','global_currency_support','ocr',
        'transaction_extraction','transaction_cleaning','merchant_naming','categorization','payment_rail_intelligence',
        'transfer_detection','refund_detection','fee_detection','subscription_detection','duplicate_detection',
        'reconciliation','review_queues','custom_rules','ledger_mapping','tally_compatible_exports',
        'csv_export','xlsx_export','json_export','audit_trail','transaction_provenance'
      ]
      when p.code like 'ca_practice%' then array[
        'bulk_statement_processing','batch_processing','global_bank_support','global_currency_support','ocr',
        'transaction_extraction','transaction_cleaning','merchant_naming','categorization','payment_rail_intelligence',
        'transfer_detection','refund_detection','fee_detection','subscription_detection','duplicate_detection',
        'reconciliation','review_queues','custom_rules','ledger_mapping','tally_compatible_exports','csv_export',
        'xlsx_export','json_export','audit_trail','transaction_provenance','client_portal','document_requests',
        'team_roles','client_assignment','firm_rule_library','advanced_review_workflows','advanced_reconciliation',
        'invoice_matching','bulk_operations','approval_workflows','advanced_reports','tally_integration',
        'quickbooks_integration','xero_integration','priority_processing','priority_support'
      ]
      when p.code like 'ca_firm%' then array[
        'bulk_statement_processing','batch_processing','global_bank_support','global_currency_support','ocr',
        'transaction_extraction','transaction_cleaning','merchant_naming','categorization','payment_rail_intelligence',
        'transfer_detection','refund_detection','fee_detection','subscription_detection','duplicate_detection',
        'reconciliation','review_queues','custom_rules','ledger_mapping','tally_compatible_exports','csv_export',
        'xlsx_export','json_export','audit_trail','transaction_provenance','client_portal','document_requests',
        'team_roles','client_assignment','firm_rule_library','advanced_review_workflows','advanced_reconciliation',
        'invoice_matching','bulk_operations','approval_workflows','advanced_reports','tally_integration',
        'quickbooks_integration','xero_integration','priority_processing','priority_support','advanced_client_portal',
        'advanced_approval_workflows','firm_wide_automation','firm_wide_rule_management','api_access','webhooks',
        'accounting_integrations','scheduled_exports','advanced_audit_controls','high_volume_processing',
        'advanced_onboarding'
      ]
      else array[
        'bulk_statement_processing','batch_processing','global_bank_support','global_currency_support','ocr',
        'transaction_extraction','transaction_cleaning','merchant_naming','categorization','payment_rail_intelligence',
        'transfer_detection','refund_detection','fee_detection','subscription_detection','duplicate_detection',
        'reconciliation','review_queues','custom_rules','ledger_mapping','tally_compatible_exports','csv_export',
        'xlsx_export','json_export','audit_trail','transaction_provenance','client_portal','document_requests',
        'team_roles','client_assignment','firm_rule_library','advanced_review_workflows','advanced_reconciliation',
        'invoice_matching','bulk_operations','approval_workflows','advanced_reports','tally_integration',
        'quickbooks_integration','xero_integration','priority_processing','priority_support','advanced_client_portal',
        'advanced_approval_workflows','firm_wide_automation','firm_wide_rule_management','api_access','webhooks',
        'accounting_integrations','scheduled_exports','advanced_audit_controls','high_volume_processing',
        'advanced_onboarding','custom_quotas','custom_processing_capacity','dedicated_processing','sla',
        'sso','regional_processing','custom_data_residency','custom_integrations','dedicated_support',
        'enterprise_onboarding','procurement_support','custom_contractual_requirements'
      ]
    end
  ) feature_key
) f on true
where p.family='ca' and p.active=true;
