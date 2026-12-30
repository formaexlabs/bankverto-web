CREATE OR REPLACE FUNCTION public.validate_billing_integrity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_family text;
  v_workspace_type text;
  v_pack_workspace_type text;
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
      if v_workspace_type is null or v_workspace_type not in ('personal','ca') then
        raise exception 'invalid_payg_workspace';
      end if;
      if coalesce(new.metadata->>'pack_code','') = '' then
        raise exception 'payg_pack_code_required';
      end if;
      select workspace_type into v_pack_workspace_type
      from public.payg_packs
      where code = new.metadata->>'pack_code';
      if v_pack_workspace_type is null then
        raise exception 'payg_pack_not_found';
      end if;
      if v_pack_workspace_type <> v_workspace_type then
        raise exception 'payg_pack_workspace_mismatch';
      end if;
    end if;
  end if;
  return new;
end;
$function$;

REVOKE ALL ON FUNCTION public.validate_billing_integrity() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_billing_integrity() TO postgres, service_role;
