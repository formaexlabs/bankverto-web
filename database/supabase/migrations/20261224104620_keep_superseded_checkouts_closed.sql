-- A superseded subscription row stays closed. Previously this held only while the
-- same user or workspace had another paid row, so a late webhook could revive the
-- row and drop its pending provider cancellation.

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

  -- A replaced checkout never reopens, even when the scope has no other paid row.
  -- Any live event on it means the provider may still bill, so queue cancellation.
  if coalesce(old.metadata, '{}'::jsonb) ? 'superseded_by' then
    new.status := old.status;
    new.metadata := coalesce(new.metadata, '{}'::jsonb)
      || jsonb_build_object('superseded_by', old.metadata->'superseded_by')
      || case when new.razorpay_subscription_id is null then '{}'::jsonb
              else jsonb_build_object('provider_cancel', 'required') end;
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
    -- checkout changes nothing.
    if new.status <> 'active' then
      new.status := old.status;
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
