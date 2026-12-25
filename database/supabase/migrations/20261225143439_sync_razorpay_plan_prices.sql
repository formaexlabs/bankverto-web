-- Sync remaining active public.billing_plans INR prices to confirmed live Razorpay plans
-- (all created 18 Oct 2026). personal_plus, personal_plus_annual, and personal_pro are
-- already synced. ca_enterprise and inactive *_v3* rows are intentionally untouched.
-- Do NOT apply live without review; existing paid customer subscriptions are not modified.

update public.billing_plans
set amount_inr_paise = 349000, updated_at = now()
where code = 'personal_pro_annual'
  and razorpay_plan_id = 'plan_Tp50m1PU7gO0oO'
  and amount_inr_paise = 399000;

update public.billing_plans
set amount_inr_paise = 69900, updated_at = now()
where code = 'ca_solo'
  and razorpay_plan_id = 'plan_Tp50Q1EvP9uvaB'
  and amount_inr_paise = 99900;

update public.billing_plans
set amount_inr_paise = 699000, updated_at = now()
where code = 'ca_solo_annual'
  and razorpay_plan_id = 'plan_Tp50j7HUI2Tkqx'
  and amount_inr_paise = 999000;

update public.billing_plans
set amount_inr_paise = 179900, updated_at = now()
where code = 'ca_practice'
  and razorpay_plan_id = 'plan_Tp50WFktXXXl0g'
  and amount_inr_paise = 249900;

update public.billing_plans
set amount_inr_paise = 1799000, updated_at = now()
where code = 'ca_practice_annual'
  and razorpay_plan_id = 'plan_Tp50pKDTHD3w1h'
  and amount_inr_paise = 2499000;

update public.billing_plans
set amount_inr_paise = 399900, updated_at = now()
where code = 'ca_firm'
  and razorpay_plan_id = 'plan_Tp50btVosqjuoI'
  and amount_inr_paise = 499900;

update public.billing_plans
set amount_inr_paise = 3999000, updated_at = now()
where code = 'ca_firm_annual'
  and razorpay_plan_id = 'plan_Tp50sEav7QIdTm'
  and amount_inr_paise = 4999000;

notify pgrst, 'reload schema';
