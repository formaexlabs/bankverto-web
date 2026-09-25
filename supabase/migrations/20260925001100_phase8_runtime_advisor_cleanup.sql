-- Phase 8 runtime advisor cleanup: remove duplicate indexes and avoid per-row auth initplan work.

DROP INDEX IF EXISTS public.nvidia_nim_rate_events_occurred_idx;
DROP INDEX IF EXISTS public.processing_chunks_document_idx;

DROP POLICY IF EXISTS processing_chunks_select_scoped ON public.processing_chunks;

CREATE POLICY processing_chunks_select_scoped
ON public.processing_chunks
FOR SELECT
TO authenticated
USING (
  (select is_admin())
  OR EXISTS (
    SELECT 1
    FROM public.processing_jobs j
    WHERE j.id = processing_chunks.job_id
      AND (
        EXISTS (
          SELECT 1
          FROM public.workspaces w
          JOIN public.workspace_members wm ON wm.workspace_id = w.id
          WHERE w.id = j.workspace_id
            AND w.workspace_type = 'personal'
            AND wm.user_id = (select auth.uid())
        )
        OR (
          EXISTS (
            SELECT 1
            FROM public.workspaces w
            WHERE w.id = j.workspace_id
              AND w.workspace_type = 'ca'
          )
          AND can_access_ca_document(j.document_id)
        )
      )
  )
);