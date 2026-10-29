-- Default-OFF worker feature. Drafts never enter transactions or exports.
create table public.processing_partial_drafts(
 document_id uuid primary key references public.documents(id) on delete cascade,
 job_id uuid not null unique references public.processing_jobs(id) on delete cascade,
 source_sha256 text not null check(source_sha256 ~ '^[a-f0-9]{64}$'),
 draft jsonb not null,
 manual_dates jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.processing_partial_date_audit(
 id bigint generated always as identity primary key,
 document_id uuid not null references public.processing_partial_drafts(document_id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null,
 source_row integer not null,
 old_date date,
 new_date date not null,
 reason text not null check(length(reason) between 10 and 500),
 created_at timestamptz not null default now()
);
create index processing_partial_date_audit_document_idx on public.processing_partial_date_audit(document_id);
create index processing_partial_date_audit_actor_idx on public.processing_partial_date_audit(actor_id);
alter table public.processing_partial_drafts enable row level security;
alter table public.processing_partial_date_audit enable row level security;
revoke all on public.processing_partial_drafts,public.processing_partial_date_audit from public,anon,authenticated;
grant select on public.processing_partial_drafts,public.processing_partial_date_audit to authenticated;
grant all on public.processing_partial_drafts,public.processing_partial_date_audit to service_role;
grant usage on sequence public.processing_partial_date_audit_id_seq to service_role;
create policy partial_draft_current_access on public.processing_partial_drafts for select to authenticated using(exists(
 select 1 from public.documents d where d.id=document_id and (public.can_manage_financial_workspace(d.workspace_id) or(d.uploaded_by=(select auth.uid()) and public.can_access_ca_document(d.id)))));
create policy partial_audit_current_access on public.processing_partial_date_audit for select to authenticated using(exists(select 1 from public.processing_partial_drafts p where p.document_id=processing_partial_date_audit.document_id));

create function public.save_partial_date_draft(p_job uuid,p_worker text,p_sha256 text,p_draft jsonb) returns boolean
language plpgsql security definer set search_path=public as $$
declare j public.processing_jobs%rowtype;d public.documents%rowtype;v_row jsonb;v_count integer;v_missing integer:=0;v_position integer:=0;v_currency text;v_balance numeric;v_previous numeric;v_amount numeric;v_forward boolean:=true;v_reverse boolean:=true;v_prev_amount numeric;v_prev_direction text;v_positions jsonb:='[]';
begin
 select * into j from public.processing_jobs where id=p_job for update;
 if j.id is null or j.status<>'processing' or j.worker_id is distinct from p_worker or j.lease_until is null or j.lease_until<=now() then raise exception 'processing_lease_lost';end if;
 select * into d from public.documents where id=j.document_id for update;
 if p_sha256 is null or p_sha256 !~ '^[a-f0-9]{64}$' or(d.source_sha256 is not null and d.source_sha256<>p_sha256) then raise exception 'partial_source_mismatch';end if;
 if p_draft->>'version' is distinct from '1' or p_draft->>'format' is distinct from 'csv-date-only' or jsonb_typeof(p_draft->'rows') is distinct from 'array' or p_draft->>'orientation' not in('ascending','descending') or p_draft->>'orientation' is null then raise exception 'invalid_partial_draft';end if;
 v_count:=jsonb_array_length(p_draft->'rows');
 if v_count not between 20 and 5000 then raise exception 'invalid_partial_draft';end if;
 for v_row in select value from jsonb_array_elements(p_draft->'rows') loop
  v_position:=v_position+1;
  if v_row->'explicit_direction' is distinct from 'true'::jsonb or (v_row->>'source_row')::integer<>v_position or (v_row->>'statement_sequence')::integer<>v_position or v_row->>'source_row' is null or v_row->>'statement_sequence' is null
   or jsonb_typeof(v_row->'amount') is distinct from 'string' or v_row->>'amount' !~ '^[0-9]+([.][0-9]{1,3})?$'
   or jsonb_typeof(v_row->'running_balance') is distinct from 'string' or v_row->>'running_balance' !~ '^-?[0-9]+([.][0-9]{1,3})?$'
   or v_row->>'currency' is null or v_row->>'currency' !~ '^[A-Z]{3}$' or v_row->>'currency'='XXX'
   or v_row->>'direction' is null or v_row->>'direction' not in('debit','credit') then raise exception 'invalid_partial_draft';end if;
  if v_currency is not null and v_currency<>v_row->>'currency' then raise exception 'invalid_partial_draft';end if;
  v_currency:=v_row->>'currency';v_amount:=(v_row->>'amount')::numeric;v_balance:=(v_row->>'running_balance')::numeric;
  if v_amount<=0 then raise exception 'invalid_partial_draft';end if;
  if v_previous is not null then
   v_forward:=v_forward and(v_balance=v_previous+case when v_row->>'direction'='credit' then v_amount else -v_amount end);
   v_reverse:=v_reverse and(v_previous=v_balance+case when v_prev_direction='credit' then v_prev_amount else -v_prev_amount end);
  end if;
  v_previous:=v_balance;v_prev_amount:=v_amount;v_prev_direction:=v_row->>'direction';
  if v_row->>'transaction_date' is null then v_missing:=v_missing+1;v_positions:=v_positions||to_jsonb(v_position);
  elsif v_row->>'transaction_date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'invalid_partial_draft';
  else perform(v_row->>'transaction_date')::date;end if;
 end loop;
 if v_missing=0 or(v_count-v_missing)*100<v_count*95 or v_positions is distinct from p_draft->'missing_positions' or v_forward=v_reverse
 or(p_draft->>'orientation'='ascending' and not v_forward) or(p_draft->>'orientation'='descending' and not v_reverse) then raise exception 'invalid_partial_draft';end if;
 if exists(select 1 from public.processing_partial_drafts where document_id=d.id and(source_sha256<>p_sha256 or draft<>p_draft)) then raise exception 'partial_source_mismatch';end if;
 insert into public.processing_partial_drafts(document_id,job_id,source_sha256,draft) values(d.id,j.id,p_sha256,p_draft) on conflict(document_id) do nothing;
 -- Keep the existing failed-job dispatch protocol; document/UI status is partial.
 perform public.update_processing_job(j.id,p_worker,jsonb_build_object('status','failed','stage','partial','progress',50,'error_code','partial_dates_required','error_message','A private draft needs manual dates before processing can finish.'));
 update public.documents set status='partial',password_required=false where id=d.id;
 return true;
end;$$;
revoke all on function public.save_partial_date_draft(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.save_partial_date_draft(uuid,text,text,jsonb) to service_role;

create function public.complete_partial_date(p_document uuid,p_position integer,p_date text,p_reason text) returns boolean
language plpgsql security definer set search_path=public as $$
declare p public.processing_partial_drafts%rowtype;d public.documents%rowtype;v_date date;v_old date;v_review jsonb;
begin
 -- Same lock order as worker finalization: job, document, draft.
 perform 1 from public.processing_jobs where document_id=p_document for update;
 select * into d from public.documents where id=p_document for update;
 if auth.uid() is null or d.id is null or not(public.can_manage_financial_workspace(d.workspace_id) or(d.uploaded_by=auth.uid() and public.can_access_ca_document(d.id))) then raise exception 'partial_access_denied';end if;
 perform pg_advisory_xact_lock(hashtextextended(d.workspace_id::text,915));
 v_review:=public.get_document_review_state(d.id);
 if v_review is null or v_review->>'signed_at' is not null or coalesce((v_review->>'period_locked')::boolean,true) then raise exception 'document_review_locked';end if;
 if d.status::text<>'partial' or not exists(select 1 from public.processing_jobs where document_id=d.id and status='failed' and stage='partial') then raise exception 'partial_not_editable';end if;
 select * into p from public.processing_partial_drafts where document_id=d.id for update;
 if p.document_id is null or not(p.draft->'missing_positions' @> to_jsonb(p_position)) or p_position is null then raise exception 'partial_position_not_missing';end if;
 if p_date is null or p_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or p_reason is null or length(trim(p_reason)) not between 10 and 500 then raise exception 'partial_date_and_reason_required';end if;
 v_date:=p_date::date;v_old:=(p.manual_dates->>p_position::text)::date;
 if v_old is not distinct from v_date then return true;end if;
 insert into public.processing_partial_date_audit(document_id,actor_id,source_row,old_date,new_date,reason) values(d.id,auth.uid(),p_position,v_old,v_date,trim(p_reason));
 update public.processing_partial_drafts set manual_dates=jsonb_set(manual_dates,array[p_position::text],to_jsonb(p_date)),updated_at=now() where document_id=d.id;
 return true;
end;$$;
revoke all on function public.complete_partial_date(uuid,integer,text,text) from public,anon;
grant execute on function public.complete_partial_date(uuid,integer,text,text) to authenticated;

create function public.guard_partial_completion() returns trigger language plpgsql security definer set search_path=public as $$
declare p public.processing_partial_drafts%rowtype;d public.documents%rowtype;
begin
 select * into d from public.documents where id=new.id;
 if d.status::text='completed' then
  select * into p from public.processing_partial_drafts where document_id=new.id;
  if p.document_id is not null and(
   exists(select 1 from jsonb_array_elements_text(p.draft->'missing_positions') x where p.manual_dates->>x is null)
   or d.statement_metadata->'partial_completion'->>'source_sha256' is distinct from p.source_sha256
   or d.statement_metadata->'partial_completion'->'manual_dates' is distinct from p.manual_dates
  ) then raise exception 'partial_completion_required';end if;
 end if;
 return new;
end;$$;
revoke all on function public.guard_partial_completion() from public,anon,authenticated;
create constraint trigger partial_completion_guard after update on public.documents deferrable initially deferred for each row execute function public.guard_partial_completion();
