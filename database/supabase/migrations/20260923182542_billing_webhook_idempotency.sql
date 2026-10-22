create table public.billing_webhook_events (
 id bigint generated always as identity primary key,
 razorpay_event_id text not null unique,
 event_name text not null,
 payload jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.billing_webhook_events enable row level security;
create policy billing_webhook_events_admin_select on public.billing_webhook_events for select using (public.is_admin());
create unique index payg_ledger_payment_unique on public.payg_credit_ledger(payment_transaction_id) where payment_transaction_id is not null;
