create or replace function public.get_effective_personal_entitlements(p_user_id uuid)
returns table(plan_id uuid,plan_code text,upload_limit integer,page_limit integer)
language sql stable security definer set search_path=public
as $$
 select p.id,p.code,p.upload_limit,p.page_limit from billing_plans p
 join subscriptions s on s.plan_id=p.id
 where s.user_id=p_user_id and p.family='personal' and p.active=true and s.status='active'
 order by s.created_at desc limit 1;
$$;

create or replace function public.get_monthly_personal_usage(p_user_id uuid)
returns table(upload_count bigint,page_count bigint)
language sql stable security definer set search_path=public
as $$
 select count(distinct d.id),
        coalesce(sum((select count(*) from transactions t where t.document_id=d.id)),0)
 from documents d join workspaces w on w.id=d.workspace_id
 where w.owner_id=p_user_id
 and d.created_at >= date_trunc('month',now());
$$;
