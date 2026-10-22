-- Reconcile Razorpay refunds and make PAYG credit reversals idempotent.
drop index if exists public.payg_ledger_payment_unique;

create unique index if not exists payg_ledger_payment_reason_unique
on public.payg_credit_ledger(payment_transaction_id, reason)
where payment_transaction_id is not null;

create or replace function public.apply_billing_webhook(
  p_event_id text,
  p_event_name text,
  p_created_at bigint,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
 event_row public.billing_webhook_events%rowtype;
 entity jsonb;
 payment jsonb;
 ord jsonb;
 refund jsonb;
 s public.subscriptions%rowtype;
 tx public.payment_transactions%rowtype;
 plan public.billing_plans%rowtype;
 next_status text;
 order_id text;
 v_pages integer;
 v_pack uuid;
 v_refund_id text;
 v_refund_payment_id text;
 v_refund_amount bigint;
 v_provider_refunded bigint;
 v_existing_refunded bigint;
 v_refunded_total bigint;
 v_refund_ids jsonb;
begin
 if length(p_event_id) not between 1 and 200 or p_created_at is null or p_created_at<0 then
  raise exception 'invalid_event';
 end if;

 insert into billing_webhook_events(razorpay_event_id,event_name,payload)
 values(p_event_id,p_event_name,p_payload)
 on conflict(razorpay_event_id) do nothing;

 select * into event_row
 from billing_webhook_events
 where razorpay_event_id=p_event_id
 for update;

 if event_row.processed_at is not null then
  return '{"received":true,"duplicate":true}'::jsonb;
 end if;

 entity:=p_payload->'subscription'->'entity';
 payment:=p_payload->'payment'->'entity';
 ord:=p_payload->'order'->'entity';
 refund:=p_payload->'refund'->'entity';

 if p_event_name like 'subscription.%' and entity->>'id' is not null then
  select * into s
  from subscriptions
  where razorpay_subscription_id=entity->>'id'
  for update;

  if s.id is null then raise exception 'subscription_not_synchronized'; end if;

  next_status:=case p_event_name
   when 'subscription.activated' then 'active'
   when 'subscription.charged' then 'active'
   when 'subscription.resumed' then 'active'
   when 'subscription.authenticated' then 'authenticated'
   when 'subscription.pending' then 'pending'
   when 'subscription.halted' then 'halted'
   when 'subscription.paused' then 'paused'
   when 'subscription.cancelled' then 'cancelled'
   when 'subscription.completed' then 'completed'
   when 'subscription.expired' then 'expired'
   else null
  end;

  if next_status='cancelled'
    and coalesce(entity->>'cancel_at_cycle_end','0') in ('1','true')
    and to_timestamp((entity->>'current_end')::double precision)>now()
  then
   next_status:='active';
  end if;

  if next_status is not null
    and p_created_at>=s.provider_event_at
    and not (
      p_created_at=s.provider_event_at
      and s.status in ('cancelled','completed','expired')
      and next_status not in ('cancelled','completed','expired')
    )
  then
   select * into plan
   from billing_plans
   where razorpay_plan_id=entity->>'plan_id';

   if plan.id is null or plan.family<>(select family from billing_plans where id=s.plan_id) then
    raise exception 'provider_plan_mismatch';
   end if;

   update subscriptions
   set status=next_status,
       plan_id=plan.id,
       billing_interval=plan.billing_interval,
       provider_event_at=p_created_at,
       current_period_start=to_timestamp((entity->>'current_start')::double precision),
       current_period_end=to_timestamp((entity->>'current_end')::double precision),
       cancel_at_period_end=coalesce(entity->>'cancel_at_cycle_end','0') in ('1','true'),
       razorpay_customer_id=entity->>'customer_id',
       metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object(
        'razorpay_event',p_event_name,
        'plan_change','reconciled'
       )
   where id=s.id;
  end if;

  if p_event_name='subscription.charged' and payment->>'id' is not null then
   insert into payment_transactions(
    user_id,workspace_id,plan_id,subscription_id,kind,status,
    amount_inr_paise,currency,razorpay_order_id,razorpay_payment_id,metadata
   )
   values(
    s.user_id,s.workspace_id,coalesce(plan.id,s.plan_id),s.id,'subscription',
    case when payment->>'status'='captured' then 'captured' else 'authorized' end,
    (payment->>'amount')::integer,payment->>'currency',payment->>'order_id',payment->>'id',
    jsonb_build_object('webhook_event',p_event_name)
   )
   on conflict(razorpay_payment_id) do update
   set status=case when payment_transactions.status='captured' then 'captured' else excluded.status end;
  end if;
 end if;

 if p_event_name in ('payment.captured','payment.authorized','payment.failed','order.paid') then
  order_id:=coalesce(payment->>'order_id',ord->>'id');

  select * into tx
  from payment_transactions
  where razorpay_order_id=order_id
  for update;

  if tx.id is not null then
   next_status:=case p_event_name
    when 'payment.failed' then 'failed'
    when 'payment.authorized' then 'authorized'
    else 'captured'
   end;

   if next_status='captured'
     and (
      coalesce(payment->>'currency',ord->>'currency') is distinct from tx.currency
      or coalesce(payment->>'amount',ord->>'amount_paid')::bigint is distinct from tx.amount_inr_paise::bigint
     )
   then
    raise exception 'payment_amount_mismatch';
   end if;

   if tx.status='captured' then next_status:='captured'; end if;

   update payment_transactions
   set status=next_status,
       razorpay_payment_id=coalesce(payment->>'id',razorpay_payment_id),
       metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('webhook_event',p_event_name)
   where id=tx.id;

   if next_status='captured' and tx.kind='payg' then
    v_pages:=(tx.metadata->>'pages')::integer;
    select id into v_pack from payg_packs where code=tx.metadata->>'pack_code';

    if v_pages is null or v_pages<1 or v_pack is null or tx.workspace_id is null then
     raise exception 'invalid_payg_purchase';
    end if;

    insert into payg_credit_ledger(
     user_id,workspace_id,pack_id,payment_transaction_id,pages_delta,reason
    )
    values(tx.user_id,tx.workspace_id,v_pack,tx.id,v_pages,'payg_purchase')
    on conflict do nothing;
   end if;
  end if;
 end if;

 if p_event_name='refund.processed' then
  v_refund_id:=refund->>'id';
  v_refund_payment_id:=coalesce(refund->>'payment_id',payment->>'id');
  v_refund_amount:=nullif(refund->>'amount','')::bigint;

  if v_refund_id is null
     or v_refund_payment_id is null
     or v_refund_amount is null
     or v_refund_amount<=0
  then
   raise exception 'invalid_refund_payload';
  end if;

  select * into tx
  from payment_transactions
  where razorpay_payment_id=v_refund_payment_id
  for update;

  if tx.id is null then
   raise exception 'refund_payment_not_synchronized';
  end if;

  if coalesce(refund->>'currency',payment->>'currency',tx.currency) is distinct from tx.currency then
   raise exception 'refund_currency_mismatch';
  end if;

  v_refund_ids:=coalesce(tx.metadata->'refund_ids','[]'::jsonb);
  if jsonb_typeof(v_refund_ids)<>'array' then
   v_refund_ids:='[]'::jsonb;
  end if;

  if not (v_refund_ids ? v_refund_id) then
   v_existing_refunded:=coalesce(nullif(tx.metadata->>'refunded_amount_paise','')::bigint,0);
   v_provider_refunded:=coalesce(nullif(payment->>'amount_refunded','')::bigint,0);
   v_refunded_total:=greatest(v_provider_refunded,v_existing_refunded+v_refund_amount);

   if v_refunded_total>tx.amount_inr_paise::bigint then
    raise exception 'refund_amount_mismatch';
   end if;

   next_status:=case
    when v_refunded_total=tx.amount_inr_paise::bigint then 'refunded'
    else 'partially_refunded'
   end;

   update payment_transactions
   set status=next_status,
       metadata=coalesce(metadata,'{}'::jsonb)
        ||jsonb_build_object(
          'webhook_event',p_event_name,
          'last_refund_id',v_refund_id,
          'refunded_amount_paise',v_refunded_total,
          'refund_ids',v_refund_ids||to_jsonb(v_refund_id)
        )
        ||case
          when kind='payg' and next_status='partially_refunded'
          then jsonb_build_object('payg_partial_refund_review_required',true)
          else '{}'::jsonb
        end
   where id=tx.id;

   if tx.kind='payg' and next_status='refunded' then
    v_pages:=(tx.metadata->>'pages')::integer;
    select id into v_pack from payg_packs where code=tx.metadata->>'pack_code';

    if v_pages is null or v_pages<1 or v_pack is null or tx.workspace_id is null then
     raise exception 'invalid_payg_refund';
    end if;

    insert into payg_credit_ledger(
     user_id,workspace_id,pack_id,payment_transaction_id,pages_delta,reason
    )
    values(tx.user_id,tx.workspace_id,v_pack,tx.id,-v_pages,'payg_refund_reversal')
    on conflict do nothing;
   end if;
  end if;
 end if;

 update billing_webhook_events
 set processed_at=now(),processing_error=null
 where razorpay_event_id=p_event_id;

 return '{"received":true}'::jsonb;
end;
$$;

revoke all on function public.apply_billing_webhook(text,text,bigint,jsonb)
from public,anon,authenticated;

grant execute on function public.apply_billing_webhook(text,text,bigint,jsonb)
to service_role;
