-- Audit #3: Add covering indexes for the two unindexed foreign keys flagged by Supabase advisors.
-- Leaves existing unused indexes untouched.
-- Do NOT apply manually to live DB until reviewed.

CREATE INDEX IF NOT EXISTS idx_ca_client_bank_accounts_client_id
  ON public.ca_client_bank_accounts (client_id);

CREATE INDEX IF NOT EXISTS idx_transactions_reviewed_by
  ON public.transactions (reviewed_by);
