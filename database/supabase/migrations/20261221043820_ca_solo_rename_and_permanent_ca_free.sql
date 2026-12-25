-- 1. CA Solo: ca_solo and ca_solo_annual carry the plan label "CA Solo" (was "CA Starter").
-- 2. CA Free: a permanent recurring free tier that mirrors Personal Free. Usage is already counted per
--    calendar month (document_usage.period_start) and cleared by the audited monthly reset, so the page and
--    upload caps below are monthly allowances, not a one-time trial. Limits are kept as they are live
--    (25 pages, 2 uploads, 2 clients); only the label and description change, and a missing cap is
--    backfilled rather than left unlimited.
UPDATE public.billing_plans
SET name = 'CA Solo',
    description = CASE code
      WHEN 'ca_solo_annual' THEN 'Annual CA Solo subscription (2 months free).'
      ELSE description
    END,
    updated_at = now()
WHERE code IN ('ca_solo', 'ca_solo_annual') AND name IS DISTINCT FROM 'CA Solo';

UPDATE public.billing_plans
SET name = 'CA Free',
    description = 'Free every month: 25 pages and 2 uploads on up to 2 clients. Limits reset monthly, like Personal Free.',
    page_limit = CASE WHEN coalesce(page_limit, 0) <= 0 THEN 25 ELSE page_limit END,
    upload_limit = coalesce(upload_limit, 2),
    client_limit = coalesce(client_limit, 2),
    updated_at = now()
WHERE code = 'ca_free';
