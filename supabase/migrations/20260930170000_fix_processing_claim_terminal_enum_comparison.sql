-- Keep the processing claim RPC compatible with the deployed
-- public.document_status enum. 'cancelled' is not a current enum label, so
-- direct enum comparison raises 22P02 and prevents every queued claim.
-- Compare terminal labels through text while preserving existing semantics.

CREATE OR REPLACE FUNCTION public.claim_processing_job(
  p_job_id uuid,
  p_worker_id text
)
RETURNS public.processing_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  j public.processing_jobs;
  d public.documents;
BEGIN
  SELECT *
    INTO j
  FROM public.processing_jobs
  WHERE id = p_job_id
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF j.status::text IN ('completed','failed','awaiting_input','cancelled') THEN
    RETURN j;
  END IF;

  IF NOT (
    j.status = 'queued'
    OR (j.status = 'processing' AND j.lease_until < now())
  ) THEN
    RETURN NULL;
  END IF;

  SELECT *
    INTO d
  FROM public.documents
  WHERE id = j.document_id;

  IF d.id IS NULL THEN
    RETURN NULL;
  END IF;

  IF d.source_sha256 IS NOT NULL
     AND NOT EXISTS (
       SELECT 1
       FROM storage.objects
       WHERE bucket_id = 'bank-statements'
         AND name = d.storage_path
     )
  THEN
    IF d.upload_expires_at <= now() THEN
      UPDATE public.processing_jobs
      SET status = 'failed',
          stage = 'failed',
          error_code = 'upload_incomplete',
          error_message = 'The file transfer did not complete within 24 hours',
          worker_id = NULL,
          lease_until = NULL
      WHERE id = j.id
      RETURNING * INTO j;

      UPDATE public.documents
      SET status = 'failed',
          error_code = 'upload_incomplete',
          error_message = 'Choose the source file again to start a new upload'
      WHERE id = d.id;

      RETURN j;
    END IF;

    RETURN NULL;
  END IF;

  IF COALESCE(j.attempts, 0) >= 5 THEN
    UPDATE public.processing_jobs
    SET status = 'failed',
        stage = 'failed',
        progress = 100,
        error_code = 'max_processing_attempts',
        error_message = 'Processing retry limit reached',
        lease_until = NULL,
        worker_id = NULL,
        input_secret_ciphertext = NULL,
        input_secret_nonce = NULL,
        input_secret_expires_at = NULL
    WHERE id = j.id
    RETURNING * INTO j;

    UPDATE public.documents
    SET status = 'failed',
        error_code = 'max_processing_attempts',
        error_message = 'Processing retry limit reached'
    WHERE id = j.document_id;

    RETURN j;
  END IF;

  UPDATE public.documents
  SET status = 'processing'
  WHERE id = d.id;

  IF d.upload_request_id IS NOT NULL THEN
    UPDATE public.ca_document_requests
    SET status = 'submitted'
    WHERE id = d.upload_request_id
      AND workspace_id = d.workspace_id
      AND status = 'open';
  END IF;

  UPDATE public.processing_jobs
  SET status = 'processing',
      stage = 'worker_claimed',
      progress = GREATEST(COALESCE(progress, 0), 5),
      attempts = COALESCE(attempts, 0) + 1,
      worker_id = p_worker_id,
      lease_until = now() + interval '18 minutes',
      started_at = COALESCE(started_at, now()),
      updated_at = now()
  WHERE id = j.id
  RETURNING * INTO j;

  RETURN j;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_processing_job(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_processing_job(uuid, text)
  TO service_role;
