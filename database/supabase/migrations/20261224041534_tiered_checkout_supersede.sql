-- One paid subscription plus one in-progress checkout per billing scope, so a
-- higher plan can be bought without giving up the lower one before payment.
-- Scope is the user for personal plans and the workspace for CA plans.

drop index if exists public.subscriptions_one_personal_open;
drop index if exists public.subscriptions_one_ca_open;

create unique index if not exists subscriptions_one_personal_live
  on public.subscriptions(user_id)
  where workspace_id is null and status in ('active','pending','halted','paused');
create unique index if not exists subscriptions_one_ca_live
  on public.subscriptions(workspace_id)
  where workspace_id is not null and status in ('active','pending','halted','paused');
create unique index if not exists subscriptions_one_personal_checkout
  on public.subscriptions(user_id)
  where workspace_id is null and status in ('created','authenticated');
create unique index if not exists subscriptions_one_ca_checkout
  on public.subscriptions(workspace_id)
  where workspace_id is not null and status in ('created','authenticated');

create or replace function public.supersede_replaced_subscriptions()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  live constant text[] := array['active','pending','halted','paused'];
  has_other boolean;
begin
  if new.status is not distinct from old.status
     or old.status = any(live)
     or not (new.status = any(live)) then
    return new;
  end if;

  -- Serialise activations within one billing scope.
  perform pg_advisory_xact_lock(
    hashtextextended('subscription:' || coalesce(new.workspace_id::text, new.user_id::text), 0));

  select exists(
    select 1 from public.subscriptions o
    where o.id <> new.id
      and o.status = any(live)
      and o.workspace_id is not distinct from new.workspace_id
      and (new.workspace_id is not null or o.user_id = new.user_id)
  ) into has_other;

  if has_other then
    -- Only a successful charge replaces a paid plan. A failed or paused new
    -- checkout, or a late event for an already replaced row, changes nothing.
    -- A replaced row that reports a charge is queued for provider cancellation.
    if new.status <> 'active' or coalesce(old.metadata, '{}'::jsonb) ? 'superseded_by' then
      new.status := old.status;
      if coalesce(old.metadata, '{}'::jsonb) ? 'superseded_by' and new.razorpay_subscription_id is not null then
        new.metadata := coalesce(new.metadata, '{}'::jsonb) || jsonb_build_object('provider_cancel', 'required');
      end if;
      return new;
    end if;

    update public.subscriptions o
    set status = 'cancelled',
        cancel_at_period_end = false,
        metadata = coalesce(o.metadata, '{}'::jsonb)
          || jsonb_build_object('superseded_by', new.id)
          || case when o.razorpay_subscription_id is null then '{}'::jsonb
                  else jsonb_build_object('provider_cancel', 'required') end
    where o.id <> new.id
      and o.status = any(live)
      and o.workspace_id is not distinct from new.workspace_id
      and (new.workspace_id is not null or o.user_id = new.user_id);
  end if;

  new.metadata := coalesce(new.metadata, '{}'::jsonb) - 'superseded_by' - 'provider_cancel';
  return new;
end;
$$;

revoke all on function public.supersede_replaced_subscriptions() from public, anon, authenticated;

drop trigger if exists subscriptions_supersede_replaced on public.subscriptions;
create trigger subscriptions_supersede_replaced
  before update of status on public.subscriptions
  for each row execute function public.supersede_replaced_subscriptions();
