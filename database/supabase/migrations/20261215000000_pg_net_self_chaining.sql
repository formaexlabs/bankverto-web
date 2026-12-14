-- Server-to-server self-chaining via pg_net so multi-slice PDF jobs continue
-- draining even if the user closes their browser tab.
CREATE OR REPLACE FUNCTION public.trigger_processing_worker(
  p_url text,
  p_secret text,
  p_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_request_id bigint;
BEGIN
  IF p_url IS NULL OR btrim(p_url) = '' OR p_secret IS NULL OR btrim(p_secret) = '' THEN
    RETURN NULL;
  END IF;

  SELECT net.http_post(
    url := p_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || p_secret
    ),
    body := COALESCE(p_payload, '{}'::jsonb),
    timeout_milliseconds := 60000
  )
  INTO v_request_id;

  RETURN v_request_id;
EXCEPTION
  WHEN OTHERS THEN
    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.trigger_processing_worker(text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.trigger_processing_worker(text, text, jsonb) TO authenticated, service_role;
