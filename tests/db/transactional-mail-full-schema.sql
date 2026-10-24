-- Run only in a disposable full-schema reconstruction. All fixtures roll back.
begin;
do $test$
declare
 uid uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); pid uuid; wid uuid; cadence text; claimed record; n int;
begin
 insert into auth.users(id,email,raw_user_meta_data) values(uid,'synthetic-mail-replay@example.invalid',
 '{"terms_accepted":true,"adult_confirmed":true,"terms_version":"2026-10-23","privacy_version":"2026-10-23"}');
 select count(*) into n from public.transactional_emails where user_id=uid;
 if n<>0 then raise exception 'unconfirmed welcome'; end if;
 update auth.users set email_confirmed_at=now() where id=uid;
 update auth.users set email_confirmed_at=now() where id=uid;
 select count(*) into n from public.transactional_emails where user_id=uid;
 if n<>1 then raise exception 'welcome deduplication'; end if;
 select id,billing_interval into pid,cadence from public.billing_plans where family='personal' and amount_inr_paise>0 and active limit 1;
 if pid is null then raise exception 'paid fixture plan missing'; end if;
 select id into wid from public.workspaces where owner_id=uid limit 1;
 insert into public.subscriptions(id,user_id,workspace_id,plan_id,billing_interval,status) values(sid,uid,null,pid,cadence,'created');
 select count(*) into n from public.transactional_emails where user_id=uid;
 if n<>1 then raise exception 'checkout reservation mailed'; end if;
 update public.subscriptions set status='active' where id=sid;
 update public.subscriptions set status='active' where id=sid;
 select count(*) into n from public.transactional_emails where user_id=uid;
 if n<>2 then raise exception 'activation deduplication'; end if;
 for claimed in select * from public.claim_transactional_emails(uid) loop
   if claimed.attempts<>1 or claimed.lease_token is null then raise exception 'invalid claim'; end if;
   perform public.complete_transactional_email(claimed.id,gen_random_uuid(),'wrong-lease');
   if exists(select 1 from public.transactional_emails where id=claimed.id and sent_at is not null) then raise exception 'lease bypass'; end if;
   perform public.complete_transactional_email(claimed.id,claimed.lease_token,'synthetic-receipt');
 end loop;
 if exists(select 1 from public.transactional_emails where user_id=uid and (sent_at is null or recipient is not null or plan_name is not null)) then raise exception 'receipt or redaction'; end if;
 if exists(select 1 from public.claim_transactional_emails(uid)) then raise exception 'sent rows reclaimed'; end if;
 if has_table_privilege('anon','public.transactional_emails','SELECT')
 or has_table_privilege('authenticated','public.transactional_emails','INSERT')
 or has_function_privilege('authenticated','public.claim_transactional_emails(uuid)','EXECUTE')
 or has_function_privilege('anon','public.complete_transactional_email(uuid,uuid,text)','EXECUTE') then raise exception 'public access'; end if;
 raise notice 'PASS full-schema signup, confirmation, activation, replay, leases, receipts, privacy and access grants';
end $test$;
rollback;
