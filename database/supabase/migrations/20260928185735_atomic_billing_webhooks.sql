alter table public.subscriptions add column provider_event_at bigint not null default 0;
create function public.apply_billing_webhook(p_event_id text,p_event_name text,p_created_at bigint,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare event_row public.billing_webhook_events%rowtype; entity jsonb; payment jsonb; ord jsonb;
 s public.subscriptions%rowtype; tx public.payment_transactions%rowtype; plan public.billing_plans%rowtype;
 next_status text; order_id text; v_pages integer; v_pack uuid;
begin
 if length(p_event_id) not between 1 and 200 or p_created_at is null or p_created_at<0 then raise exception 'invalid_event'; end if;
 insert into billing_webhook_events(razorpay_event_id,event_name,payload) values(p_event_id,p_event_name,p_payload) on conflict(razorpay_event_id) do nothing;
 select * into event_row from billing_webhook_events where razorpay_event_id=p_event_id for update;
 if event_row.processed_at is not null then return '{"received":true,"duplicate":true}'::jsonb; end if;
 entity:=p_payload->'subscription'->'entity';payment:=p_payload->'payment'->'entity';ord:=p_payload->'order'->'entity';
 if p_event_name like 'subscription.%' and entity->>'id' is not null then
  select * into s from subscriptions where razorpay_subscription_id=entity->>'id' for update;
  if s.id is null then raise exception 'subscription_not_synchronized'; end if;
  next_status:=case p_event_name when 'subscription.activated' then 'active' when 'subscription.charged' then 'active' when 'subscription.resumed' then 'active' when 'subscription.authenticated' then 'authenticated' when 'subscription.pending' then 'pending' when 'subscription.halted' then 'halted' when 'subscription.paused' then 'paused' when 'subscription.cancelled' then 'cancelled' when 'subscription.completed' then 'completed' when 'subscription.expired' then 'expired' else null end;
  if next_status='cancelled' and coalesce(entity->>'cancel_at_cycle_end','0') in ('1','true') and to_timestamp((entity->>'current_end')::double precision)>now() then next_status:='active'; end if;
  if next_status is not null and p_created_at>=s.provider_event_at and not (p_created_at=s.provider_event_at and s.status in ('cancelled','completed','expired') and next_status not in ('cancelled','completed','expired')) then
   select * into plan from billing_plans where razorpay_plan_id=entity->>'plan_id';
   if plan.id is null or plan.family<>(select family from billing_plans where id=s.plan_id) then raise exception 'provider_plan_mismatch'; end if;
   update subscriptions set status=next_status,plan_id=plan.id,billing_interval=plan.billing_interval,provider_event_at=p_created_at,
    current_period_start=to_timestamp((entity->>'current_start')::double precision),current_period_end=to_timestamp((entity->>'current_end')::double precision),
    cancel_at_period_end=coalesce(entity->>'cancel_at_cycle_end','0') in ('1','true'),razorpay_customer_id=entity->>'customer_id',
    metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('razorpay_event',p_event_name,'plan_change','reconciled') where id=s.id;
  end if;
  if p_event_name='subscription.charged' and payment->>'id' is not null then
   insert into payment_transactions(user_id,workspace_id,plan_id,subscription_id,kind,status,amount_inr_paise,currency,razorpay_order_id,razorpay_payment_id,metadata)
   values(s.user_id,s.workspace_id,coalesce(plan.id,s.plan_id),s.id,'subscription',case when payment->>'status'='captured' then 'captured' else 'authorized' end,(payment->>'amount')::integer,payment->>'currency',payment->>'order_id',payment->>'id',jsonb_build_object('webhook_event',p_event_name))
   on conflict(razorpay_payment_id) do update set status=case when payment_transactions.status='captured' then 'captured' else excluded.status end;
  end if;
 end if;
 if p_event_name in ('payment.captured','payment.authorized','payment.failed','order.paid') then
  order_id:=coalesce(payment->>'order_id',ord->>'id');
  select * into tx from payment_transactions where razorpay_order_id=order_id for update;
  if tx.id is not null then
   next_status:=case p_event_name when 'payment.failed' then 'failed' when 'payment.authorized' then 'authorized' else 'captured' end;
   if next_status='captured' and (coalesce(payment->>'currency',ord->>'currency') is distinct from tx.currency or coalesce(payment->>'amount',ord->>'amount_paid')::bigint is distinct from tx.amount_inr_paise::bigint) then raise exception 'payment_amount_mismatch'; end if;
   if tx.status='captured' then next_status:='captured'; end if;
   update payment_transactions set status=next_status,razorpay_payment_id=coalesce(payment->>'id',razorpay_payment_id),metadata=metadata||jsonb_build_object('webhook_event',p_event_name) where id=tx.id;
   if next_status='captured' and tx.kind='payg' then
    v_pages:=(tx.metadata->>'pages')::integer;
    select id into v_pack from payg_packs where code=tx.metadata->>'pack_code';
    if v_pages is null or v_pages<1 or v_pack is null or tx.workspace_id is null then raise exception 'invalid_payg_purchase'; end if;
    insert into payg_credit_ledger(user_id,workspace_id,pack_id,payment_transaction_id,pages_delta,reason)
    values(tx.user_id,tx.workspace_id,v_pack,tx.id,v_pages,'payg_purchase') on conflict do nothing;
   end if;
  end if;
 end if;
 update billing_webhook_events set processed_at=now(),processing_error=null where razorpay_event_id=p_event_id;
 return '{"received":true}'::jsonb;
end; $$;
revoke all on function public.apply_billing_webhook(text,text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.apply_billing_webhook(text,text,bigint,jsonb) to service_role;
