-- Source review, exact allocations, linked transactions and audited review locks.
-- All writes go through scoped RPCs; canonical money remains read-only to users.
create or replace function public.can_manage_financial_workspace(p_workspace uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and exists(select 1 from public.workspaces w where w.id=p_workspace and
 ((w.workspace_type='personal' and w.owner_id=auth.uid()) or (w.workspace_type='ca' and public.is_ca_workspace_manager(w.id))));
$$;
revoke all on function public.can_manage_financial_workspace(uuid) from public,anon;
grant execute on function public.can_manage_financial_workspace(uuid) to authenticated,service_role;

alter table public.documents add column deletion_in_progress boolean not null default false;

create table public.document_review_signoffs(
 document_id uuid primary key references public.documents(id) on delete cascade,
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 signed_by uuid not null references auth.users(id),signed_at timestamptz not null default now(),
 reopened_by uuid references auth.users(id),reopened_at timestamptz,reopen_reason text
);
create table public.review_periods(
 id uuid primary key default gen_random_uuid(),workspace_id uuid not null references public.workspaces(id) on delete cascade,
 client_id uuid references public.ca_clients(id),financial_account_id uuid references public.financial_accounts(id),
 period_start date not null,period_end date not null, signed_by uuid not null references auth.users(id),signed_at timestamptz not null default now(),
 reopened_by uuid references auth.users(id),reopened_at timestamptz,reopen_reason text,
 check(period_start<=period_end and period_end-period_start<=366),
 check((client_id is not null)::integer+(financial_account_id is not null)::integer=1)
);
create index review_period_scope_idx on public.review_periods(workspace_id,period_start,period_end) where reopened_at is null;
create table public.transaction_links(
 id uuid primary key default gen_random_uuid(),workspace_id uuid not null references public.workspaces(id) on delete cascade,
 debit_id uuid not null unique references public.transactions(id) on delete cascade,
 credit_id uuid not null unique references public.transactions(id) on delete cascade,
 kind text not null check(kind in ('transfer','card_settlement','refund')),
 created_by uuid not null references auth.users(id),created_at timestamptz not null default now(),check(debit_id<>credit_id)
);
create table public.transaction_allocations(
 id uuid primary key default gen_random_uuid(),transaction_id uuid not null references public.transactions(id) on delete cascade,
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 position integer not null check(position between 1 and 30),label text not null check(length(trim(label)) between 1 and 160),
 amount numeric(20,4) not null check(amount>0),ledger_account text check(ledger_account is null or length(trim(ledger_account)) between 1 and 160),
 created_by uuid not null references auth.users(id),unique(transaction_id,position)
);
create index transaction_allocations_workspace_idx on public.transaction_allocations(workspace_id,transaction_id);

alter table public.document_review_signoffs enable row level security;
alter table public.review_periods enable row level security;
alter table public.transaction_links enable row level security;
alter table public.transaction_allocations enable row level security;
create policy signoff_read on public.document_review_signoffs for select to authenticated using(exists(select 1 from public.documents d where d.id=document_id));
create policy review_period_read on public.review_periods for select to authenticated using(public.can_manage_financial_workspace(workspace_id) or (client_id is not null and public.can_access_ca_client(client_id)));
create policy transaction_link_read on public.transaction_links for select to authenticated using(exists(select 1 from public.transactions t where t.id=debit_id) and exists(select 1 from public.transactions t where t.id=credit_id));
create policy allocation_read on public.transaction_allocations for select to authenticated using(exists(select 1 from public.transactions t where t.id=transaction_id));
revoke all on public.document_review_signoffs,public.review_periods,public.transaction_links,public.transaction_allocations from public,anon,authenticated;
grant select on public.document_review_signoffs,public.review_periods,public.transaction_links,public.transaction_allocations to authenticated;
grant all on public.document_review_signoffs,public.review_periods,public.transaction_links,public.transaction_allocations to service_role;

-- The same advisory lock serializes sign-off with edits, inserts and reprocessing.
create or replace function public.assert_financial_document_unlocked(p_document uuid,p_date date default null)
returns void language plpgsql security definer set search_path=public as $$
declare d public.documents%rowtype;
begin
 select * into d from public.documents where id=p_document;
 if d.id is null then return; end if;
 perform pg_advisory_xact_lock(hashtextextended(d.workspace_id::text,915));
 if exists(select 1 from public.document_review_signoffs s where s.document_id=d.id and s.reopened_at is null)
 or exists(select 1 from public.review_periods p where p.workspace_id=d.workspace_id and p.reopened_at is null
 and (p_date is null or p_date between p.period_start and p.period_end)
 and ((p.financial_account_id is not null and p.financial_account_id=d.financial_account_id)
 or (p.client_id is not null and exists(select 1 from public.client_documents c where c.document_id=d.id and c.client_id=p.client_id))))
 then raise exception 'review_period_locked'; end if;
end; $$;
revoke all on function public.assert_financial_document_unlocked(uuid,date) from public,anon,authenticated;
grant execute on function public.assert_financial_document_unlocked(uuid,date) to service_role;

create or replace function public.guard_reviewed_transactions()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if tg_op<>'INSERT' then perform public.assert_financial_document_unlocked(old.document_id,old.transaction_date); end if;
 if tg_op<>'DELETE' then perform public.assert_financial_document_unlocked(new.document_id,new.transaction_date);return new; end if;
 return old;
end; $$;
create trigger review_lock_transactions before insert or update or delete on public.transactions for each row execute function public.guard_reviewed_transactions();
create or replace function public.guard_reviewed_document()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if tg_op<>'DELETE' and new.financial_account_id is distinct from old.financial_account_id and exists(select 1 from public.review_periods p where p.financial_account_id=new.financial_account_id and p.reopened_at is null) then raise exception 'review_period_locked'; end if;
 if tg_op='DELETE' or (new.financial_account_id is distinct from old.financial_account_id or new.status is distinct from old.status or new.statement_metadata is distinct from old.statement_metadata) then
 perform public.assert_financial_document_unlocked(old.id);
 end if;
 if tg_op='DELETE' then return old; end if;return new;
end; $$;
create trigger review_lock_document before update or delete on public.documents for each row execute function public.guard_reviewed_document();
create or replace function public.guard_reviewed_client_assignment()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if tg_op<>'INSERT' then perform public.assert_financial_document_unlocked(old.document_id); end if;
 if tg_op<>'DELETE' then
  perform public.assert_financial_document_unlocked(new.document_id);
  if exists(select 1 from public.review_periods p join public.documents d on d.workspace_id=p.workspace_id where d.id=new.document_id and p.client_id=new.client_id and p.reopened_at is null) then raise exception 'review_period_locked'; end if;
  return new;
 end if;return old;
end; $$;
create trigger review_lock_assignment before insert or update or delete on public.client_documents for each row execute function public.guard_reviewed_client_assignment();

create or replace function public.set_document_review_signoff(p_document uuid,p_lock boolean,p_reason text default null)
returns void language plpgsql security definer set search_path=public as $$
declare d public.documents%rowtype;
begin
 select * into d from public.documents where id=p_document;
 if d.id is null or not public.can_manage_financial_workspace(d.workspace_id) then raise exception 'review_access_denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(d.workspace_id::text,915));
 if p_lock is null then raise exception 'invalid_review_action'; end if;
 if p_lock then
  select * into d from public.documents where id=p_document;
  if d.deletion_in_progress then raise exception 'statement_deletion_in_progress'; end if;
  if d.status<>'completed' or not exists(select 1 from public.transactions t where t.document_id=d.id) then raise exception 'statement_not_completed'; end if;
  if exists(select 1 from public.transactions t where t.document_id=d.id and (coalesce(t.review_required,true) or coalesce(t.category_review_required,true) or coalesce(t.merchant_name_incomplete,true))) then raise exception 'unresolved_review_items'; end if;
  insert into public.document_review_signoffs(document_id,workspace_id,signed_by) values(d.id,d.workspace_id,auth.uid())
  on conflict(document_id) do update set signed_by=auth.uid(),signed_at=now(),reopened_by=null,reopened_at=null,reopen_reason=null;
 else
  if length(trim(coalesce(p_reason,''))) not between 5 and 500 then raise exception 'reopen_reason_required'; end if;
  update public.document_review_signoffs set reopened_by=auth.uid(),reopened_at=now(),reopen_reason=trim(p_reason) where document_id=d.id and reopened_at is null;
 end if;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata) values(d.workspace_id,auth.uid(),case when p_lock then 'review.signed_off' else 'review.reopened' end,'document',d.id,jsonb_build_object('reason',case when p_lock then null else trim(p_reason) end));
