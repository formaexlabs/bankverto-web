-- Commercial entitlement hardening: CA Free acquisition tier, anti-multiplication quotas,
-- downgrade-safe collaboration access, and database-enforced premium workflow gates.

update public.billing_plans
set page_limit=500,
    upload_limit=5,
    seat_limit=1,
    client_limit=5,
    features='["pdf_upload","csv_upload","jpg_upload","png_upload","encrypted_pdf","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","subscription_detection","duplicate_detection","review_queues","provenance","reconciliation","csv_export","xlsx_export"]'::jsonb,
    description='CA-grade statement processing for evaluation and light use. 5 uploads and 500 pages per month across free CA workspaces, 1 practice seat and up to 5 client records.',
    updated_at=now()
where code='ca_free' and family='ca';

create or replace function public.is_workspace_member(wid uuid)
returns boolean language sql stable security definer set search_path='public'
as $function$
  select exists(
    select 1 from public.workspaces w
    left join public.billing_plans p on p.id=public.effective_workspace_plan(w.id)
    where w.id=wid and (
      w.owner_id=(select auth.uid())
      or exists(
        select 1 from public.workspace_members wm
        where wm.workspace_id=w.id and wm.user_id=(select auth.uid())
          and (
            w.workspace_type='personal'
            or (w.workspace_type='ca' and p.family='ca' and (p.seat_limit is null or p.seat_limit>1))
          )
      )
    )
  );
$function$;

create or replace function public.is_ca_workspace_manager(p_workspace_id uuid)
returns boolean language sql stable security definer set search_path='public'
as $function$
  select public.is_admin() or exists(
    select 1 from public.workspaces w
    where w.id=p_workspace_id and w.workspace_type='ca'
      and (
        w.owner_id=(select auth.uid())
        or exists(
          select 1 from public.workspace_members wm
          where wm.workspace_id=w.id and wm.user_id=(select auth.uid())
            and wm.role='admin' and public.is_workspace_member(w.id)
        )
      )
  );
$function$;

create or replace function public.can_access_ca_client(p_client_id uuid)
returns boolean language sql stable security definer set search_path='public'
as $function$
  select exists(
    select 1 from public.ca_clients c
    join public.workspaces w on w.id=c.workspace_id
    where c.id=p_client_id and w.workspace_type='ca'
      and (
        public.is_admin() or public.is_ca_workspace_manager(c.workspace_id)
        or (
          public.is_workspace_member(c.workspace_id)
          and exists(
            select 1 from public.workspace_members wm
            where wm.workspace_id=c.workspace_id and wm.user_id=(select auth.uid()) and wm.client_id=c.id
          )
        )
      )
  );
$function$;

create or replace function public.can_access_ca_document(p_document_id uuid)
returns boolean language sql stable security definer set search_path='public'
as $function$
  select exists(
    select 1 from public.documents d
    join public.workspaces w on w.id=d.workspace_id
    where d.id=p_document_id and w.workspace_type='ca'
      and (
        public.is_admin() or public.is_ca_workspace_manager(d.workspace_id)
        or (
          public.is_workspace_member(d.workspace_id)
          and exists(
            select 1 from public.client_documents cd
            join public.workspace_members wm
              on wm.client_id=cd.client_id and wm.workspace_id=d.workspace_id and wm.user_id=(select auth.uid())
            where cd.document_id=d.id
          )
        )
      )
  );
$function$;

create or replace function public.get_user_ca_workspaces()
returns table(workspace_id uuid,workspace_name text,role public.app_role,client_id uuid,client_name text)
language sql security definer set search_path='public'
as $function$
  select w.id,w.name,wm.role,wm.client_id,c.name
  from public.workspace_members wm
  join public.workspaces w on w.id=wm.workspace_id
  left join public.ca_clients c on c.id=wm.client_id
  where wm.user_id=(select auth.uid()) and w.workspace_type='ca'
    and (w.owner_id=(select auth.uid()) or public.is_workspace_member(w.id))
  order by w.created_at asc;
$function$;

create or replace function public.has_plan_feature(p_user_id uuid,p_workspace_id uuid,p_feature_key text)
returns boolean language plpgsql stable security definer set search_path='public'
as $function$
declare v_plan public.billing_plans%rowtype;v_base text;v_features jsonb;
begin
 if auth.uid() is null or p_user_id is distinct from auth.uid() or not public.is_workspace_member(p_workspace_id)
   or p_feature_key is null or length(p_feature_key)>100 then return false; end if;
 if public.is_admin() then return true; end if;
 select * into v_plan from public.billing_plans where id=public.effective_workspace_plan(p_workspace_id);
 if v_plan.id is null then return false; end if;
 v_features:=coalesce(v_plan.features,'[]'::jsonb);
 foreach v_base in array case when v_plan.family='personal'
   then array['personal_pro','personal_plus','personal_free']
   else array['ca_firm','ca_practice','ca_solo'] end loop
   if (v_base='personal_pro' and v_features ? 'all_pro')
      or (v_base='personal_plus' and v_features ? 'all_plus')
      or (v_base='personal_free' and v_features ? 'all_free')
      or (v_base='ca_firm' and v_features ? 'all_firm')
      or (v_base='ca_practice' and v_features ? 'all_practice')
      or (v_base='ca_solo' and v_features ? 'all_solo') then
     v_features:=v_features||coalesce((select features from public.billing_plans where code=v_base),'[]'::jsonb);
   end if;
 end loop;
 return v_features ? p_feature_key;
