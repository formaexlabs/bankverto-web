-- Public product metadata is safe to display; availability still gates checkout.
drop policy if exists billing_plans_public_select on public.billing_plans;
create policy billing_plans_public_select on public.billing_plans for select to anon,authenticated using(true);
-- Prevent concurrent checkouts for different plans from creating duplicate recurring charges.
create unique index subscriptions_one_personal_open on public.subscriptions(user_id) where workspace_id is null and status in ('created','authenticated','active','pending','halted','paused');
create unique index subscriptions_one_ca_open on public.subscriptions(workspace_id) where workspace_id is not null and status in ('created','authenticated','active','pending','halted','paused');