end; $$;

create or replace function public.set_review_period(p_workspace uuid,p_client uuid,p_account uuid,p_start date,p_end date,p_lock boolean,p_reason text default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;v_family text;
begin
 if not public.can_manage_financial_workspace(p_workspace) then raise exception 'review_access_denied'; end if;
 select workspace_type into v_family from public.workspaces where id=p_workspace;
 if p_start is null or p_end is null or p_start>p_end or p_end-p_start>366 or p_lock is null then raise exception 'invalid_review_period'; end if;
 if v_family='ca' then
  if p_account is not null or not exists(select 1 from public.ca_clients where id=p_client and workspace_id=p_workspace) then raise exception 'invalid_review_scope'; end if;
 else
  if p_client is not null or not exists(select 1 from public.financial_accounts where id=p_account and workspace_id=p_workspace) then raise exception 'invalid_review_scope'; end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_workspace::text,915));
 if p_lock then
  if exists(select 1 from public.review_periods p where p.workspace_id=p_workspace and p.reopened_at is null and p.client_id is not distinct from p_client and p.financial_account_id is not distinct from p_account and p.period_start<=p_end and p.period_end>=p_start) then raise exception 'review_period_already_locked'; end if;
  if not exists(select 1 from public.transactions t join public.documents d on d.id=t.document_id where t.workspace_id=p_workspace and t.transaction_date between p_start and p_end and ((p_account is not null and d.financial_account_id=p_account) or exists(select 1 from public.client_documents c where c.document_id=d.id and c.client_id=p_client))) then raise exception 'no_period_transactions'; end if;
  if exists(select 1 from public.documents d where d.workspace_id=p_workspace and ((p_account is not null and d.financial_account_id=p_account) or exists(select 1 from public.client_documents c where c.document_id=d.id and c.client_id=p_client)) and (d.deletion_in_progress or d.status in ('uploaded','queued','processing','awaiting_input'))) then raise exception 'period_processing_in_progress'; end if;
  if exists(select 1 from public.transactions t join public.documents d on d.id=t.document_id where t.workspace_id=p_workspace and t.transaction_date between p_start and p_end and ((p_account is not null and d.financial_account_id=p_account) or exists(select 1 from public.client_documents c where c.document_id=d.id and c.client_id=p_client)) and (coalesce(t.review_required,true) or coalesce(t.category_review_required,true) or coalesce(t.merchant_name_incomplete,true))) then raise exception 'unresolved_review_items'; end if;
  insert into public.review_periods(workspace_id,client_id,financial_account_id,period_start,period_end,signed_by) values(p_workspace,p_client,p_account,p_start,p_end,auth.uid()) returning id into v_id;
 else
  if length(trim(coalesce(p_reason,''))) not between 5 and 500 then raise exception 'reopen_reason_required'; end if;
  update public.review_periods set reopened_by=auth.uid(),reopened_at=now(),reopen_reason=trim(p_reason)
   where workspace_id=p_workspace and client_id is not distinct from p_client and financial_account_id is not distinct from p_account and period_start=p_start and period_end=p_end and reopened_at is null returning id into v_id;
  if v_id is null then raise exception 'review_period_not_found'; end if;
 end if;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata) values(p_workspace,auth.uid(),case when p_lock then 'period.signed_off' else 'period.reopened' end,'review_period',v_id,jsonb_build_object('from',p_start,'to',p_end,'reason',case when p_lock then null else trim(p_reason) end));
 return v_id;
