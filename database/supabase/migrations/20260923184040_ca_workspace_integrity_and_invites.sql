alter table public.workspace_members drop constraint if exists workspace_members_client_fk;
alter table public.workspace_members add constraint workspace_members_client_fk foreign key (client_id) references public.ca_clients(id) on delete set null;
create or replace function public.validate_workspace_member_client()
returns trigger language plpgsql security definer set search_path=public as $$
declare cws uuid;
begin
 if new.client_id is null then return new; end if;
 select workspace_id into cws from public.ca_clients where id=new.client_id;
 if cws is null or cws<>new.workspace_id then raise exception 'client_workspace_mismatch'; end if;
 return new;
end $$;
drop trigger if exists workspace_members_validate_client on public.workspace_members;
create trigger workspace_members_validate_client before insert or update of client_id,workspace_id on public.workspace_members for each row execute function public.validate_workspace_member_client();
revoke all on function public.validate_workspace_member_client() from public,anon,authenticated;
grant execute on function public.validate_workspace_member_client() to authenticated,service_role;

create or replace function public.enforce_ca_seat_insert()
returns trigger language plpgsql security definer set search_path=public as $$
declare wtype text; owner_id uuid; active_plan uuid; lim int; cnt bigint;
begin
 select workspace_type,owner_id into wtype,owner_id from public.workspaces where id=new.workspace_id;
 if wtype<>'ca' then return new; end if;
 if new.user_id=owner_id then return new; end if;
 select p.id,p.seat_limit into active_plan,lim from public.subscriptions s join public.billing_plans p on p.id=s.plan_id
 where s.workspace_id=new.workspace_id and p.family='ca' and s.status='active' and p.active=true order by s.created_at desc limit 1;
 if active_plan is null then raise exception 'ca_subscription_required'; end if;
 if lim is not null then
  select count(*) into cnt from public.workspace_members where workspace_id=new.workspace_id;
  if cnt>=lim then raise exception 'seat_limit_reached'; end if;
 end if;
 return new;
end $$;
drop trigger if exists workspace_members_enforce_ca_seat on public.workspace_members;
create trigger workspace_members_enforce_ca_seat before insert on public.workspace_members for each row execute function public.enforce_ca_seat_insert();
revoke all on function public.enforce_ca_seat_insert() from public,anon,authenticated;
grant execute on function public.enforce_ca_seat_insert() to authenticated,service_role;
