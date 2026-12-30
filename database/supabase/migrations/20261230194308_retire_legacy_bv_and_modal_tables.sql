-- Retire unused legacy bv_* queue/result tables, Modal CA enrichment claim table,
-- and their 8 unreferenced RPC functions.
-- Verified read-only against production efauuvcfhevoqwzuwhvo on 2026-12-30:
--   * All 5 tables have exact COUNT(*) = 0.
--   * Zero inbound FKs from any active table; zero triggers, views, or cron jobs.
--   * Zero references to any table or RPC in app/, lib/, scripts/, tests/, or docs/.
-- Intentionally omits CASCADE so Postgres fails closed on any unexpected dependency.

-- 1. Drop legacy bv_* RPC functions (exact identity argument signatures)
DROP FUNCTION IF EXISTS public.bv_claim();
DROP FUNCTION IF EXISTS public.bv_enqueue(p_document uuid);
DROP FUNCTION IF EXISTS public.bv_finish(p_document uuid, p_lease uuid, p_result jsonb);
DROP FUNCTION IF EXISTS public.bv_read_claim(p_document uuid, p_lease uuid);
DROP FUNCTION IF EXISTS public.bv_retry(p_document uuid, p_lease uuid);

-- 2. Drop retired Modal enrichment claim RPC functions
DROP FUNCTION IF EXISTS public.claim_modal_ca_enrichment(p_document_id uuid);
DROP FUNCTION IF EXISTS public.claim_modal_description_enrichment(p_document_id uuid);
DROP FUNCTION IF EXISTS public.claim_modal_gemma_transaction_enrichment(p_document_id uuid);

-- 3. Drop empty legacy tables in FK-safe dependency order (children before parent)
DROP TABLE IF EXISTS public.bv_jobs;
DROP TABLE IF EXISTS public.bv_results;
DROP TABLE IF EXISTS public.bv_transactions;
DROP POLICY IF EXISTS bv_storage_insert ON storage.objects;
DROP POLICY IF EXISTS bv_storage_read ON storage.objects;
DROP TABLE IF EXISTS public.bv_documents;
DROP TABLE IF EXISTS public.modal_ca_enrichment_claims;
