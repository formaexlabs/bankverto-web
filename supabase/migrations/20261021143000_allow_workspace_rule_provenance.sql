-- The processing service records explicit CA rules as workspace_rule.
-- Preserve that provenance instead of mislabelling a user's rule as AI output.
alter table public.transactions
  drop constraint if exists transactions_merchant_name_source_check;
alter table public.transactions
  add constraint transactions_merchant_name_source_check check (
    merchant_name_source is null or merchant_name_source = any (array[
      'statement_evidence','source_fragment','document_evidence','row_corroboration',
      'ai_humanized','merchant_memory','manual','workspace_rule'
    ]::text[])
  );
alter table public.transactions
  drop constraint if exists transactions_category_source_check;
alter table public.transactions
  add constraint transactions_category_source_check check (
    category_source is null or category_source = any (array[
      'merchant_memory','deterministic_event','deterministic_merchant',
      'document_consistency','document_linkage','ai','fallback','manual','workspace_rule'
    ]::text[])
  );
