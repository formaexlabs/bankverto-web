-- Already applied to production on 2026-12-15 (version 20261215044724).
-- 1. trigger_processing_worker was SECURITY DEFINER and executable by any signed-in
--    user, so it could make the database POST to an arbitrary URL with an arbitrary
--    bearer token. Processing now continues through Vercel Queues only.
-- 2. Signed-in users call normalize_subscription_counterparty from the subscription
--    RPCs; without EXECUTE those requests failed with 403.
drop function if exists public.trigger_processing_worker(text, text, jsonb);
grant execute on function public.normalize_subscription_counterparty(text) to authenticated;
