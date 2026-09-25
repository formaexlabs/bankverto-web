-- Final production billing policy: Bankverto is fully free for end users.
update public.billing_plans
set active = (code in ('personal_free','ca_free')), updated_at = now();

update public.payg_packs set active = false;

create or replace function public.current_personal_plan(p_user_id uuid)
returns uuid language sql stable security definer set search_path=public as $$
  select p.id from public.billing_plans p
  where p_user_id = auth.uid() and p.code='personal_free' and p.family='personal' and p.active=true limit 1;
$$;

create or replace function public.get_effective_personal_entitlements(p_user_id uuid)
returns table(plan_id uuid,plan_code text,upload_limit integer,page_limit integer,features jsonb)
language sql stable security definer set search_path=public as $$
  select p.id,p.code,p.upload_limit,p.page_limit,p.features from public.billing_plans p
  where p_user_id=auth.uid() and p.code='personal_free' and p.family='personal' and p.active=true limit 1;
$$;

create or replace function public.has_plan_feature(p_user_id uuid,p_workspace_id uuid,p_feature_key text)
returns boolean language plpgsql stable security definer set search_path=public as $$
begin
  if auth.uid() is null or p_user_id<>auth.uid() or p_feature_key is null then return false; end if;
  return true;
end;
$$;

create or replace function public.enforce_document_upload_quota()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_used integer;
begin
  if public.is_admin() then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.uploaded_by::text,0));
  select count(*)::integer into v_used from public.documents d
   where d.uploaded_by=new.uploaded_by
     and d.created_at>=date_trunc('month',now())
     and d.created_at<date_trunc('month',now())+interval '1 month';
  if v_used>=5 then raise exception 'monthly_upload_limit_reached'; end if;
  new.created_at:=now();
  return new;
end;
$$;

drop trigger if exists documents_enforce_upload_quota on public.documents;
drop trigger if exists enforce_monthly_upload_limit on public.documents;
drop trigger if exists enforce_document_upload_quota on public.documents;
create trigger enforce_document_upload_quota before insert on public.documents
for each row execute function public.enforce_document_upload_quota();
