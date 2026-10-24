-- Transactional outbox; no historical mail is backfilled.
create table public.transactional_emails (
 id uuid primary key default gen_random_uuid(),
 dedupe_key text not null unique,
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check (kind in ('welcome','subscription')),
 recipient text,
 plan_name text,
 created_at timestamptz not null default now(),
 attempts integer not null default 0,
 lease_token uuid,
 lease_until timestamptz,
 sent_at timestamptz,
 provider_id text
);
alter table public.transactional_emails enable row level security;
revoke all on public.transactional_emails from public, anon, authenticated;
grant all on public.transactional_emails to service_role;
create index transactional_emails_pending on public.transactional_emails(created_at) where sent_at is null;

create function public.enqueue_bankverto_welcome() returns trigger
language plpgsql security definer set search_path = public as $$
begin
 if new.email_confirmed_at is not null and new.email is not null then
  if tg_op = 'INSERT' then
   insert into public.transactional_emails(dedupe_key,user_id,kind,recipient)
   values ('welcome:'||new.id,new.id,'welcome',new.email) on conflict do nothing;
  elsif old.email_confirmed_at is null then
   insert into public.transactional_emails(dedupe_key,user_id,kind,recipient)
   values ('welcome:'||new.id,new.id,'welcome',new.email) on conflict do nothing;
  end if;
 end if;
 return new;
end $$;
revoke all on function public.enqueue_bankverto_welcome() from public,anon,authenticated;
create trigger bankverto_welcome_email after insert or update of email_confirmed_at on auth.users
for each row execute function public.enqueue_bankverto_welcome();

create function public.enqueue_bankverto_subscription_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
 if new.status='active' then
  insert into public.transactional_emails(dedupe_key,user_id,kind,recipient,plan_name)
  select 'subscription:'||new.id||':'||new.plan_id,new.user_id,'subscription',u.email,p.name
  from auth.users u join public.billing_plans p on p.id=new.plan_id
  where u.id=new.user_id and u.email_confirmed_at is not null and p.amount_inr_paise>0
  on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function public.enqueue_bankverto_subscription_email() from public,anon,authenticated;
create trigger bankverto_subscription_email after insert or update of status,plan_id on public.subscriptions
for each row execute function public.enqueue_bankverto_subscription_email();

create function public.claim_transactional_emails(p_user_id uuid default null)
returns setof public.transactional_emails language sql security definer set search_path=public as $$
 with candidates as (
 select id from public.transactional_emails
 where sent_at is null and attempts<5
 -- Resend idempotency lasts 24h. Older uncertain sends require receipt review.
 and created_at>now()-interval '23 hours'
 and (lease_until is null or lease_until<now())
 and (p_user_id is null or user_id=p_user_id)
 order by created_at limit 3 for update skip locked
 ) update public.transactional_emails m
 set attempts=m.attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes'
 from candidates c where m.id=c.id returning m.*;
$$;
create function public.complete_transactional_email(p_id uuid,p_lease uuid,p_provider_id text)
returns void language sql security definer set search_path=public as $$
 update public.transactional_emails set sent_at=now(),provider_id=left(p_provider_id,200),
 recipient=null,plan_name=null,lease_until=null
 where id=p_id and lease_token=p_lease and sent_at is null;
$$;
revoke all on function public.claim_transactional_emails(uuid) from public,anon,authenticated;
revoke all on function public.complete_transactional_email(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.claim_transactional_emails(uuid) to service_role;
grant execute on function public.complete_transactional_email(uuid,uuid,text) to service_role;
