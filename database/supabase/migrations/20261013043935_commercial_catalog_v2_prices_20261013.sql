DO $$
BEGIN
 IF EXISTS (
  SELECT 1 FROM public.subscriptions s JOIN public.billing_plans bp ON bp.id=s.plan_id
  WHERE bp.amount_inr_paise>0 AND s.status IN ('active','authenticated','pending')
 ) THEN
  RAISE EXCEPTION 'paid_subscriptions_require_price_migration_and_customer_notice';
 END IF;
END $$;
WITH proposal(code, amount, uploads, pages, seats, clients, explanation) AS (
 VALUES
 ('personal_free',0,2,50,NULL::int,NULL::int,'For your own finances. Limited statement imports, review and basic spending insights.'),
 ('personal_plus',19900,20,350,NULL::int,NULL::int,'For your own finances. Multiple personal accounts, budgeting and subscription insights.'),
 ('personal_pro',34900,40,800,NULL::int,NULL::int,'For your own finances. Extended reporting, exports and historical analysis.'),
 ('personal_plus_annual',199000,20,350,NULL::int,NULL::int,'Annual Personal Plus subscription; monthly limits reset every month.'),
 ('personal_pro_annual',349000,40,800,NULL::int,NULL::int,'Annual Personal Pro subscription; monthly limits reset every month.'),
 ('ca_free',0,2,40,1,1,'Single-client CA evaluation tier; no professional accounting exports.'),
 ('ca_solo',69900,50,800,1,20,'For an independent CA/bookkeeper. Tally voucher preparation, ledger mapping and source review.'),
 ('ca_practice',179900,200,3000,5,75,'For a small practice. Client-scoped reviews, reconciliation and processing capacity.'),
 ('ca_firm',399900,600,8000,12,250,'For a firm. Shared CA workflows, scheduled exports and greater review capacity.'),
 ('ca_solo_annual',699000,50,800,1,20,'Annual CA Solo subscription; monthly limits still apply.'),
 ('ca_practice_annual',1799000,200,3000,5,75,'Annual CA Practice subscription; monthly limits still apply.'),
 ('ca_firm_annual',3999000,600,8000,12,250,'Annual CA Firm subscription; monthly limits still apply.')
)
UPDATE public.billing_plans bp
SET amount_inr_paise=p.amount,upload_limit=p.uploads,page_limit=p.pages,
seat_limit=p.seats,client_limit=p.clients,description=p.explanation,updated_at=now()
FROM proposal p WHERE bp.code=p.code;
