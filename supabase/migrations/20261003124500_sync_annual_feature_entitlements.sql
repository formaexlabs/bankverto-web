-- Keep annual billing cadence entitlement mirrors identical to monthly counterparts.
-- Runtime feature access is resolved through billing_plans.features/has_plan_feature,
-- but this table is maintained as a canonical reporting/audit mirror.

with pairs(monthly,annual) as (
  values
    ('personal_plus','personal_plus_annual'),
    ('personal_pro','personal_pro_annual'),
    ('ca_solo','ca_solo_annual'),
    ('ca_practice','ca_practice_annual'),
    ('ca_firm','ca_firm_annual')
),
annual_ids as (
  select a.id annual_id,m.id monthly_id
  from pairs p
  join public.billing_plans m on m.code=p.monthly
  join public.billing_plans a on a.code=p.annual
)
delete from public.plan_feature_entitlements pfe
using annual_ids x
where pfe.plan_id=x.annual_id;

with pairs(monthly,annual) as (
  values
    ('personal_plus','personal_plus_annual'),
    ('personal_pro','personal_pro_annual'),
    ('ca_solo','ca_solo_annual'),
    ('ca_practice','ca_practice_annual'),
    ('ca_firm','ca_firm_annual')
),
mapped as (
  select a.id annual_id,m.id monthly_id
  from pairs p
  join public.billing_plans m on m.code=p.monthly
  join public.billing_plans a on a.code=p.annual
)
insert into public.plan_feature_entitlements(plan_id,feature_key,enabled)
select x.annual_id,pfe.feature_key,pfe.enabled
from mapped x
join public.plan_feature_entitlements pfe on pfe.plan_id=x.monthly_id;
