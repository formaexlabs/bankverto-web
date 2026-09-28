-- Durable large-export snapshots. Small exports continue to use the synchronous MVCC RPC.
alter table public.exports add column if not exists from_date date;
alter table public.exports add column if not exists to_date date;
alter table public.exports add column if not exists client_id uuid references public.ca_clients(id) on delete set null;
alter table public.exports add column if not exists row_count integer not null default 0;
alter table public.exports add column if not exists attempts integer not null default 0;
alter table public.exports add column if not exists worker_id text;
alter table public.exports add column if not exists lease_until timestamptz;
alter table public.exports add column if not exists error_code text;
alter table public.exports add column if not exists completed_at timestamptz;
alter table public.exports add column if not exists expires_at timestamptz;

create table if not exists public.export_snapshot_rows(
 export_id uuid not null references public.exports(id) on delete cascade,
 ordinal bigint not null,
 payload jsonb not null,
 primary key(export_id,ordinal)
);
alter table public.export_snapshot_rows enable row level security;
revoke all on public.export_snapshot_rows from public,anon,authenticated;
grant all on public.export_snapshot_rows to service_role;

drop policy if exists exports_scoped_all on public.exports;
drop policy if exists exports_requester_select on public.exports;
create policy exports_requester_select on public.exports for select to authenticated
 using(requested_by=(select auth.uid()) or (select public.is_admin()));
revoke insert,update,delete on public.exports from anon,authenticated;
grant select on public.exports to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('bankverto-exports','bankverto-exports',false,104857600,array['text/csv','application/json','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create or replace function public.prepare_transaction_export(
 p_workspace_id uuid,p_format text,p_from date default null,p_to date default null,p_client_id uuid default null
) returns uuid language plpgsql security definer set search_path=public as $$
declare
 v_user uuid:=auth.uid();v_feature text;v_type text;v_owner uuid;v_client uuid;v_export uuid;v_count integer;
begin
 if v_user is null then raise exception 'authentication_required'; end if;
 if not public.consume_api_quota('export') then raise exception 'api_rate_limited'; end if;
 v_feature:=case p_format when 'csv' then 'csv_export' when 'xlsx' then 'xlsx_export' when 'json' then 'json_export' else null end;
 if v_feature is null then raise exception 'invalid_export_format'; end if;
 if p_from is not null and p_to is not null and p_from>p_to then raise exception 'invalid_date_range'; end if;
 select workspace_type,owner_id into v_type,v_owner from public.workspaces where id=p_workspace_id;
 if v_type is null then raise exception 'workspace_not_found'; end if;
 if not public.has_plan_feature(v_user,p_workspace_id,v_feature) then raise exception 'export_access_denied'; end if;

 if v_type='personal' then
  if v_owner<>v_user and not public.is_admin() then raise exception 'export_access_denied'; end if;
  if p_client_id is not null then raise exception 'invalid_client'; end if;
 elsif v_type='ca' then
  if public.is_ca_workspace_manager(p_workspace_id) or public.is_admin() then
   if p_client_id is not null and not exists(select 1 from public.ca_clients where id=p_client_id and workspace_id=p_workspace_id) then raise exception 'invalid_client'; end if;
   v_client:=p_client_id;
  else
   select client_id into v_client from public.workspace_members where workspace_id=p_workspace_id and user_id=v_user;
   if v_client is null then raise exception 'client_access_required'; end if;
   if p_client_id is not null and p_client_id<>v_client then raise exception 'client_access_denied'; end if;
  end if;
 else raise exception 'workspace_not_found';
 end if;

 insert into public.exports(workspace_id,requested_by,format,status,from_date,to_date,client_id,expires_at)
 values(p_workspace_id,v_user,p_format,'queued',p_from,p_to,v_client,now()+interval '7 days') returning id into v_export;

 insert into public.export_snapshot_rows(export_id,ordinal,payload)
 select v_export,row_number() over(order by t.transaction_date desc,t.statement_sequence desc nulls last,t.id),
  to_jsonb(t)||jsonb_build_object(
   'amount',t.amount::text,'running_balance',t.running_balance::text,'category_name',c.name,
   'ledger_account',l.ledger_account,'tax_code',l.tax_code
  )
 from public.transactions t
 left join public.categories c on c.id=t.category_id
 left join public.ca_ledger_mappings l on l.workspace_id=t.workspace_id and l.category_id=t.category_id
 where t.workspace_id=p_workspace_id
  and (p_from is null or t.transaction_date>=p_from)
  and (p_to is null or t.transaction_date<=p_to)
  and (v_client is null or exists(
   select 1 from public.client_documents d join public.ca_clients cl on cl.id=d.client_id
   where d.document_id=t.document_id and cl.id=v_client and cl.workspace_id=p_workspace_id
  ))
 order by t.transaction_date desc,t.statement_sequence desc nulls last,t.id
 limit 100001;
 get diagnostics v_count=row_count;
 if v_count>100000 then raise exception 'export_row_limit'; end if;
 update public.exports set row_count=v_count where id=v_export;
 return v_export;
end; $$;
revoke all on function public.prepare_transaction_export(uuid,text,date,date,uuid) from public,anon;
grant execute on function public.prepare_transaction_export(uuid,text,date,date,uuid) to authenticated;

create or replace function public.claim_export_job(p_export_id uuid,p_worker_id text)
returns text language plpgsql security definer set search_path=public as $$
declare v public.exports%rowtype;
begin
 select * into v from public.exports where id=p_export_id for update;
 if v.id is null then return 'missing'; end if;
 if v.status in ('completed','failed') then return v.status; end if;
 if v.status='processing' and v.lease_until>now() then return 'busy'; end if;
 if v.attempts>=5 then
  update public.exports set status='failed',error_code='export_retry_limit',worker_id=null,lease_until=null where id=v.id;
  return 'failed';
 end if;
 update public.exports set status='processing',attempts=attempts+1,worker_id=p_worker_id,lease_until=now()+interval '10 minutes',error_code=null where id=v.id;
 return 'claimed';
end; $$;
revoke all on function public.claim_export_job(uuid,text) from public,anon,authenticated;
grant execute on function public.claim_export_job(uuid,text) to service_role;
