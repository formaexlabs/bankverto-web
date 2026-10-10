-- Personal Pro advanced rules reuse the proven CA literal rule engine.
-- The existing CA policy is deliberately retained, not replaced.
-- This policy never grants Personal users access to another workspace.
CREATE POLICY personal_rules_owner_all ON public.ca_rules
 FOR ALL TO authenticated
 USING (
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
 WITH CHECK (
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
 );

COMMENT ON POLICY personal_rules_owner_all ON public.ca_rules IS
 'Separate Personal Pro owner-only policy; no CA manager or foreign category access.';
