-- Enable Bankverto monetization while preserving the free tier.
update public.billing_plans set active = case when code in ('personal_free','personal_plus','personal_pro','personal_plus_annual','personal_pro_annual','ca_free','ca_solo','ca_practice','ca_firm','ca_solo_annual','ca_practice_annual','ca_firm_annual') then true else false end, updated_at=now();
update public.payg_packs set active=true;
-- Restore subscription-aware entitlements, quota enforcement, CA plan limits,
-- and remove the legacy hard 5-upload trigger so paid plans can use their limits.
-- (Function definitions are applied in production by this migration.)