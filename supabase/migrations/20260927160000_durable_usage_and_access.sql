-- Usage survives document deletion. IDs are deliberately not document foreign keys.
create table public.document_usage (
  document_id uuid primary key,
  workspace_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  period_start date not null,
  pages integer not null default 0 check (pages >= 0),
  payg_pages integer not null default 0 check (payg_pages >= 0),
  created_at timestamptz not null default now()
);
create index document_usage_workspace_period on public.document_usage(workspace_id,period_start);
create index document_usage_user_period on public.document_usage(user_id,period_start);
alter table public.document_usage enable row level security;
revoke all on public.document_usage from anon, authenticated;
grant select on public.document_usage to authenticated;
grant all on public.document_usage to service_role;
create policy usage_owner_read on public.document_usage for select to authenticated
  using (user_id=auth.uid() or public.is_ca_workspace_manager(workspace_id) or public.is_admin());
insert into public.document_usage(document_id,workspace_id,user_id,period_start,pages)
select id,workspace_id,uploaded_by,date_trunc('month',created_at at time zone 'UTC')::date,coalesce(page_count,0)
from public.documents on conflict do nothing;

-- Internal resolver may be used by a service worker without an end-user JWT.
create function public.effective_workspace_plan(p_workspace uuid)
returns uuid language sql stable security definer set search_path=public as $$
 select coalesce(
   (select s.plan_id from public.subscriptions s join public.billing_plans p on p.id=s.plan_id
    join public.workspaces w on w.id=p_workspace
    where p.family=w.workspace_type and p.active
      and ((w.workspace_type='personal' and s.user_id=w.owner_id and s.workspace_id is null)
        or (w.workspace_type='ca' and s.workspace_id=w.id))
      and s.status='active' and s.current_period_end>now()
    order by s.created_at desc limit 1),
   (select p.id from public.billing_plans p join public.workspaces w on w.id=p_workspace
    where p.code=case when w.workspace_type='personal' then 'personal_free' else 'ca_free' end and p.active limit 1));
$$;
revoke all on function public.effective_workspace_plan(uuid) from public,anon,authenticated;
grant execute on function public.effective_workspace_plan(uuid) to service_role;

create or replace function public.current_personal_plan(p_user_id uuid)
returns uuid language sql stable security definer set search_path=public as $$
 select public.effective_workspace_plan(w.id) from public.workspaces w
 where p_user_id=auth.uid() and w.owner_id=p_user_id and w.workspace_type='personal' order by w.created_at limit 1;
$$;
create or replace function public.get_effective_personal_entitlements(p_user_id uuid)
returns table(plan_id uuid,plan_code text,upload_limit integer,page_limit integer,features jsonb)
language sql stable security definer set search_path=public as $$
 select p.id,p.code,p.upload_limit,p.page_limit,p.features from public.billing_plans p
 where p_user_id=auth.uid() and p.id=public.current_personal_plan(p_user_id);
$$;
create or replace function public.has_plan_feature(p_user_id uuid,p_workspace_id uuid,p_feature_key text)
returns boolean language plpgsql stable security definer set search_path=public as $$
declare v_plan public.billing_plans%rowtype; v_base text; v_features jsonb;
begin
 if auth.uid() is null or p_user_id is distinct from auth.uid() or not public.is_workspace_member(p_workspace_id)
   or p_feature_key is null or length(p_feature_key)>100 then return false; end if;
 if public.is_admin() then return true; end if;
 select * into v_plan from public.billing_plans where id=public.effective_workspace_plan(p_workspace_id);
 if v_plan.id is null then return false; end if;
 v_features:=v_plan.features;
 -- Expand the explicit product inheritance chain; unknown feature keys remain denied.
 foreach v_base in array case when v_plan.family='personal'
   then array['personal_pro','personal_plus','personal_free']
   else array['ca_firm','ca_practice','ca_solo'] end loop
   if (v_base='personal_pro' and v_features ? 'all_pro') or
      (v_base='personal_plus' and v_features ? 'all_plus') or
      (v_base='personal_free' and v_features ? 'all_free') or
      (v_base='ca_firm' and v_features ? 'all_firm') or
      (v_base='ca_practice' and v_features ? 'all_practice') or
      (v_base='ca_solo' and v_features ? 'all_solo') then
     v_features:=v_features || coalesce((select features from public.billing_plans where code=v_base),'[]'::jsonb);
   end if;
 end loop;
 if v_plan.code='ca_free' then
   v_features:='["csv_export","xlsx_export","json_export","review_queues","provenance","custom_rules","reconciliation","ledger_mapping"]'::jsonb;
 end if;
 return v_features ? p_feature_key;
end; $$;

