
CREATE OR REPLACE FUNCTION public.claim_processing_jobs(
  p_worker_id text,
  p_limit integer DEFAULT 1
)
RETURNS SETOF public.processing_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit,1),1),10);
BEGIN
  RETURN QUERY
  WITH candidates AS (
    SELECT id
    FROM public.processing_jobs
    WHERE
      (
        status = 'queued'
        OR (status = 'processing' AND lease_until IS NOT NULL AND lease_until < now())
      )
      AND COALESCE(attempts,0) < 5
      AND (
        input_secret_expires_at IS NULL
        OR input_secret_expires_at > now()
      )
    ORDER BY created_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT v_limit
  )
  UPDATE public.processing_jobs j
  SET
    status = 'processing',
    stage = 'worker_claimed',
    progress = GREATEST(COALESCE(j.progress,0),5),
    attempts = COALESCE(j.attempts,0) + 1,
    worker_id = p_worker_id,
    lease_until = now() + interval '10 minutes',
    started_at = COALESCE(j.started_at, now()),
    updated_at = now()
  FROM candidates c
  WHERE j.id = c.id
  RETURNING j.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_processing_jobs(text, integer) FROM PUBLIC, anon, authenticated;
