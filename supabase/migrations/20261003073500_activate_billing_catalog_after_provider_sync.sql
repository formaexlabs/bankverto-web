create or replace function public.activate_billing_catalog_after_provider_sync()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  expected_codes constant text[] := array[
    'personal_plus','personal_pro','personal_plus_annual','personal_pro_annual',
    'ca_solo','ca_practice','ca_firm','ca_solo_annual','ca_practice_annual','ca_firm_annual'
  ];
  v_count integer;
  v_distinct_provider_ids integer;
  v_payg_count integer;
begin
  select count(*), count(distinct p.razorpay_plan_id)
    into v_count, v_distinct_provider_ids
  from public.billing_plans p
  where p.code = any(expected_codes)
    and p.amount_inr_paise > 0
    and p.billing_interval in ('monthly','yearly')
    and p.razorpay_plan_id is not null
    and length(trim(p.razorpay_plan_id)) > 0;

  if v_count <> 10 or v_distinct_provider_ids <> 10 then
    raise exception 'billing_provider_catalog_incomplete';
  end if;

  if exists (
    select 1
    from public.billing_plans p
    where p.code = any(expected_codes)
    group by p.razorpay_plan_id
    having count(*) > 1
  ) then
    raise exception 'billing_provider_plan_id_conflict';
  end if;

  update public.billing_plans
  set active = true,
      updated_at = now()
  where code = any(expected_codes);

  update public.payg_packs
  set active = true
  where amount_inr_paise > 0 and pages > 0;

  select count(*) into v_payg_count
  from public.payg_packs
  where active and amount_inr_paise > 0 and pages > 0;

  return jsonb_build_object(
    'paid_plans_active', 10,
    'payg_packs_active', v_payg_count
  );
end;
$function$;

revoke all on function public.activate_billing_catalog_after_provider_sync() from public, anon, authenticated;
grant execute on function public.activate_billing_catalog_after_provider_sync() to service_role;