create or replace function public.get_monthly_personal_usage(p_user_id uuid)
returns table(upload_count bigint,page_count bigint) language sql stable security definer set search_path=public as $$
 select count(*),coalesce(sum(u.pages) filter(where w.workspace_type='personal'),0) from public.document_usage u left join public.workspaces w on w.id=u.workspace_id
 where p_user_id=auth.uid() and u.user_id=p_user_id and (w.workspace_type='personal' or exists(select 1 from public.billing_plans p where p.id=public.current_personal_plan(p_user_id) and p.code='personal_free'))
 and u.period_start=date_trunc('month',now() at time zone 'UTC')::date;
$$;
create or replace function public.can_upload()
returns boolean language plpgsql stable security definer set search_path=public as $$
declare v_plan public.billing_plans%rowtype; v_used bigint;
begin
 if auth.uid() is null then return false; end if;
 if public.is_admin() then return true; end if;
 select * into v_plan from public.billing_plans where id=public.current_personal_plan(auth.uid());
 if v_plan.id is null then return false; end if;
 select upload_count into v_used from public.get_monthly_personal_usage(auth.uid());
 return v_plan.upload_limit is null or v_used<v_plan.upload_limit;
end; $$;

create or replace function public.enforce_document_upload_quota()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_plan public.billing_plans%rowtype; v_used bigint; v_owner uuid; v_period date;
begin
 new.created_at:=now();
 select owner_id into v_owner from public.workspaces where id=new.workspace_id;
 if v_owner is null then raise exception 'workspace_not_found'; end if;
 if auth.role()='authenticated' and (new.uploaded_by is distinct from auth.uid() or not public.is_workspace_member(new.workspace_id)) then
   raise exception 'workspace_access_denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.uploaded_by::text,1));
 perform pg_advisory_xact_lock(hashtextextended(new.workspace_id::text,0));
 v_period:=date_trunc('month',now() at time zone 'UTC')::date;
 select * into v_plan from public.billing_plans where id=public.effective_workspace_plan(new.workspace_id);
 if v_plan.id is null then raise exception 'plan_unavailable'; end if;
 select count(*) into v_used from public.document_usage where period_start=v_period and ((v_plan.code in ('personal_free','ca_free') and user_id=new.uploaded_by) or (v_plan.code not in ('personal_free','ca_free') and workspace_id=new.workspace_id));
 if not exists(select 1 from public.profiles where id=v_owner and role='admin') and v_plan.upload_limit is not null and v_used>=v_plan.upload_limit then
   raise exception 'monthly_upload_limit_reached'; end if;
 insert into public.document_usage(document_id,workspace_id,user_id,period_start) values(new.id,new.workspace_id,new.uploaded_by,v_period);
 new.page_count:=null;
 return new;
end; $$;

create or replace function public.enforce_document_page_quota(p_document_id uuid,p_page_count integer)
returns void language plpgsql security definer set search_path=public as $$
declare u public.document_usage%rowtype; p public.billing_plans%rowtype; v_used bigint; v_delta integer; v_overage integer; v_available bigint; v_owner uuid;
begin
 if p_page_count is null or p_page_count<1 then raise exception 'invalid_page_count'; end if;
 select * into u from public.document_usage where document_id=p_document_id;
 if u.document_id is null then raise exception 'usage_record_missing'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u.workspace_id::text,0));
 select * into u from public.document_usage where document_id=p_document_id for update;
 v_delta:=greatest(0,p_page_count-u.pages);
 if v_delta=0 then return; end if;
 select owner_id into v_owner from public.workspaces where id=u.workspace_id;
 select * into p from public.billing_plans where id=public.effective_workspace_plan(u.workspace_id);
 if p.id is null then raise exception 'plan_unavailable'; end if;
 select coalesce(sum(pages),0) into v_used from public.document_usage where workspace_id=u.workspace_id and period_start=u.period_start;
 if exists(select 1 from public.profiles where id=v_owner and role='admin') or p.page_limit is null then v_overage:=0;
 else v_overage:=greatest(0,v_used+v_delta-p.page_limit)-greatest(0,v_used-p.page_limit); end if;
 if v_overage>0 then
   if p.family='personal' then raise exception 'monthly_page_limit_reached'; end if;
   select coalesce(sum(pages_delta),0) into v_available from public.payg_credit_ledger where workspace_id=u.workspace_id and (expires_at is null or expires_at>now());
   if v_available<v_overage then raise exception 'ca_page_quota_reached'; end if;
   insert into public.payg_credit_ledger(user_id,workspace_id,pages_delta,reason) values(v_owner,u.workspace_id,-v_overage,'processing_usage');
 end if;
 update public.document_usage set pages=greatest(pages,p_page_count),payg_pages=payg_pages+v_overage where document_id=p_document_id;
end; $$;
revoke all on function public.enforce_document_page_quota(uuid,integer) from public,anon,authenticated;
grant execute on function public.enforce_document_page_quota(uuid,integer) to service_role;

