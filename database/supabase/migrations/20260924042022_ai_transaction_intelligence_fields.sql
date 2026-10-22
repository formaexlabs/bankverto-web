
alter table public.transactions
  add column if not exists transaction_type text,
  add column if not exists recurring boolean not null default false,
  add column if not exists subscription boolean not null default false,
  add column if not exists duplicate_candidate boolean not null default false,
  add column if not exists ai_confidence numeric(5,4),
  add column if not exists ai_provider text,
  add column if not exists ai_model text;

alter table public.transactions
  add constraint transactions_transaction_type_check
  check (transaction_type is null or transaction_type in ('expense','income','transfer','refund','fee','cash_withdrawal','cash_deposit','payment','other'));

create index if not exists transactions_workspace_type_idx
  on public.transactions(workspace_id, transaction_type);

create index if not exists transactions_workspace_recurring_idx
  on public.transactions(workspace_id, recurring)
  where recurring = true;

create index if not exists transactions_workspace_subscription_idx
  on public.transactions(workspace_id, subscription)
  where subscription = true;
