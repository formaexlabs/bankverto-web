-- Preserve historical acceptances; record explicit current-policy declarations.
alter table public.legal_acceptances add column privacy_version text;
alter table public.legal_acceptances add column adult_confirmed boolean;

create or replace function public.record_signup_consent() returns trigger
language plpgsql security definer set search_path=public as $$
declare v_version text:=new.raw_user_meta_data->>'terms_version';
begin
 if new.raw_user_meta_data->>'terms_accepted' is distinct from 'true' then raise exception 'terms_acceptance_required'; end if;
 if v_version='2026-10-10' then
  if new.raw_user_meta_data->>'privacy_version' is distinct from '2026-10-10' or new.raw_user_meta_data->>'adult_confirmed' is distinct from 'true' then raise exception 'current_policy_and_adult_confirmation_required'; end if;
  insert into public.legal_acceptances(user_id,terms_version,privacy_version,adult_confirmed) values(new.id,v_version,'2026-10-10',true);
 elsif v_version='2026-09-27' and now()<'2026-10-11T00:00:00Z'::timestamptz then
  -- Bounded compatibility for the preceding web deployment during rollout.
  insert into public.legal_acceptances(user_id,terms_version) values(new.id,v_version);
 else raise exception 'current_terms_acceptance_required'; end if;
 return new;
end; $$;
revoke all on function public.record_signup_consent() from public,anon,authenticated;

create function public.accept_current_legal_terms(p_terms_version text,p_privacy_version text,p_adult_confirmed boolean) returns boolean
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=(select auth.uid());
begin
 if v_user is null then raise exception 'authentication_required'; end if;
 if p_terms_version is distinct from '2026-10-10' or p_privacy_version is distinct from '2026-10-10' or p_adult_confirmed is distinct from true then raise exception 'current_policy_and_adult_confirmation_required'; end if;
 insert into public.legal_acceptances(user_id,terms_version,privacy_version,adult_confirmed)
 values(v_user,p_terms_version,p_privacy_version,true) on conflict(user_id,terms_version) do nothing;
 return true;
end; $$;
revoke all on function public.accept_current_legal_terms(text,text,boolean) from public,anon;
grant execute on function public.accept_current_legal_terms(text,text,boolean) to authenticated;

create table public.document_processing_consents(
 document_id uuid not null references public.documents(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 notice_version text not null check(notice_version='2026-10-10'),
 accepted_at timestamptz not null default now(),
 primary key(document_id,user_id,notice_version)
);
create index document_processing_consents_user_idx on public.document_processing_consents(user_id);
alter table public.document_processing_consents enable row level security;
revoke all on public.document_processing_consents from public,anon,authenticated;
grant select on public.document_processing_consents to authenticated;
grant all on public.document_processing_consents to service_role;
create policy processing_consent_self_read on public.document_processing_consents for select to authenticated
using(user_id=(select auth.uid()) and exists(select 1 from public.documents d where d.id=document_id));

-- One transaction: preparation and its acknowledgement both succeed or neither does.
-- Existing upload RPC supplies all quota, workspace and client authorization checks.
create function public.prepare_consented_statement_upload(p_document_id uuid,p_workspace_id uuid,p_filename text,p_mime_type text,p_byte_size bigint,p_sha256 text,p_notice_version text,p_client_id uuid default null,p_request_id uuid default null) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=(select auth.uid());v_result jsonb;
begin
 if v_user is null then raise exception 'authentication_required'; end if;
 if p_notice_version is distinct from '2026-10-10' then raise exception 'processing_notice_required'; end if;
 v_result:=public.prepare_statement_upload(p_document_id,p_workspace_id,p_filename,p_mime_type,p_byte_size,p_sha256,p_client_id,p_request_id);
 if not exists(select 1 from public.documents d where d.id=p_document_id and d.uploaded_by=v_user and public.is_workspace_member(d.workspace_id)) then raise exception 'upload_consent_access_denied'; end if;
 insert into public.document_processing_consents(document_id,user_id,notice_version) values(p_document_id,v_user,p_notice_version)
 on conflict(document_id,user_id,notice_version) do nothing;
 return v_result;
end; $$;
revoke all on function public.prepare_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid) from public,anon;
grant execute on function public.prepare_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid) to authenticated;