end; $$;

create or replace function public.set_transaction_allocations(p_transaction uuid,p_allocations jsonb)
returns void language plpgsql security definer set search_path=public as $$
declare t public.transactions%rowtype;v_total numeric;v_part jsonb;v_position integer:=0;
begin
 select * into t from public.transactions where id=p_transaction;
 if t.id is null or not public.can_manage_financial_workspace(t.workspace_id) then raise exception 'transaction_access_denied'; end if;
 perform public.assert_financial_document_unlocked(t.document_id,t.transaction_date);
 if p_allocations is null or jsonb_typeof(p_allocations)<>'array' or jsonb_array_length(p_allocations)>30 or jsonb_array_length(p_allocations)=1 then raise exception 'invalid_allocations'; end if;
 v_total:=0;
 for v_part in select value from jsonb_array_elements(p_allocations) loop
  if jsonb_typeof(v_part)<>'object' or length(trim(coalesce(v_part->>'label',''))) not between 1 and 160 or coalesce(v_part->>'amount','') !~ '^[0-9]{1,15}(\.[0-9]{1,4})?$' or (v_part->>'amount')::numeric<=0 or (v_part->>'ledger_account' is not null and length(trim(v_part->>'ledger_account')) not between 1 and 160) then raise exception 'invalid_allocations'; end if;
  v_total:=v_total+(v_part->>'amount')::numeric;
 end loop;
 if jsonb_array_length(p_allocations)>0 and v_total<>t.amount then raise exception 'allocation_total_mismatch'; end if;
 delete from public.transaction_allocations where transaction_id=t.id;
 for v_part in select value from jsonb_array_elements(p_allocations) loop
  v_position:=v_position+1;
  insert into public.transaction_allocations(transaction_id,workspace_id,position,label,amount,ledger_account,created_by) values(t.id,t.workspace_id,v_position,trim(v_part->>'label'),(v_part->>'amount')::numeric,nullif(trim(v_part->>'ledger_account'),''),auth.uid());
 end loop;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata) values(t.workspace_id,auth.uid(),'transaction.allocations_saved','transaction',t.id,jsonb_build_object('count',v_position));
