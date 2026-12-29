-- Prevent activate_billing_catalog_after_provider_sync() from re-activating
-- retired legacy rows in public.payg_packs. Only the 5 canonical v4 extra-page
-- packs may be activated, and catalog drift fails loudly.

BEGIN;

CREATE OR REPLACE FUNCTION public.activate_billing_catalog_after_provider_sync()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  expected_codes constant text[] := array[
    'personal_plus','personal_pro','personal_plus_annual','personal_pro_annual',
    'ca_solo','ca_practice','ca_firm','ca_solo_annual','ca_practice_annual','ca_firm_annual'
  ];
  expected_payg_codes constant text[] := array[
    'personal_pages_50','personal_pages_150',
    'ca_pages_250','ca_pages_1000','ca_pages_2500'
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

  select count(*)
    into v_payg_count
  from public.payg_packs
  where code = any(expected_payg_codes)
    and amount_inr_paise > 0
    and pages > 0;

  if v_payg_count <> 5 then
    raise exception 'payg_pack_catalog_incomplete';
  end if;

  update public.billing_plans
  set active = true,
      updated_at = now()
  where code = any(expected_codes);

  update public.payg_packs
  set active = true
  where code = any(expected_payg_codes)
    and amount_inr_paise > 0
    and pages > 0;

  select count(*) into v_payg_count
  from public.payg_packs
  where code = any(expected_payg_codes)
    and active
    and amount_inr_paise > 0
    and pages > 0;

  return jsonb_build_object(
    'paid_plans_active', 10,
    'payg_packs_active', v_payg_count
  );
end;
$function$;

REVOKE ALL ON FUNCTION public.activate_billing_catalog_after_provider_sync() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_billing_catalog_after_provider_sync() TO service_role;

COMMIT;
