-- Reserve a client deletion across small HTTP batches. Existing NO ACTION
-- foreign keys still prevent a direct DELETE from detaching financial records.
alter table public.ca_clients add column deletion_started_at timestamptz;

create function public.guard_client_deletion_reference() returns trigger
language plpgsql security definer set search_path=public as $$
declare v_workspace uuid;
begin
 if new.client_id is null then return new; end if;
 select workspace_id into v_workspace from public.ca_clients where id=new.client_id;
 if v_workspace is null then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(v_workspace::text,915));
 if exists(select 1 from public.ca_clients where id=new.client_id and deletion_started_at is not null) then raise exception 'client_deletion_in_progress'; end if;
 if tg_table_name='client_documents' then
  if exists(select 1 from public.documents where id=new.document_id and deletion_in_progress) then raise exception 'statement_deletion_in_progress'; end if;
 end if;
 return new;
end; $$;
create trigger client_deletion_assignment before insert or update on public.client_documents for each row execute function public.guard_client_deletion_reference();
create trigger client_deletion_member before insert or update on public.workspace_members for each row execute function public.guard_client_deletion_reference();
create trigger client_deletion_export before insert or update on public.exports for each row execute function public.guard_client_deletion_reference();
create trigger client_deletion_period before insert or update on public.review_periods for each row execute function public.guard_client_deletion_reference();
revoke all on function public.guard_client_deletion_reference() from public,anon,authenticated;

create function public.prepare_ca_client_deletion(p_workspace uuid,p_client uuid) returns jsonb
language plpgsql security definer set search_path=public as $$
declare c public.ca_clients%rowtype;d record;result jsonb;
begin
 if auth.uid() is null or not public.is_ca_workspace_manager(p_workspace) or not exists(select 1 from public.workspaces where id=p_workspace and workspace_type='ca') then raise exception 'workspace_manager_required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_workspace::text,915));
 select * into c from public.ca_clients where id=p_client and workspace_id=p_workspace for update;
 if c.id is null then return jsonb_build_object('missing',true); end if;
 if exists(select 1 from public.workspace_members m join public.workspaces w on w.id=m.workspace_id where m.client_id=c.id and (m.role='admin' or m.user_id=w.owner_id)) then raise exception 'client_manager_assignment'; end if;
 if exists(select 1 from public.review_periods where client_id=c.id and reopened_at is null) then raise exception 'review_period_locked'; end if;
 -- An active exporter may hold a signed upload token. Wait for it to finish
 -- before removing its object, rather than allowing a late upload to reappear.
 if exists(select 1 from public.exports where client_id=c.id and status='processing') then raise exception 'client_export_processing'; end if;
 for d in select doc.id from public.documents doc join public.client_documents link on link.document_id=doc.id where link.client_id=c.id order by doc.id loop
  perform public.assert_financial_document_unlocked(d.id);
 end loop;
 update public.ca_clients set deletion_started_at=coalesce(deletion_started_at,now()) where id=c.id;
 update public.documents set deletion_in_progress=true where id in(select document_id from public.client_documents where client_id=c.id) and workspace_id=p_workspace;
 select jsonb_build_object('missing',false,'documents',coalesce((select jsonb_agg(to_jsonb(batch)) from (
  select doc.id,doc.storage_path from public.documents doc join public.client_documents link on link.document_id=doc.id
  where link.client_id=c.id and doc.workspace_id=p_workspace and not exists(select 1 from public.client_documents other where other.document_id=doc.id and other.client_id<>c.id) order by doc.id limit 5
 ) batch),'[]'::jsonb),'exports',coalesce((select jsonb_agg(to_jsonb(batch)) from (
  select id,coalesce(storage_path,workspace_id::text||'/'||id::text||'/bankverto-export.'||format) as storage_path from public.exports where client_id=c.id and workspace_id=p_workspace order by id limit 5
 ) batch),'[]'::jsonb)) into result;
 return result;
end; $$;

create function public.finish_ca_client_deletion(p_workspace uuid,p_client uuid,p_removed_exports uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path=public as $$
declare c public.ca_clients%rowtype;v_remaining integer;v_shared uuid[];
begin
 if auth.uid() is null or not public.is_ca_workspace_manager(p_workspace) or not exists(select 1 from public.workspaces where id=p_workspace and workspace_type='ca') then raise exception 'workspace_manager_required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_workspace::text,915));
 select * into c from public.ca_clients where id=p_client and workspace_id=p_workspace for update;
 if c.id is null then return jsonb_build_object('deleted',true,'alreadyDeleted',true); end if;
 if c.deletion_started_at is null then raise exception 'client_deletion_not_started'; end if;
 delete from public.exports where id=any(p_removed_exports) and client_id=c.id and workspace_id=p_workspace and status<>'processing';
 select count(*) into v_remaining from public.client_documents link join public.documents doc on doc.id=link.document_id
 where link.client_id=c.id and doc.workspace_id=p_workspace and not exists(select 1 from public.client_documents other where other.document_id=link.document_id and other.client_id<>c.id);
 v_remaining:=v_remaining+(select count(*) from public.exports where client_id=c.id and workspace_id=p_workspace);
 if v_remaining>0 then return jsonb_build_object('deleted',false,'pending',true,'remaining',v_remaining); end if;
 select coalesce(array_agg(document_id),'{}') into v_shared from public.client_documents where client_id=c.id;
 -- Shared sources stay with the remaining clients. Client-scoped portal seats,
 -- reopened review history, retired request history and export snapshots go.
 delete from public.client_documents where client_id=c.id;
 delete from public.workspace_members where client_id=c.id and workspace_id=p_workspace and role<>'admin';
 delete from public.review_periods where client_id=c.id and workspace_id=p_workspace and reopened_at is not null;
 delete from public.ca_document_requests where client_id=c.id and workspace_id=p_workspace;
 delete from public.ca_clients where id=c.id and workspace_id=p_workspace;
 update public.documents doc set deletion_in_progress=false where doc.id=any(v_shared) and not exists(
  select 1 from public.client_documents link join public.ca_clients other on other.id=link.client_id where link.document_id=doc.id and other.deletion_started_at is not null);
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 values(p_workspace,auth.uid(),'client_deleted','ca_client',c.id,jsonb_build_object('included_statements',true,'shared_statements_kept',cardinality(v_shared)));
 return jsonb_build_object('deleted',true,'sharedStatementsKept',cardinality(v_shared));
end; $$;
revoke all on function public.prepare_ca_client_deletion(uuid,uuid),public.finish_ca_client_deletion(uuid,uuid,uuid[]) from public,anon;
grant execute on function public.prepare_ca_client_deletion(uuid,uuid),public.finish_ca_client_deletion(uuid,uuid,uuid[]) to authenticated;
