-- Enable GPT-OSS-120B semantic enrichment by default for all statement formats (PDF, Image, CSV, XLSX)
-- while preserving explicit user opt-out (enabled = false).

INSERT INTO public.account_semantic_preferences (user_id, enabled, notice_version)
SELECT id, true, '2026-11-26-account-semantic-1'
FROM auth.users
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.statement_semantic_consent_valid(p_document_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$SELECT EXISTS ( SELECT 1 FROM public.documents d WHERE d.id = p_document_id AND EXISTS ( SELECT 1 FROM public.document_processing_consents c WHERE c.document_id = d.id AND c.user_id = d.uploaded_by AND c.notice_version = '2026-11-25-unified-semantic-1' AND c.semantic_revoked_at IS NULL ) AND EXISTS ( SELECT 1 FROM public.document_processing_consents c WHERE c.document_id = d.id AND c.user_id = d.uploaded_by AND c.notice_version IN ('2026-11-22-groq-vision-6', '2026-11-27-grid-ai-1') ) );$$;

CREATE OR REPLACE FUNCTION public.prepare_account_consented_statement_upload(
  p_document_id uuid,
  p_workspace_id uuid,
  p_filename text,
  p_mime_type text,
  p_byte_size bigint,
  p_sha256 text,
  p_notice_version text,
  p_client_id uuid,
  p_request_id uuid,
  p_semantic_available boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$ DECLARE v_user uuid := (SELECT auth.uid()); v_result jsonb; v_new boolean; v_opted_out boolean; BEGIN IF v_user IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF; IF p_notice_version IS NULL OR p_notice_version = '2026-11-25-unified-semantic-1' THEN RAISE EXCEPTION 'processing_notice_required'; END IF; PERFORM pg_advisory_xact_lock(hashtextextended(v_user::text, 20261126)); v_new := NOT EXISTS (SELECT 1 FROM public.documents WHERE id = p_document_id); v_result := public.prepare_consented_statement_upload( p_document_id, p_workspace_id, p_filename, p_mime_type, p_byte_size, p_sha256, p_notice_version, p_client_id, p_request_id ); SELECT EXISTS ( SELECT 1 FROM public.account_semantic_preferences p WHERE p.user_id = v_user AND p.enabled = false ) INTO v_opted_out; IF v_new AND p_semantic_available IS TRUE AND p_notice_version IN ('2026-11-22-groq-vision-6', '2026-11-27-grid-ai-1') AND NOT v_opted_out THEN INSERT INTO public.account_semantic_preferences (user_id, enabled, notice_version) VALUES (v_user, true, '2026-11-26-account-semantic-1') ON CONFLICT (user_id) DO NOTHING; INSERT INTO public.document_processing_consents (document_id, user_id, notice_version) VALUES (p_document_id, v_user, '2026-11-25-unified-semantic-1') ON CONFLICT DO NOTHING; INSERT INTO public.statement_semantic_dispatch (document_id) VALUES (p_document_id) ON CONFLICT DO NOTHING; END IF; RETURN v_result; END; $$;