end; $$;

create or replace function public.set_transaction_link(p_debit uuid,p_credit uuid,p_kind text)
returns uuid language plpgsql security definer set search_path=public as $$
declare d public.transactions%rowtype;c public.transactions%rowtype;v_id uuid;v_family text;v_da uuid;v_ca uuid;
begin
 select * into d from public.transactions where id=p_debit;
 select * into c from public.transactions where id=p_credit;
 if d.id is null or c.id is null or d.workspace_id<>c.workspace_id or not public.can_manage_financial_workspace(d.workspace_id) then raise exception 'transaction_access_denied'; end if;
 perform public.assert_financial_document_unlocked(d.document_id,d.transaction_date);
 perform public.assert_financial_document_unlocked(c.document_id,c.transaction_date);
 if p_kind is null or p_kind not in ('transfer','card_settlement','refund') or d.direction<>'debit' or c.direction<>'credit' or d.currency<>c.currency or d.currency='XXX' or d.amount<=0 or c.amount<=0 then raise exception 'invalid_transaction_link'; end if;
 if (p_kind<>'refund' and (d.amount<>c.amount or abs(d.transaction_date-c.transaction_date)>7 or d.document_id=c.document_id)) or (p_kind='refund' and (c.amount>d.amount or c.transaction_date<d.transaction_date or c.transaction_date-d.transaction_date>366)) then raise exception 'invalid_transaction_link'; end if;
 select workspace_type into v_family from public.workspaces where id=d.workspace_id;
 if v_family='ca' then
  if not exists(select 1 from public.client_documents a join public.client_documents b on b.client_id=a.client_id join public.ca_clients cl on cl.id=a.client_id where a.document_id=d.document_id and b.document_id=c.document_id and cl.workspace_id=d.workspace_id) then raise exception 'link_client_mismatch'; end if;
 else
  select financial_account_id into v_da from public.documents where id=d.document_id;
  select financial_account_id into v_ca from public.documents where id=c.document_id;
  if p_kind<>'refund' and (v_da is null or v_ca is null or v_da=v_ca) then raise exception 'link_account_required'; end if;
  if p_kind='card_settlement' and not exists(select 1 from public.financial_accounts where id in (v_da,v_ca) and account_type='credit_card') then raise exception 'link_card_account_required'; end if;
 end if;
 insert into public.transaction_links(workspace_id,debit_id,credit_id,kind,created_by) values(d.workspace_id,d.id,c.id,p_kind,auth.uid()) returning id into v_id;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata) values(d.workspace_id,auth.uid(),'transaction.linked','transaction_link',v_id,jsonb_build_object('kind',p_kind));
 return v_id;
