ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_merchant_name_source_check;

ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_merchant_name_source_check
  CHECK (
    merchant_name_source IS NULL OR merchant_name_source = ANY (
      ARRAY[
        'statement_evidence'::text,
        'source_fragment'::text,
        'document_evidence'::text,
        'row_corroboration'::text,
        'merchant_memory'::text,
        'manual'::text
      ]
    )
  );
