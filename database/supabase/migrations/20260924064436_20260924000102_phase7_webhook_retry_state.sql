alter table public.billing_webhook_events add column if not exists processed_at timestamptz;
alter table public.billing_webhook_events add column if not exists processing_error text;
create index if not exists billing_webhook_events_processed_idx on public.billing_webhook_events(processed_at,created_at);