end; $$;
create or replace function public.remove_transaction_link(p_link uuid)
returns void language plpgsql security definer set search_path=public as $$
declare l public.transaction_links%rowtype;d public.transactions%rowtype;c public.transactions%rowtype;
begin
 select * into l from public.transaction_links where id=p_link;
 if l.id is null or not public.can_manage_financial_workspace(l.workspace_id) then raise exception 'transaction_access_denied'; end if;
 select * into d from public.transactions where id=l.debit_id;select * into c from public.transactions where id=l.credit_id;
 perform public.assert_financial_document_unlocked(d.document_id,d.transaction_date);perform public.assert_financial_document_unlocked(c.document_id,c.transaction_date);
 delete from public.transaction_links where id=l.id;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata) values(l.workspace_id,auth.uid(),'transaction.unlinked','transaction_link',l.id,'{}');
end; $$;

revoke all on function public.set_document_review_signoff(uuid,boolean,text),public.set_review_period(uuid,uuid,uuid,date,date,boolean,text),public.set_transaction_allocations(uuid,jsonb),public.set_transaction_link(uuid,uuid,text),public.remove_transaction_link(uuid) from public,anon;
grant execute on function public.set_document_review_signoff(uuid,boolean,text),public.set_review_period(uuid,uuid,uuid,date,date,boolean,text),public.set_transaction_allocations(uuid,jsonb),public.set_transaction_link(uuid,uuid,text),public.remove_transaction_link(uuid) to authenticated;
revoke all on function public.guard_reviewed_transactions(),public.guard_reviewed_document(),public.guard_reviewed_client_assignment() from public,anon,authenticated;

-- Exact allocation strings are included in the same MVCC export snapshot.
create or replace function public.export_transaction_snapshot(p_workspace_id uuid,p_feature text,p_from date default null,p_to date default null,p_client_id uuid default null)
returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare result jsonb;
begin
 if p_feature not in ('csv_export','xlsx_export','json_export') or not public.has_plan_feature(auth.uid(),p_workspace_id,p_feature) then raise exception 'export_access_denied'; end if;
 if p_from>p_to then raise exception 'invalid_date_range'; end if;
 select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('amount',t.amount::text,'running_balance',t.running_balance::text,'category_name',c.name,'ledger_account',l.ledger_account,'tax_code',l.tax_code,'splits',coalesce((select jsonb_agg(jsonb_build_object('label',a.label,'amount',a.amount::text,'ledger_account',a.ledger_account) order by a.position) from public.transaction_allocations a where a.transaction_id=t.id),'[]'::jsonb)) order by t.transaction_date desc,t.statement_sequence desc nulls last,t.id),'[]'::jsonb) into result
 from (select * from public.transactions t where workspace_id=p_workspace_id and (p_from is null or transaction_date>=p_from) and (p_to is null or transaction_date<=p_to)
 and (p_client_id is null or exists(select 1 from public.client_documents d join public.ca_clients cl on cl.id=d.client_id where d.document_id=t.document_id and cl.id=p_client_id and cl.workspace_id=p_workspace_id))
 order by transaction_date desc,statement_sequence desc nulls last,id limit 25001) t
 left join public.categories c on c.id=t.category_id left join public.ca_ledger_mappings l on l.workspace_id=t.workspace_id and l.category_id=t.category_id;
 if jsonb_array_length(result)>25000 then raise exception 'export_row_limit'; end if;return result;
