-- Catalog v3 is STAGED, not live. Rows are inserted inactive and without Razorpay plan ids so existing
-- subscribers keep their current entitlements. To launch: create the Razorpay plans, store razorpay_plan_id,
-- then set active=true for v3 rows and active=false for the superseded codes in a follow-up migration.
insert into public.billing_plans(family,code,name,description,billing_interval,amount_inr_paise,page_limit,client_limit,features,active,sort_order)
values
 ('personal','personal_free_v3','Free','15 pages/mo, 1 account, top 3 subscriptions','monthly',0,15,null,'{"accounts":1,"subscriptions_visible":3}',false,10),
 ('personal','personal_plus_v3','Personal Plus','150 pages/mo, 4 accounts, unlimited subscriptions with revoke, XLSX export','monthly',19900,150,null,'{"accounts":4,"subscriptions_visible":null,"revoke":true,"xlsx_export":true}',false,11),
 ('personal','personal_plus_v3_annual','Personal Plus (annual)','Two months free','yearly',199900,150,null,'{"accounts":4,"subscriptions_visible":null,"revoke":true,"xlsx_export":true}',false,12),
 ('personal','personal_pro_v3','Personal Pro','500 pages/mo, unlimited accounts, bulk pattern rules, ITR and accountant summary pack','monthly',39900,500,null,'{"accounts":null,"bulk_rules":true,"itr_pack":true}',false,13),
 ('personal','personal_pro_v3_annual','Personal Pro (annual)','Two months free','yearly',399900,500,null,'{"accounts":null,"bulk_rules":true,"itr_pack":true}',false,14),
 ('ca','ca_trial_v3','CA Free Trial','2 clients, 25 pages','monthly',0,25,2,'{}',false,20),
 ('ca','ca_starter_v3','CA Starter','25 clients, 600 pages/mo','monthly',99900,600,25,'{}',false,21),
 ('ca','ca_starter_v3_annual','CA Starter (annual)','Two months free','yearly',999000,600,25,'{}',false,22),
 ('ca','ca_practice_v3','CA Practice','100 clients, 2,000 pages/mo','monthly',249900,2000,100,'{}',false,23),
 ('ca','ca_practice_v3_annual','CA Practice (annual)','Two months free','yearly',2499000,2000,100,'{}',false,24),
 ('ca','ca_firm_v3','CA Firm','Unlimited clients, 5,000 pages/mo','monthly',499900,5000,null,'{}',false,25),
 ('ca','ca_firm_v3_annual','CA Firm (annual)','Two months free','yearly',4999000,5000,null,'{}',false,26)
on conflict (code) do nothing;

insert into public.payg_packs(code,name,pages,amount_inr_paise,active,sort_order)
values ('pages_500_v3','500 pages',500,75000,false,12),('pages_2000_v3','2,000 pages',2000,240000,false,13),('pages_5000_v3','5,000 pages',5000,450000,false,14)
on conflict (code) do nothing;