end;
$function$;

create or replace function public.enforce_document_upload_quota()
returns trigger language plpgsql security definer set search_path='public'
as $function$
declare v_plan public.billing_plans%rowtype;v_used bigint;v_owner uuid;v_period date;
begin
 new.created_at:=now();
 select owner_id into v_owner from public.workspaces where id=new.workspace_id;
 if v_owner is null then raise exception 'workspace_not_found'; end if;
 if auth.role()='authenticated' and (new.uploaded_by is distinct from auth.uid() or not public.is_workspace_member(new.workspace_id)) then raise exception 'workspace_access_denied'; end if;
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
   where du.period_start=v_period and du.user_id=new.uploaded_by and bp.code in ('personal_free','ca_free');
 else
   select count(*) into v_used from public.document_usage where period_start=v_period and workspace_id=new.workspace_id;
 end if;
 if not exists(select 1 from public.profiles where id=v_owner and role='admin')
    and v_plan.upload_limit is not null and v_used>=v_plan.upload_limit then raise exception 'monthly_upload_limit_reached'; end if;
 insert into public.document_usage(document_id,workspace_id,user_id,period_start) values(new.id,new.workspace_id,new.uploaded_by,v_period);
 new.page_count:=null;
 return new;
end;
$function$;

create or replace function public.enforce_document_page_quota(p_document_id uuid,p_page_count integer)
returns void language plpgsql security definer set search_path='public'
as $function$
declare u public.document_usage%rowtype;p public.billing_plans%rowtype;v_used bigint;v_delta integer;v_overage integer;v_available bigint;v_owner uuid;
begin
 if p_page_count is null or p_page_count<1 then raise exception 'invalid_page_count'; end if;
 select * into u from public.document_usage where document_id=p_document_id;
 if u.document_id is null then raise exception 'usage_record_missing'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u.workspace_id::text,0));
 select * into u from public.document_usage where document_id=p_document_id for update;
 v_delta:=greatest(0,p_page_count-u.pages);if v_delta=0 then return;end if;
 select owner_id into v_owner from public.workspaces where id=u.workspace_id;
 select * into p from public.billing_plans where id=public.effective_workspace_plan(u.workspace_id);
 if p.id is null then raise exception 'plan_unavailable'; end if;
 if p.code='ca_free' then
   select coalesce(sum(du.pages),0) into v_used
   from public.document_usage du
   join public.workspaces wu on wu.id=du.workspace_id
   join public.billing_plans bp on bp.id=public.effective_workspace_plan(wu.id)
   where wu.owner_id=v_owner and wu.workspace_type='ca' and du.period_start=u.period_start and bp.code='ca_free';
 else
   select coalesce(sum(pages),0) into v_used from public.document_usage where workspace_id=u.workspace_id and period_start=u.period_start;
 end if;
 if exists(select 1 from public.profiles where id=v_owner and role='admin') or p.page_limit is null then v_overage:=0;
 else v_overage:=greatest(0,v_used+v_delta-p.page_limit)-greatest(0,v_used-p.page_limit);end if;
 if v_overage>0 then
   if p.family='personal' or p.code='ca_free' then raise exception 'monthly_page_limit_reached'; end if;
   select coalesce(sum(pages_delta),0) into v_available from public.payg_credit_ledger where workspace_id=u.workspace_id and (expires_at is null or expires_at>now());
   if v_available<v_overage then raise exception 'ca_page_quota_reached'; end if;
   insert into public.payg_credit_ledger(user_id,workspace_id,pages_delta,reason) values(v_owner,u.workspace_id,-v_overage,'processing_usage');
 end if;
 update public.document_usage set pages=greatest(pages,p_page_count),payg_pages=payg_pages+v_overage where document_id=p_document_id;
end;
$function$;

drop policy if exists ca_rules_manager_all on public.ca_rules;
create policy ca_rules_manager_all on public.ca_rules for all to authenticated
using(public.is_ca_workspace_manager(workspace_id) and public.has_plan_feature((select auth.uid()),workspace_id,'custom_rules'))
with check(public.is_ca_workspace_manager(workspace_id) and public.has_plan_feature((select auth.uid()),workspace_id,'custom_rules'));

drop policy if exists ca_ledger_mappings_manager_all on public.ca_ledger_mappings;
create policy ca_ledger_mappings_manager_all on public.ca_ledger_mappings for all to authenticated
using(public.is_ca_workspace_manager(workspace_id) and public.has_plan_feature((select auth.uid()),workspace_id,'ledger_mapping'))
with check(public.is_ca_workspace_manager(workspace_id) and public.has_plan_feature((select auth.uid()),workspace_id,'ledger_mapping'));

drop policy if exists ca_document_requests_insert_manager on public.ca_document_requests;
create policy ca_document_requests_insert_manager on public.ca_document_requests for insert to authenticated
with check(public.is_ca_workspace_manager(workspace_id) and public.has_plan_feature((select auth.uid()),workspace_id,'document_requests'));

drop policy if exists audit_scoped_select on public.audit_logs;
create policy audit_scoped_select on public.audit_logs for select to authenticated
using(
 public.is_admin()
 or (public.is_ca_workspace_manager(workspace_id) and public.has_plan_feature((select auth.uid()),workspace_id,'audit_trail'))
 or exists(select 1 from public.workspaces w where w.id=audit_logs.workspace_id and w.workspace_type='personal' and w.owner_id=(select auth.uid()))
);
