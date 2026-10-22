
create or replace function public.accept_ca_invitation(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path=public
as $$
declare
  v_inv public.workspace_invites%rowtype;
  v_email text;
  v_workspace_type text;
  v_seat_limit integer;
  v_seats bigint;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required'; end if;
  select email into v_email from auth.users where id=(select auth.uid());

  select * into v_inv
  from public.workspace_invites
  where token_hash=p_token_hash
  for update;

  if not found then raise exception 'invitation_invalid'; end if;
  if v_inv.accepted_at is not null or v_inv.expires_at < now() then raise exception 'invitation_invalid'; end if;
  if lower(coalesce(v_email,'')) <> lower(v_inv.email) then raise exception 'invitation_email_mismatch'; end if;

  select workspace_type into v_workspace_type
  from public.workspaces where id=v_inv.workspace_id;
  if v_workspace_type <> 'ca' then raise exception 'ca_workspace_required'; end if;

  if exists (
    select 1 from public.workspace_members
    where workspace_id=v_inv.workspace_id and user_id=(select auth.uid())
  ) then raise exception 'already_member'; end if;

  select bp.seat_limit into v_seat_limit
  from public.subscriptions s
  join public.billing_plans bp on bp.id=s.plan_id
  where s.workspace_id=v_inv.workspace_id
    and bp.family='ca' and bp.active=true
    and s.status in ('active','authenticated','pending')
  order by s.created_at desc limit 1;

  if v_seat_limit is null then raise exception 'ca_subscription_required'; end if;
  select count(*) into v_seats from public.workspace_members where workspace_id=v_inv.workspace_id;
  if v_seats >= v_seat_limit then raise exception 'seat_limit_reached'; end if;

  insert into public.workspace_members(workspace_id,user_id,role)
  values(v_inv.workspace_id,(select auth.uid()),'user');

  update public.workspace_invites
  set accepted_at=now()
  where id=v_inv.id and accepted_at is null;

  insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
  values(v_inv.workspace_id,(select auth.uid()),'workspace_invite_accepted','workspace_invite',v_inv.id,'{}'::jsonb);

  return v_inv.workspace_id;
end;
$$;