end; $$;

-- User-confirmed grouping/periods are separate from immutable OCR metadata.
alter table public.documents add column review_account_label text;
alter table public.documents add column review_period_start date;
alter table public.documents add column review_period_end date;
alter table public.documents add constraint reviewed_period_range check((review_period_start is null and review_period_end is null) or (review_period_start is not null and review_period_end is not null and review_period_start<=review_period_end and review_period_end-review_period_start<=732));
create or replace function public.set_document_review_scope(p_document uuid,p_account_label text,p_start date,p_end date)
returns void language plpgsql security definer set search_path=public as $$
declare d public.documents%rowtype;
begin
 select * into d from public.documents where id=p_document;
 if d.id is null or not public.can_manage_financial_workspace(d.workspace_id) then raise exception 'review_access_denied'; end if;
 perform public.assert_financial_document_unlocked(d.id);
 if length(trim(coalesce(p_account_label,'')))>120 or (p_start is null)<>(p_end is null) or p_start>p_end or p_end-p_start>732 then raise exception 'invalid_review_scope'; end if;
 update public.documents set review_account_label=nullif(trim(p_account_label),''),review_period_start=p_start,review_period_end=p_end where id=d.id;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata) values(d.workspace_id,auth.uid(),'document.review_scope_saved','document',d.id,jsonb_build_object('from',p_start,'to',p_end));
end; $$;
revoke all on function public.set_document_review_scope(uuid,text,date,date) from public,anon;
grant execute on function public.set_document_review_scope(uuid,text,date,date) to authenticated;

-- Authorize before exposing the lock state of a specific document.
create or replace function public.get_document_review_state(p_document uuid)
returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare d public.documents%rowtype;result jsonb;
begin
 select * into d from public.documents where id=p_document;
 if d.id is null then raise exception 'document_not_found'; end if;
 select jsonb_build_object('signed_at',(select s.signed_at from public.document_review_signoffs s where s.document_id=d.id and s.reopened_at is null),
 'period_locked',exists(select 1 from public.review_periods p where p.workspace_id=d.workspace_id and p.reopened_at is null and (p.financial_account_id=d.financial_account_id or exists(select 1 from public.client_documents c where c.document_id=d.id and c.client_id=p.client_id)))) into result;
 return result;
end; $$;
revoke all on function public.get_document_review_state(uuid) from public,anon;
grant execute on function public.get_document_review_state(uuid) to authenticated;

-- Reserve deletion before removing private storage. A concurrent sign-off must
-- not lock a statement after its source file has already been removed.
create or replace function public.set_document_deletion_intent(p_document uuid,p_deleting boolean)
returns void language plpgsql security definer set search_path=public as $$
declare d public.documents%rowtype;
begin
 select * into d from public.documents where id=p_document;
 if d.id is null or not public.can_manage_financial_workspace(d.workspace_id) then raise exception 'review_access_denied'; end if;
 if p_deleting is null then raise exception 'invalid_review_action'; end if;
 perform pg_advisory_xact_lock(hashtextextended(d.workspace_id::text,915));
 perform public.assert_financial_document_unlocked(d.id);
 update public.documents set deletion_in_progress=p_deleting where id=d.id;
end; $$;
revoke all on function public.set_document_deletion_intent(uuid,boolean) from public,anon;
grant execute on function public.set_document_deletion_intent(uuid,boolean) to authenticated;
