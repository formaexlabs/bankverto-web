-- Administrative waivers preserve the durable usage ledger and original billing period.
-- Clients retain read-only access: only a trusted administrative operation can waive usage.
alter table public.document_usage add column quota_reset_at timestamptz;
comment on column public.document_usage.quota_reset_at is 'Timestamp of an explicit administrative monthly quota reset. Original uploads/pages remain retained for audit and retry idempotency.';

CREATE OR REPLACE FUNCTION public.enforce_document_page_quota(p_document_id uuid, p_page_count integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare u public.document_usage%rowtype; p public.billing_plans%rowtype; v_used bigint; v_delta integer; v_overage integer; v_available bigint; v_owner uuid;
begin
 if p_page_count is null or p_page_count<1 then raise exception 'invalid_page_count'; end if;
 select * into u from public.document_usage where document_id=p_document_id;
 if u.document_id is null then raise exception 'usage_record_missing'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u.workspace_id::text,0));
 select * into u from public.document_usage where document_id=p_document_id for update;
 -- Retried reset-era documents remain idempotent and do not consume the renewed allowance.
 if u.quota_reset_at is not null then
   update public.document_usage set pages=greatest(pages,p_page_count) where document_id=p_document_id;
   return;
 end if;
 v_delta:=greatest(0,p_page_count-u.pages);
 if v_delta=0 then return; end if;
 select owner_id into v_owner from public.workspaces where id=u.workspace_id;
 select * into p from public.billing_plans where id=public.effective_workspace_plan(u.workspace_id);
 if p.id is null then raise exception 'plan_unavailable'; end if;

 if p.code='ca_free' then
   select coalesce(sum(du.pages),0) into v_used
   from public.document_usage du
   join public.workspaces wu on wu.id=du.workspace_id
   join public.billing_plans bp on bp.id=public.effective_workspace_plan(wu.id)
   where du.quota_reset_at is null and wu.owner_id=v_owner
     and wu.workspace_type='ca'
     and du.period_start=u.period_start
     and bp.code='ca_free';
 else
   select coalesce(sum(pages),0) into v_used
   from public.document_usage
   where quota_reset_at is null and workspace_id=u.workspace_id and period_start=u.period_start;
 end if;

 if exists(select 1 from public.profiles where id=v_owner and role='admin') or p.page_limit is null then
   v_overage:=0;
 else
   v_overage:=greatest(0,v_used+v_delta-p.page_limit)-greatest(0,v_used-p.page_limit);
 end if;

 if v_overage>0 then
   if p.family='personal' or p.code='ca_free' then
     raise exception 'monthly_page_limit_reached';
   end if;
   select coalesce(sum(pages_delta),0) into v_available
   from public.payg_credit_ledger
   where workspace_id=u.workspace_id and (expires_at is null or expires_at>now());
   if v_available<v_overage then raise exception 'ca_page_quota_reached'; end if;
   insert into public.payg_credit_ledger(user_id,workspace_id,pages_delta,reason)
   values(v_owner,u.workspace_id,-v_overage,'processing_usage');
 end if;
 update public.document_usage
 set pages=greatest(pages,p_page_count),payg_pages=payg_pages+v_overage
 where document_id=p_document_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.enforce_document_upload_quota()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_plan public.billing_plans%rowtype; v_used bigint; v_owner uuid; v_period date;
begin
 new.created_at:=now();
 select owner_id into v_owner from public.workspaces where id=new.workspace_id;
 if v_owner is null then raise exception 'workspace_not_found'; end if;
 if auth.role()='authenticated' and (new.uploaded_by is distinct from auth.uid() or not public.is_workspace_member(new.workspace_id)) then
   raise exception 'workspace_access_denied';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(new.uploaded_by::text,1));
 perform pg_advisory_xact_lock(hashtextextended(new.workspace_id::text,0));
 v_period:=date_trunc('month',now() at time zone 'UTC')::date;
 select * into v_plan from public.billing_plans where id=public.effective_workspace_plan(new.workspace_id);
 if v_plan.id is null then raise exception 'plan_unavailable'; end if;

 if v_plan.code in ('personal_free','ca_free') then
   select count(*) into v_used
   from public.document_usage du
   join public.workspaces wu on wu.id=du.workspace_id
   join public.billing_plans bp on bp.id=public.effective_workspace_plan(wu.id)
   where du.quota_reset_at is null and du.period_start=v_period
     and du.user_id=new.uploaded_by
     and bp.code in ('personal_free','ca_free');
 else
   select count(*) into v_used
   from public.document_usage
   where quota_reset_at is null and period_start=v_period and workspace_id=new.workspace_id;
 end if;

 if not exists(select 1 from public.profiles where id=v_owner and role='admin')
    and v_plan.upload_limit is not null and v_used>=v_plan.upload_limit then
   raise exception 'monthly_upload_limit_reached';
 end if;
 insert into public.document_usage(document_id,workspace_id,user_id,period_start)
 values(new.id,new.workspace_id,new.uploaded_by,v_period);
 new.page_count:=null;
 return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.get_ca_workspace_usage(p_workspace_id uuid)
 RETURNS TABLE(workspace_id uuid, plan_code text, plan_name text, page_limit integer, pages_used bigint, payg_balance bigint, seat_limit integer, seats_used bigint, client_limit integer, clients_used bigint, subscription_status text, current_period_start timestamp with time zone, current_period_end timestamp with time zone, cancel_at_period_end boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
 if not public.is_ca_workspace_manager(p_workspace_id) then raise exception 'workspace_manager_required'; end if;
 if not exists(select 1 from public.workspaces where id=p_workspace_id and workspace_type='ca') then raise exception 'ca_workspace_required'; end if;
 return query
 select p_workspace_id,p.code,p.name,p.page_limit,
  (select coalesce(sum(u.pages),0)::bigint from public.document_usage u where u.quota_reset_at is null and u.workspace_id=p_workspace_id and u.period_start=date_trunc('month',now() at time zone 'UTC')::date),
  (select coalesce(sum(l.pages_delta),0)::bigint from public.payg_credit_ledger l where l.workspace_id=p_workspace_id and (l.expires_at is null or l.expires_at>now())),
  p.seat_limit,(select count(*) from public.workspace_members m where m.workspace_id=p_workspace_id and m.client_id is null),
  p.client_limit,(select count(*) from public.ca_clients c where c.workspace_id=p_workspace_id and c.status<>'archived'),
  coalesce(s.status,'free'),s.current_period_start,s.current_period_end,coalesce(s.cancel_at_period_end,false)
 from public.billing_plans p
 left join lateral(
  select * from public.subscriptions s
  where s.workspace_id=p_workspace_id and s.plan_id=p.id and s.status='active' and s.current_period_end>now()
  order by s.created_at desc limit 1
 ) s on true
 where p.id=public.effective_workspace_plan(p_workspace_id);
end; $function$
;

CREATE OR REPLACE FUNCTION public.get_monthly_personal_usage(p_user_id uuid)
 RETURNS TABLE(upload_count bigint, page_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 select count(*),coalesce(sum(u.pages) filter(where w.workspace_type='personal'),0) from public.document_usage u left join public.workspaces w on w.id=u.workspace_id
 where p_user_id=auth.uid() and u.user_id=p_user_id and (w.workspace_type='personal' or exists(select 1 from public.billing_plans p where p.id=public.current_personal_plan(p_user_id) and p.code='personal_free'))
 and u.quota_reset_at is null and u.period_start=date_trunc('month',now() at time zone 'UTC')::date;
$function$
;

