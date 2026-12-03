-- Three-layer transaction text. The layers already exist under older column names:
--   raw narration      -> transactions.description (what the bank printed; never overwritten by AI or users)
--   humanized text     -> transactions.transaction_label (AI sentence, may be replaced by manual_description)
--   counterparty       -> transactions.semantic_counterparty, falling back to merchant_name
-- Adds the missing intent column, an explicit manual_override flag, and a security-invoker view that exposes
-- the layers under stable names without renaming columns that existing RPCs and tests depend on.
alter table public.transactions
  add column if not exists transaction_intent text,
  add column if not exists manual_override boolean generated always as (manual_description is not null) stored;

alter table public.transactions
  drop constraint if exists transactions_transaction_intent_check;
alter table public.transactions
  add constraint transactions_transaction_intent_check check (transaction_intent is null or transaction_intent in
    ('purchase','transfer_in','transfer_out','salary','refund','emi','subscription','cash','fee','tax','investment','other')) not valid;

create or replace view public.transactions_humanized with (security_invoker = true) as
select t.*,
       t.description as raw_narration,
       coalesce(t.manual_description, t.transaction_label, t.description) as humanized_description,
       coalesce(t.semantic_counterparty, t.merchant_name) as counterparty_name
from public.transactions t;

comment on column public.transactions.manual_override is
  'True when the user edited the description. AI enrichment and bulk pattern rules must not overwrite manual_description.';
