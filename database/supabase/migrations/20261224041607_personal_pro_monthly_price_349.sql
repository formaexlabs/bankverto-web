-- Match the public pricing page and the Razorpay plan for Personal Pro monthly.
-- The annual price is deliberately unchanged.
update public.billing_plans
set amount_inr_paise = 34900
where code = 'personal_pro' and amount_inr_paise = 39900;

notify pgrst, 'reload schema';
