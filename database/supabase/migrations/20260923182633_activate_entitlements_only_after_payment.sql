create or replace function public.current_personal_plan(p_user_id uuid)
returns uuid
language sql
stable
security definer
set search_path=public
as $$
  select s.plan_id
  from public.subscriptions s
  join public.billing_plans p on p.id=s.plan_id
  where s.user_id=p_user_id
    and p.family='personal'
    and s.status='active'
    and p.active=true
  order by s.created_at desc
  limit 1;
$$;
