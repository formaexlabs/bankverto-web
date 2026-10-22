-- Merge mutually exclusive CA and Personal rule branches into ONE
-- permissive policy. The original predicates remain unchanged.
-- Avoids four multiple-permissive-policies planner warnings.
DROP POLICY IF EXISTS ca_rules_manager_all ON public.ca_rules;
DROP POLICY IF EXISTS personal_rules_owner_all ON public.ca_rules;

CREATE POLICY workspace_financial_rules_owner_all ON public.ca_rules
 FOR ALL TO authenticated
 USING (
  (
   public.is_ca_workspace_manager(ca_rules.workspace_id)
   AND public.has_plan_feature(
    (SELECT auth.uid()),ca_rules.workspace_id,'custom_rules'
   )
  )
  OR
  (
   EXISTS (
    SELECT 1 FROM public.workspaces w
    WHERE w.id=ca_rules.workspace_id
      AND w.workspace_type='personal'
      AND w.owner_id=(SELECT auth.uid())
   )
   AND public.has_plan_feature(
    (SELECT auth.uid()),ca_rules.workspace_id,'advanced_rules'
   )
  )
 )
 WITH CHECK (
  (
   public.is_ca_workspace_manager(ca_rules.workspace_id)
   AND public.has_plan_feature(
    (SELECT auth.uid()),ca_rules.workspace_id,'custom_rules'
   )
  )
  OR
  (
   EXISTS (
    SELECT 1 FROM public.workspaces w
    WHERE w.id=ca_rules.workspace_id
      AND w.workspace_type='personal'
      AND w.owner_id=(SELECT auth.uid())
   )
   AND public.has_plan_feature(
    (SELECT auth.uid()),ca_rules.workspace_id,'advanced_rules'
   )
   AND ca_rules.created_by=(SELECT auth.uid())
   AND (
    ca_rules.category_id IS NULL
    OR EXISTS (
     SELECT 1 FROM public.categories c
     WHERE c.id=ca_rules.category_id
      AND (c.workspace_id IS NULL OR c.workspace_id=ca_rules.workspace_id)
    )
   )
  )
 );

COMMENT ON POLICY workspace_financial_rules_owner_all ON public.ca_rules IS
 'One permissive policy: CA managers retain custom rules; Personal Pro owners have tightly scoped advanced rules.';
