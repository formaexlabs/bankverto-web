-- Read-only upload balance using the same scope as enforce_document_upload_quota.
-- Usage survives deletion and waived usage must not reduce the renewed balance.
create function public.get_statement_upload_allowance(p_workspace_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare
  w public.workspaces%rowtype;
  p public.billing_plans%rowtype;
  used bigint;
  cap integer;
  period date := date_trunc('month', now() at time zone 'UTC')::date;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select * into w from public.workspaces where id = p_workspace_id;
  if w.id is null or not public.is_workspace_member(w.id)
     or (w.workspace_type = 'personal' and w.owner_id is distinct from auth.uid())
     or w.workspace_type not in ('personal', 'ca') then
    raise exception 'workspace_access_denied';
  end if;
  select * into p from public.billing_plans where id = public.effective_workspace_plan(w.id);
  if p.id is null or p.family is distinct from w.workspace_type then raise exception 'plan_unavailable'; end if;

  if p.code = 'personal_free' then
    select count(*) into used
    from public.document_usage du
    join public.workspaces wu on wu.id = du.workspace_id
    join public.billing_plans bp on bp.id = public.effective_workspace_plan(wu.id)
    where du.quota_reset_at is null and du.period_start = period
      and du.user_id = auth.uid() and wu.owner_id = w.owner_id
      and wu.workspace_type = 'personal' and bp.code = 'personal_free';
  elsif p.code = 'ca_free' then
    select count(*) into used
    from public.document_usage du
    join public.workspaces wu on wu.id = du.workspace_id
    join public.billing_plans bp on bp.id = public.effective_workspace_plan(wu.id)
    where du.quota_reset_at is null and du.period_start = period
      and wu.owner_id = w.owner_id and wu.workspace_type = 'ca' and bp.code = 'ca_free';
  else
    select count(*) into used from public.document_usage
    where quota_reset_at is null and period_start = period and workspace_id = w.id;
  end if;

  cap := p.upload_limit;
  -- Match the existing workspace-owner exemption; the caller cannot grant it.
  if exists(select 1 from public.profiles where id = w.owner_id and role = 'admin') then cap := null; end if;
  return jsonb_build_object('workspaceId', w.id, 'planName', p.name, 'planCode', p.code,
    'uploadLimit', cap, 'uploadsUsed', used,
    'uploadsRemaining', case when cap is null then null else greatest(0, cap - used) end);
end;
$$;
revoke all on function public.get_statement_upload_allowance(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_statement_upload_allowance(uuid) to authenticated;
comment on function public.get_statement_upload_allowance(uuid) is
  'Authenticated workspace-scoped upload balance only. Membership and personal ownership are checked before resolving the internal plan or shared free-tier usage; no document or billing records are returned.';
