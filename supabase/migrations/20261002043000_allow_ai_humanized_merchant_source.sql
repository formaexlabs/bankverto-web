-- Allow NVIDIA NIM to store a derived, human-readable merchant/counterparty name
-- while preserving merchant_raw/description as immutable statement evidence.
alter table public.transactions
  drop constraint if exists transactions_merchant_name_source_check;

alter table public.transactions
  add constraint transactions_merchant_name_source_check
  check (
    merchant_name_source is null
    or merchant_name_source = any (
      array[
        'statement_evidence'::text,
        'source_fragment'::text,
        'document_evidence'::text,
        'row_corroboration'::text,
        'ai_humanized'::text,
        'merchant_memory'::text,
        'manual'::text
      ]
    )
  );
