UPDATE public.billing_plans
SET features=coalesce(features,'[]'::jsonb)
 - 'quickbooks_workflows' - 'xero_workflows'
 - 'quickbooks_integration' - 'xero_integration'
 - 'accounting_integrations' - 'custom_integrations'
 - 'dedicated_processing' - 'regional_processing'
 - 'data_residency' - 'custom_data_residency'
 - 'sso' - 'sla' - 'webhooks',
 updated_at=now()
WHERE family='ca';
UPDATE public.billing_plans
SET description='By agreement only: confirm processing volume, team access, support scope and deployment requirements before onboarding.',
 features='["all_firm"]'::jsonb, active=false,updated_at=now()
WHERE code='ca_enterprise';
UPDATE public.plan_feature_entitlements
SET enabled=false
WHERE feature_key IN ('quickbooks_integration','xero_integration','accounting_integrations','custom_integrations','sso','data_residency','custom_data_residency','regional_processing','dedicated_processing','sla','webhooks');
