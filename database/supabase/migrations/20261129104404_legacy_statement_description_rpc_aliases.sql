-- Neutral service-only RPC names for the retained legacy statement-description path.
-- The underlying rows belong to the historical standalone pipeline; no Modal
-- worker or external Modal service is invoked by these wrappers.

create or replace function public.claim_legacy_statement_description_enrichment(p_document_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select public.claim_modal_description_enrichment(p_document_id);
$function$;

create or replace function public.save_legacy_statement_transaction_descriptions(
  p_job_id uuid,
  p_source_sha256 text,
  p_labels jsonb
)
returns integer
language sql
security invoker
set search_path = ''
as $function$
  select public.save_modal_transaction_descriptions(p_job_id, p_source_sha256, p_labels);
$function$;

revoke all on function public.claim_legacy_statement_description_enrichment(uuid)
  from public, anon, authenticated;
revoke all on function public.save_legacy_statement_transaction_descriptions(uuid, text, jsonb)
  from public, anon, authenticated;

grant execute on function public.claim_legacy_statement_description_enrichment(uuid)
  to service_role;
grant execute on function public.save_legacy_statement_transaction_descriptions(uuid, text, jsonb)
  to service_role;

comment on function public.claim_legacy_statement_description_enrichment(uuid) is
  'Service-only compatibility wrapper for historical statement descriptions; it does not invoke an external OCR worker.';
comment on function public.save_legacy_statement_transaction_descriptions(uuid, text, jsonb) is
  'Service-only compatibility wrapper for historical statement descriptions; it does not invoke an external OCR worker.';
