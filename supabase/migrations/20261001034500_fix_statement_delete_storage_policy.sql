-- Fix authenticated statement deletion storage policy.
-- The live policy compared documents.storage_path to workspaces.name, which can
-- never authorize the source object and causes Storage.remove() to no-op under
-- RLS while returning no useful user-facing signal.

DROP POLICY IF EXISTS bank_statements_delete ON storage.objects;

CREATE POLICY bank_statements_delete
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'bank-statements'
  AND EXISTS (
    SELECT 1
    FROM public.documents d
    WHERE d.storage_path = storage.objects.name
      AND (
        EXISTS (
          SELECT 1
          FROM public.workspaces w
          WHERE w.id = d.workspace_id
            AND w.workspace_type = 'personal'
            AND w.owner_id = (SELECT auth.uid())
        )
        OR public.is_ca_workspace_manager(d.workspace_id)
        OR public.is_admin()
      )
  )
);
