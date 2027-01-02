-- Additive non-PII outbox error observability columns.
-- Existing RLS and grants on public.transactional_emails remain unchanged (service_role only).
ALTER TABLE public.transactional_emails
  ADD COLUMN IF NOT EXISTS last_error_status integer NULL,
  ADD COLUMN IF NOT EXISTS last_error_class text NULL;

ALTER TABLE public.transactional_emails
  ADD CONSTRAINT transactional_emails_last_error_status_check
    CHECK (last_error_status IS NULL OR (last_error_status >= 100 AND last_error_status <= 599)),
  ADD CONSTRAINT transactional_emails_last_error_class_check
    CHECK (
      last_error_class IS NULL OR last_error_class IN (
        'missing_api_key',
        'provider_4xx',
        'provider_429',
        'provider_5xx',
        'timeout',
        'network_error',
        'invalid_payload',
        'unknown_error'
      )
    );