-- Clients may edit review fields, never canonical source values or ownership.
revoke insert,delete,update on public.transactions from authenticated;
grant update(merchant_name,merchant_name_source,merchant_name_confidence,merchant_name_incomplete,description,category_id,category_source,category_confidence,category_review_required,category_rationale,review_required) on public.transactions to authenticated;
revoke update on public.documents from authenticated;
grant update(status) on public.documents to authenticated;
revoke update,delete on public.processing_jobs from authenticated;
revoke insert,update,delete on public.payment_transactions,public.subscriptions from authenticated;

create function public.guard_client_document_state()
returns trigger language plpgsql set search_path=public as $$
begin
 if auth.role()='authenticated' and not (old.status='uploaded' and new.status='queued') then
   raise exception 'invalid_document_transition'; end if;
 return new;
end; $$;
create trigger documents_guard_state before update of status on public.documents for each row execute function public.guard_client_document_state();
create function public.guard_client_job_insert()
returns trigger language plpgsql set search_path=public as $$
begin
 if auth.role()='authenticated' and (new.status<>'queued' or coalesce(new.attempts,0)<>0 or new.worker_id is not null or new.lease_until is not null or new.input_secret_ciphertext is not null or new.input_secret_nonce is not null) then
   raise exception 'invalid_processing_job'; end if;
 return new;
end; $$;
create trigger jobs_guard_insert before insert on public.processing_jobs for each row execute function public.guard_client_job_insert();

-- Quota is enforced once by the atomic trigger, not by a second post-insert count.
drop policy if exists documents_insert_scoped on public.documents;
create policy documents_insert_scoped on public.documents for insert to authenticated
with check (uploaded_by=auth.uid() and public.is_workspace_member(workspace_id)
  and status='uploaded' and page_count is null
  and storage_path=workspace_id::text||'/'||id::text||'/'||regexp_replace(original_filename,'[^a-zA-Z0-9._-]','_','g')
  and byte_size>0 and byte_size<=26214400);

-- CA clients must not be able to rewrite a shared category catalogue.
drop policy if exists categories_workspace_insert on public.categories;
drop policy if exists categories_workspace_update on public.categories;
drop policy if exists categories_workspace_delete on public.categories;
create policy categories_manager_write on public.categories for all to authenticated
using (public.is_ca_workspace_manager(workspace_id) or exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=auth.uid()))
with check (public.is_ca_workspace_manager(workspace_id) or exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=auth.uid()));

create function public.validate_transaction_category()
returns trigger language plpgsql set search_path=public as $$
begin
 if new.category_id is not null and not exists(select 1 from public.categories c where c.id=new.category_id and (c.workspace_id is null or c.workspace_id=new.workspace_id)) then
   raise exception 'category_workspace_mismatch'; end if;
 return new;
end; $$;
create trigger transaction_category_scope before insert or update of category_id on public.transactions for each row execute function public.validate_transaction_category();

create or replace function public.get_ca_workspace_usage(p_workspace_id uuid)
returns table(workspace_id uuid,plan_code text,plan_name text,page_limit integer,pages_used bigint,payg_balance bigint,seat_limit integer,seats_used bigint,client_limit integer,clients_used bigint,subscription_status text,current_period_start timestamptz,current_period_end timestamptz,cancel_at_period_end boolean)
language plpgsql stable security definer set search_path=public as $$
begin
 if not public.is_workspace_member(p_workspace_id) then raise exception 'workspace_access_denied'; end if;
 if not exists(select 1 from public.workspaces where id=p_workspace_id and workspace_type='ca') then raise exception 'ca_workspace_required'; end if;
 return query select p_workspace_id,p.code,p.name,p.page_limit,
 (select coalesce(sum(u.pages),0)::bigint from public.document_usage u where u.workspace_id=p_workspace_id and u.period_start=date_trunc('month',now() at time zone 'UTC')::date),
 (select coalesce(sum(l.pages_delta),0)::bigint from public.payg_credit_ledger l where l.workspace_id=p_workspace_id and (l.expires_at is null or l.expires_at>now())),
 p.seat_limit,(select count(*) from public.workspace_members m where m.workspace_id=p_workspace_id and m.client_id is null),
 p.client_limit,(select count(*) from public.ca_clients c where c.workspace_id=p_workspace_id and c.status<>'archived'),
 coalesce(s.status,'free'),s.current_period_start,s.current_period_end,coalesce(s.cancel_at_period_end,false)
 from public.billing_plans p left join lateral(select * from public.subscriptions s where s.workspace_id=p_workspace_id and s.plan_id=p.id and s.status='active' and s.current_period_end>now() order by s.created_at desc limit 1)s on true
 where p.id=public.effective_workspace_plan(p_workspace_id);
end; $$;
