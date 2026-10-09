-- Workspace deletion keeps a non-operational billing/audit tombstone. Private
-- files are removed through Storage API before their database rows are removed.
alter table public.workspaces add column deletion_started_at timestamptz;
alter table public.workspaces add column deleted_at timestamptz;

create function public.rename_ca_workspace(p_workspace uuid,p_name text) returns text
language plpgsql security definer set search_path=public as $$
declare w public.workspaces%rowtype;v_name text:=trim(coalesce(p_name,''));
begin
 if auth.uid() is null then raise exception 'workspace_owner_required' using errcode='42501'; end if;
 select * into w from public.workspaces where id=p_workspace and workspace_type='ca' and owner_id=auth.uid() and deleted_at is null for update;
 if w.id is null then raise exception 'workspace_owner_required' using errcode='42501'; end if;
 if w.deletion_started_at is not null then raise exception 'workspace_deletion_in_progress'; end if;
 if length(v_name)<2 or length(v_name)>100 then raise exception 'invalid_workspace_name'; end if;
 update public.workspaces set name=v_name where id=w.id;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 values(w.id,auth.uid(),'workspace.renamed','workspace',w.id,jsonb_build_object('previous_name',w.name,'name',v_name));
 return v_name;
end; $$;

-- All workflow writes take the same lock as review, deletion and reservation.
-- DELETE stays available for cleanup. Owners cannot bypass the reservation
-- through direct Data API writes, and workers cannot claim new jobs/exports.
create function public.guard_workspace_deletion_write() returns trigger
language plpgsql security definer set search_path=public as $$
declare wid uuid;
begin
 if tg_table_name='client_documents' then
  select workspace_id into wid from public.documents where id=new.document_id;
 else wid:=new.workspace_id; end if;
 if wid is null then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(wid::text,915));
 if exists(select 1 from public.workspaces where id=wid and (deletion_started_at is not null or deleted_at is not null)) then raise exception 'workspace_deletion_in_progress'; end if;
 return new;
end; $$;
do $$ declare t text; begin
 foreach t in array array['documents','processing_jobs','exports','ca_clients','workspace_members','workspace_invites','ca_document_requests','ca_rules','ca_ledger_mappings','ca_reconciliation_items','review_periods','document_review_signoffs','transactions','transaction_links','transaction_allocations','financial_accounts','categories','merchant_memory','personal_budgets','personal_planning_records','client_documents'] loop
  execute format('create trigger workspace_deletion_write before insert or update on public.%I for each row execute function public.guard_workspace_deletion_write()',t);
 end loop;
end $$;
revoke all on function public.guard_workspace_deletion_write() from public,anon,authenticated;
-- Historical payment/refund updates remain possible; a deleted practice cannot
-- start a checkout or regain an active subscription through a late webhook.
create trigger workspace_deletion_subscription before insert or update on public.subscriptions for each row
 when (new.status not in('cancelled','completed','expired')) execute function public.guard_workspace_deletion_write();
create trigger workspace_deletion_payment before insert or update on public.payment_transactions for each row
 when (new.status in('created','pending','authorized')) execute function public.guard_workspace_deletion_write();

