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

-- Worker must not apply old paid-plan rules after a downgrade or lapse.
-- Resolve the effective *active* workspace plan in the database. No client
-- may call this function or choose another workspace's rule set.
CREATE OR REPLACE FUNCTION public.processing_workspace_rules(p_workspace_id uuid)
RETURNS TABLE(name text, pattern text, merchant_name text, category_id uuid, enabled boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
 SELECT r.name,r.pattern,r.merchant_name,r.category_id,r.enabled
 FROM public.ca_rules r
 JOIN public.workspaces w ON w.id=r.workspace_id
 JOIN public.billing_plans p ON p.id=public.effective_workspace_plan(w.id)
 WHERE r.workspace_id=p_workspace_id AND r.enabled=true
   AND (
    EXISTS (
     SELECT 1 FROM public.profiles administrator
     WHERE administrator.id=w.owner_id AND administrator.role='admin'
    )
    OR (
     w.workspace_type='personal'
     AND (p.features ? 'advanced_rules' OR p.features ? 'all_pro')
    )
    OR (
     w.workspace_type='ca'
     AND (
      p.features ? 'custom_rules'
      OR p.features ? 'all_solo'
      OR p.features ? 'all_practice'
      OR p.features ? 'all_firm'
     )
    )
   )
 ORDER BY r.created_at,r.id
 LIMIT 500
$$;
REVOKE ALL ON FUNCTION public.processing_workspace_rules(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.processing_workspace_rules(uuid) TO service_role;

COMMENT ON FUNCTION public.processing_workspace_rules(uuid) IS
 'Service-only rule snapshot. Lapsed paid entitlements cannot affect future accounting enrichment.';
