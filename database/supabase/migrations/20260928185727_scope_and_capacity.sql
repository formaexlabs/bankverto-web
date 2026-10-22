-- A link may never associate a document with a client in another workspace.
drop policy if exists client_documents_manager_insert on public.client_documents;
create policy client_documents_manager_insert on public.client_documents for insert to authenticated with check (
 exists(select 1 from public.ca_clients c join public.documents d on d.workspace_id=c.workspace_id where c.id=client_id and d.id=document_id and public.is_ca_workspace_manager(c.workspace_id)));
create function public.validate_client_document_scope() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if not exists(select 1 from ca_clients c join documents d on d.workspace_id=c.workspace_id where c.id=new.client_id and d.id=new.document_id) then raise exception 'client_document_workspace_mismatch'; end if;
 return new;
end; $$;
create trigger client_document_scope before insert or update on public.client_documents for each row execute function public.validate_client_document_scope();

create or replace function public.assign_ca_document_client(p_document_id uuid,p_client_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare d public.documents%rowtype;
begin
 select * into d from documents where id=p_document_id for update;
 if d.id is null then raise exception 'document_not_found'; end if;
 if not exists(select 1 from workspaces where id=d.workspace_id and workspace_type='ca') then raise exception 'ca_document_required'; end if;
 if not public.is_ca_workspace_manager(d.workspace_id) and not (
  d.uploaded_by=auth.uid() and d.status='uploaded' and exists(select 1 from workspace_members m where m.workspace_id=d.workspace_id and m.user_id=auth.uid() and m.client_id=p_client_id)
 ) then raise exception 'workspace_access_denied'; end if;
 if not exists(select 1 from ca_clients where id=p_client_id and workspace_id=d.workspace_id and status='active') then raise exception 'client_not_found'; end if;
 insert into client_documents(document_id,client_id) values(p_document_id,p_client_id) on conflict do nothing;
end; $$;

-- Exact object names, rather than just folder UUIDs, authorize storage access.
drop policy if exists bank_statements_insert on storage.objects;
drop policy if exists bank_statements_select on storage.objects;
drop policy if exists bank_statements_delete on storage.objects;
create policy bank_statements_insert on storage.objects for insert to authenticated with check (
 bucket_id='bank-statements' and exists(select 1 from public.documents d where d.storage_path=name and d.status='uploaded' and d.uploaded_by=auth.uid()));
create policy bank_statements_select on storage.objects for select to authenticated using (
 bucket_id='bank-statements' and exists(select 1 from public.documents d where d.storage_path=name));
create policy bank_statements_delete on storage.objects for delete to authenticated using (
 bucket_id='bank-statements' and exists(select 1 from public.documents d join public.workspaces w on w.id=d.workspace_id where d.storage_path=name and (w.owner_id=auth.uid() or public.is_ca_workspace_manager(d.workspace_id) or (d.uploaded_by=auth.uid() and d.status='uploaded'))));

-- Count capacity under a workspace lock inside the write transaction.
create or replace function public.enforce_ca_workspace_limits(p_workspace_id uuid,p_add_client boolean default false,p_add_seat boolean default false)
returns void language plpgsql security definer set search_path=public as $$
declare p public.billing_plans%rowtype; used bigint;
begin
 if not public.is_ca_workspace_manager(p_workspace_id) then raise exception 'workspace_access_denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_workspace_id::text,0));
 select * into p from billing_plans where id=public.effective_workspace_plan(p_workspace_id) and family='ca';
 if p.id is null then raise exception 'ca_workspace_required'; end if;
 if p_add_client and p.client_limit is not null then
  select count(*) into used from ca_clients where workspace_id=p_workspace_id and status<>'archived';
  if used>=p.client_limit then raise exception 'client_limit_reached'; end if;
 end if;
 if p_add_seat and p.seat_limit is not null then
  select count(*) into used from workspace_members where workspace_id=p_workspace_id and client_id is null;
  if used>=p.seat_limit then raise exception 'seat_limit_reached'; end if;
 end if;
end; $$;
create function public.enforce_client_capacity() returns trigger language plpgsql security definer set search_path=public as $$
declare p public.billing_plans%rowtype; used bigint;
begin
 if tg_op='UPDATE' and new.workspace_id is distinct from old.workspace_id then raise exception 'immutable_client_workspace'; end if;
 if new.status='archived' or (tg_op='UPDATE' and old.status<>'archived') then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.workspace_id::text,0));
 select * into p from billing_plans where id=public.effective_workspace_plan(new.workspace_id) and family='ca';
 if p.id is null then raise exception 'ca_workspace_required'; end if;
 select count(*) into used from ca_clients where workspace_id=new.workspace_id and status<>'archived' and id<>new.id;
 if p.client_limit is not null and used>=p.client_limit then raise exception 'client_limit_reached'; end if;
 return new;
end; $$;
create trigger ca_client_capacity before insert or update on public.ca_clients for each row execute function public.enforce_client_capacity();
create or replace function public.enforce_ca_seat_insert() returns trigger language plpgsql security definer set search_path=public as $$
declare p public.billing_plans%rowtype; used bigint;
begin
 if tg_op='UPDATE' and (new.workspace_id is distinct from old.workspace_id or new.user_id is distinct from old.user_id) then raise exception 'immutable_membership_identity'; end if;
 if new.client_id is not null or not exists(select 1 from workspaces where id=new.workspace_id and workspace_type='ca') then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.workspace_id::text,0));
 select * into p from billing_plans where id=public.effective_workspace_plan(new.workspace_id);
 select count(*) into used from workspace_members where workspace_id=new.workspace_id and client_id is null and user_id<>new.user_id;
 if p.seat_limit is not null and used>=p.seat_limit then raise exception 'seat_limit_reached'; end if;
 return new;
end; $$;
create trigger ca_seat_update_capacity before update on public.workspace_members for each row execute function public.enforce_ca_seat_insert();

CREATE OR REPLACE FUNCTION public.prepare_processing_dispatch(p_job_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'extensions'
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_workspace_id uuid;
  v_token text;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  select j.workspace_id into v_workspace_id
  from public.processing_jobs j
  where j.id = p_job_id
    and j.status in ('queued', 'failed', 'awaiting_input');

  if v_workspace_id is null then
    raise exception 'job_not_dispatchable' using errcode = 'P0002';
  end if;

  if not (
    exists (
      select 1 from public.workspaces w
      where w.id = v_workspace_id and w.owner_id = v_user_id
    )
    or exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = v_workspace_id
        and wm.user_id = v_user_id
        and wm.role::text in ('admin', 'owner')
    )
    or exists(select 1 from public.processing_jobs j join public.documents d on d.id=j.document_id
      where j.id=p_job_id and d.uploaded_by=v_user_id and public.can_access_ca_document(d.id))
    or public.is_admin()
  ) then
    raise exception 'processing_access_denied' using errcode = '42501';
  end if;

  select t.token_value into v_token
  from private.processing_dispatch_tokens t
  where t.job_id = p_job_id
    and t.expires_at > now() + interval '5 minutes';

  if v_token is null then
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
    insert into private.processing_dispatch_tokens(job_id, token_value, expires_at)
    values (p_job_id, v_token, now() + interval '2 hours')
    on conflict (job_id) do update
      set token_value = excluded.token_value,
          expires_at = excluded.expires_at,
          created_at = now();
  end if;

  return v_token;
end;
$function$;
