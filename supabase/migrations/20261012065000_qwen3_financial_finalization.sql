-- Qwen3 financial enrichment cutover. Keep history immutable.
-- Only Qwen3 results may finalize new processing jobs. Completed GPT-OSS
-- statements remain untouched; zero in-flight jobs were observed pre-cutover.
DO $$
DECLARE definition text;
BEGIN
  definition := pg_get_functiondef(
    'public.finalize_processing_job(uuid,text,integer,jsonb,jsonb)'::regprocedure
  );
  IF strpos(definition, 'coalesce(x->>''ai_model'','''') <> ''@cf/openai/gpt-oss-20b''') = 0 THEN
    RAISE EXCEPTION 'expected_legacy_model_guard_missing';
  END IF;
  definition := replace(
    definition,
    'coalesce(x->>''ai_model'','''') <> ''@cf/openai/gpt-oss-20b''',
    'coalesce(x->>''ai_model'','''') <> ''@cf/qwen/qwen3-30b-a3b-fp8'''
  );
  EXECUTE definition;
END;
$$;
REVOKE ALL ON FUNCTION public.finalize_processing_job(uuid,text,integer,jsonb,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_processing_job(uuid,text,integer,jsonb,jsonb)
  TO service_role;
