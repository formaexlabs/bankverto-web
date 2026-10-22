CREATE OR REPLACE FUNCTION public.claim_processing_job(
  p_job_id uuid,
  p_worker_id text
)
RETURNS public.processing_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_job public.processing_jobs;
BEGIN
  SELECT * INTO v_job
  FROM public.processing_jobs
  WHERE id=p_job_id
    AND (status='queued' OR (status='processing' AND lease_until IS NOT NULL AND lease_until < now()))
    AND COALESCE(attempts,0)<5
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN
    SELECT * INTO v_job FROM public.processing_jobs
    WHERE id=p_job_id AND status IN ('completed','failed','awaiting_input','cancelled');
    RETURN v_job;
  END IF;

  UPDATE public.processing_jobs
  SET status='processing', stage='worker_claimed',
      progress=GREATEST(COALESCE(progress,0),5),
      attempts=COALESCE(attempts,0)+1,
      worker_id=p_worker_id, lease_until=now()+interval '6 minutes',
      started_at=COALESCE(started_at,now()), updated_at=now()
  WHERE id=p_job_id RETURNING * INTO v_job;
  RETURN v_job;
END; $$;
REVOKE ALL ON FUNCTION public.claim_processing_job(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_processing_job(uuid,text) TO service_role;
