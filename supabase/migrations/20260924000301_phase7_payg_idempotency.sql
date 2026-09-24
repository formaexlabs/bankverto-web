create unique index if not exists payment_transactions_payg_idempotency_uidx
on public.payment_transactions (user_id, workspace_id, ((metadata->>'idempotency_key')))
where kind='payg' and metadata ? 'idempotency_key';

create index if not exists payment_transactions_payg_lookup_idx
on public.payment_transactions (user_id, workspace_id, created_at desc)
where kind='payg';