
create or replace function public.validate_billing_integrity()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  v_family text;
  v_workspace_type text;
  v_sub_user uuid;
  v_sub_workspace uuid;
begin
  if tg_table_name='subscriptions' then
    select family into v_family from public.billing_plans where id=new.plan_id;
    if v_family is null then raise exception 'billing_plan_not_found'; end if;
    if v_family='ca' then
      if new.workspace_id is null then raise exception 'ca_subscription_requires_workspace'; end if;
      select workspace_type into v_workspace_type from public.workspaces where id=new.workspace_id;
      if v_workspace_type<>'ca' then raise exception 'ca_subscription_requires_ca_workspace'; end if;
    elsif v_family='personal' then
      if new.workspace_id is not null then raise exception 'personal_subscription_cannot_use_ca_workspace'; end if;
    end if;
    if new.billing_interval not in ('monthly','yearly') then raise exception 'invalid_billing_interval'; end if;
  elsif tg_table_name='payment_transactions' then
    if new.kind='subscription' then
      if new.subscription_id is null or new.plan_id is null then raise exception 'subscription_payment_requires_subscription_and_plan'; end if;
      select s.user_id,s.workspace_id,p.family into v_sub_user,v_sub_workspace,v_family
      from public.subscriptions s join public.billing_plans p on p.id=s.plan_id
      where s.id=new.subscription_id;
      if v_sub_user is null or v_sub_user<>new.user_id then raise exception 'subscription_payment_user_mismatch'; end if;
      if new.workspace_id is distinct from v_sub_workspace then raise exception 'subscription_payment_workspace_mismatch'; end if;
      if new.plan_id is distinct from (select plan_id from public.subscriptions where id=new.subscription_id) then raise exception 'subscription_payment_plan_mismatch'; end if;
    elsif new.kind='payg' then
      if new.workspace_id is null or new.plan_id is not null or new.subscription_id is not null then raise exception 'invalid_payg_payment_scope'; end if;
      select workspace_type into v_workspace_type from public.workspaces where id=new.workspace_id;
      if v_workspace_type<>'ca' then raise exception 'payg_requires_ca_workspace'; end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists subscriptions_validate_billing_integrity on public.subscriptions;
create trigger subscriptions_validate_billing_integrity
before insert or update on public.subscriptions
for each row execute function public.validate_billing_integrity();

drop trigger if exists payment_transactions_validate_billing_integrity on public.payment_transactions;
create trigger payment_transactions_validate_billing_integrity
before insert or update on public.payment_transactions
for each row execute function public.validate_billing_integrity();

revoke execute on function public.validate_billing_integrity() from public,anon,authenticated;
grant execute on function public.validate_billing_integrity() to service_role;
