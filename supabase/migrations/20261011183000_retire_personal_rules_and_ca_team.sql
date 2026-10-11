-- Feature retirement: Personal rule authoring and CA team-management UI
-- were explicitly withdrawn. Preserve existing workspace membership, client
-- grants, transaction history and the CA custom-rule processing engine.
-- No destructive data deletion.
DROP POLICY IF EXISTS workspace_financial_rules_owner_all ON public.ca_rules;
DROP POLICY IF EXISTS ca_rules_manager_only ON public.ca_rules;
CREATE POLICY ca_rules_manager_only ON public.ca_rules
 FOR ALL TO authenticated
 USING (
  public.is_ca_workspace_manager(workspace_id)
  AND public.has_plan_feature((SELECT auth.uid()),workspace_id,'custom_rules')
 )
 WITH CHECK (
  public.is_ca_workspace_manager(workspace_id)
  AND public.has_plan_feature((SELECT auth.uid()),workspace_id,'custom_rules')
 );
-- Role assignments and directory access should not remain callable via
-- Supabase REST/RPC after the team UI/API is removed. Reads of workspace
-- memberships and client-document authorization functions remain unchanged.
REVOKE EXECUTE ON FUNCTION public.assign_ca_workspace_member_client(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE EXECUTE ON FUNCTION public.remove_ca_workspace_member(uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE EXECUTE ON FUNCTION public.get_ca_team_directory(uuid) FROM PUBLIC,anon,authenticated;
-- Remove the discontinued Personal plan entitlement; do not change pricing.
UPDATE public.billing_plans
 SET features=features-'advanced_rules'
 WHERE family='personal'
   AND jsonb_typeof(features)='array'
   AND features ? 'advanced_rules';
COMMENT ON POLICY ca_rules_manager_only ON public.ca_rules IS
 'CA custom rules only. Personal Rules authoring is retired; retain existing transactions and CA processing access.';