create function public.prepare_ca_workspace_deletion(p_workspace uuid,p_confirmation text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare w public.workspaces%rowtype;d record;
begin
 if auth.uid() is null then raise exception 'workspace_owner_required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_workspace::text,915));
 select * into w from public.workspaces where id=p_workspace and workspace_type='ca' and owner_id=auth.uid() for update;
 if w.id is null then raise exception 'workspace_owner_required' using errcode='42501'; end if;
 if w.deleted_at is not null then return jsonb_build_object('deleted',true); end if;
 if p_confirmation is distinct from w.name then raise exception 'workspace_name_confirmation_required'; end if;
 if w.deletion_started_at is null then
  if exists(select 1 from public.subscriptions where workspace_id=w.id and status not in('cancelled','completed','expired') and (current_period_end is null or current_period_end>now())) then raise exception 'workspace_subscription_active'; end if;
  if exists(select 1 from public.payment_transactions where workspace_id=w.id and status in('created','pending','authorized')) then raise exception 'workspace_payment_pending'; end if;
  if exists(select 1 from public.processing_jobs where workspace_id=w.id and status::text in('uploaded','queued','processing'))
   or exists(select 1 from public.documents where workspace_id=w.id and status::text in('queued','processing'))
   or exists(select 1 from public.exports where workspace_id=w.id and status in('queued','processing')) then raise exception 'workspace_jobs_active'; end if;
  if exists(select 1 from public.review_periods where workspace_id=w.id and reopened_at is null) then raise exception 'review_period_locked'; end if;
  for d in select id from public.documents where workspace_id=w.id order by id loop
   perform public.assert_financial_document_unlocked(d.id);
  end loop;
  -- Reserve documents first: the workspace guard blocks subsequent updates.
  update public.documents set deletion_in_progress=true where workspace_id=w.id;
  update public.workspaces set deletion_started_at=now() where id=w.id;
  insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
  values(w.id,auth.uid(),'workspace.deletion_started','workspace',w.id,jsonb_build_object('name',w.name));
 end if;
 return jsonb_build_object('deleted',false,'documents',coalesce((select jsonb_agg(to_jsonb(batch)) from(
  select id,storage_path from public.documents where workspace_id=w.id order by id limit 5
 )batch),'[]'::jsonb),'exports',coalesce((select jsonb_agg(to_jsonb(batch)) from(
  select id,coalesce(storage_path,workspace_id::text||'/'||id::text||'/bankverto-export.'||format) storage_path from public.exports where workspace_id=w.id order by id limit 5
 )batch),'[]'::jsonb));
end; $$;

create function public.can_remove_workspace_export(p_path text) returns boolean
language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and exists(
  select 1 from public.exports e join public.workspaces w on w.id=e.workspace_id
  where w.workspace_type='ca' and w.owner_id=auth.uid() and w.deleted_at is null and w.deletion_started_at is not null
   and e.status not in('queued','processing')
   and p_path=coalesce(e.storage_path,e.workspace_id::text||'/'||e.id::text||'/bankverto-export.'||e.format)
   and p_path like e.workspace_id::text||'/'||e.id::text||'/%'
 );
$$;
create policy workspace_export_cleanup_select on storage.objects for select to authenticated using(bucket_id='bankverto-exports' and public.can_remove_workspace_export(name));
create policy workspace_export_cleanup_delete on storage.objects for delete to authenticated using(bucket_id='bankverto-exports' and public.can_remove_workspace_export(name));

create function public.finish_ca_workspace_deletion(p_workspace uuid,p_removed_exports uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path=public as $$
declare w public.workspaces%rowtype;v_remaining bigint;t text;
begin
 if auth.uid() is null then raise exception 'workspace_owner_required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_workspace::text,915));
 select * into w from public.workspaces where id=p_workspace and workspace_type='ca' and owner_id=auth.uid() for update;
 if w.id is null then raise exception 'workspace_owner_required' using errcode='42501'; end if;
 if w.deleted_at is not null then return jsonb_build_object('deleted',true,'alreadyDeleted',true); end if;
 if w.deletion_started_at is null then raise exception 'workspace_deletion_not_started'; end if;
 -- A forged cleanup receipt cannot erase the last record of a private export.
 if exists(select 1 from public.exports e join storage.objects o on o.bucket_id='bankverto-exports' and o.name=coalesce(e.storage_path,e.workspace_id::text||'/'||e.id::text||'/bankverto-export.'||e.format) where e.workspace_id=w.id and e.id=any(p_removed_exports)) then raise exception 'workspace_storage_cleanup_required'; end if;
 delete from public.exports where workspace_id=w.id and id=any(p_removed_exports) and status not in('queued','processing');
 select (select count(*) from public.documents where workspace_id=w.id)+(select count(*) from public.exports where workspace_id=w.id) into v_remaining;
 if v_remaining>0 then return jsonb_build_object('deleted',false,'remaining',v_remaining); end if;
 -- Dependencies on clients use NO ACTION: remove scoped references first.
 foreach t in array array['review_periods','ca_document_requests','workspace_members','workspace_invites','ca_reconciliation_items','ca_rules','ca_ledger_mappings','ca_clients','transaction_links','transaction_allocations','transactions','processing_jobs','merchant_memory','personal_planning_records','personal_budgets','financial_accounts','categories'] loop
  execute format('delete from public.%I where workspace_id=$1',t) using w.id;
 end loop;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 values(w.id,auth.uid(),'workspace.deleted','workspace',w.id,jsonb_build_object('name',w.name,'billing_history_retained',true));
 update public.workspaces set deleted_at=now() where id=w.id;
 return jsonb_build_object('deleted',true);
end; $$;

-- Deleted practices cannot be rediscovered or reused. Financial history and
-- original quota evidence remain tied to the tombstone, without refunding use.
create or replace function public.is_workspace_member(wid uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.workspaces w left join public.billing_plans p on p.id=public.effective_workspace_plan(w.id)
 where w.id=wid and w.deleted_at is null and (w.owner_id=(select auth.uid()) or exists(
  select 1 from public.workspace_members wm where wm.workspace_id=w.id and wm.user_id=(select auth.uid())
  and (w.workspace_type='personal' or (w.workspace_type='ca' and p.family='ca' and (p.seat_limit is null or p.seat_limit>1)))
 )));
$$;
create or replace function public.get_user_ca_workspaces()
returns table(workspace_id uuid,workspace_name text,role public.app_role,client_id uuid,client_name text)
language sql security definer set search_path=public as $$
 select w.id,w.name,wm.role,wm.client_id,c.name from public.workspace_members wm
 join public.workspaces w on w.id=wm.workspace_id left join public.ca_clients c on c.id=wm.client_id
 where wm.user_id=(select auth.uid()) and w.workspace_type='ca' and w.deleted_at is null
 and (w.owner_id=(select auth.uid()) or public.is_workspace_member(w.id)) order by w.created_at asc;
$$;
create or replace function public.is_ca_workspace_manager(p_workspace_id uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.workspaces w where w.id=p_workspace_id and w.workspace_type='ca' and w.deleted_at is null
 and (public.is_admin() or w.owner_id=(select auth.uid()) or exists(select 1 from public.workspace_members wm where wm.workspace_id=w.id and wm.user_id=(select auth.uid()) and wm.role='admin' and public.is_workspace_member(w.id))));
$$;

revoke all on function public.rename_ca_workspace(uuid,text),public.prepare_ca_workspace_deletion(uuid,text),public.finish_ca_workspace_deletion(uuid,uuid[]),public.can_remove_workspace_export(text) from public,anon;
grant execute on function public.rename_ca_workspace(uuid,text),public.prepare_ca_workspace_deletion(uuid,text),public.finish_ca_workspace_deletion(uuid,uuid[]),public.can_remove_workspace_export(text) to authenticated;
