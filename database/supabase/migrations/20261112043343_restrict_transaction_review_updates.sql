-- Route transaction edits through public.update_transaction_review.
-- Existing SELECT and RPC EXECUTE grants continue to control normal access.
revoke update (
  merchant_name,
  merchant_name_source,
  merchant_name_confidence,
  merchant_name_incomplete,
  description,
  category_id,
  category_source,
  category_confidence,
  category_review_required,
  category_rationale,
  review_required
) on table public.transactions from public, anon, authenticated;
