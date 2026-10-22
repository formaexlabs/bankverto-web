-- Version the source-deletion policy consistently with live signup
-- and explicit in-account policy acceptance. This does not reset prior records.
-- Short previous-version grace period prevents already-open signup tabs from
-- failing during rollout; it is deliberately time-bounded.
create or replace function public.record_signup_consent() returns trigger
language plpgsql security definer set search_path=public as $$
declare
 v_terms text:=new.raw_user_meta_data->>'terms_version';
 v_privacy text:=new.raw_user_meta_data->>'privacy_version';
 v_adult boolean:=(new.raw_user_meta_data->>'adult_confirmed')='true';
begin
 if new.raw_user_meta_data->>'terms_accepted' is distinct from 'true' then
  raise exception 'terms_acceptance_required';
 end if;
 if v_adult is distinct from true then
  raise exception 'current_policy_and_adult_confirmation_required';
 end if;
 if not (
   (v_terms='2026-10-15' and v_privacy='2026-10-15')
   or (v_terms='2026-10-13' and v_privacy='2026-10-13'
       and now()<'2026-10-22T00:00:00Z'::timestamptz)
 ) then raise exception 'current_terms_acceptance_required'; end if;
 insert into public.legal_acceptances(user_id,terms_version,privacy_version,adult_confirmed)
 values(new.id,v_terms,v_privacy,true);
 return new;
end; $$;
revoke all on function public.record_signup_consent() from public,anon,authenticated;

create or replace function public.accept_current_legal_terms(
 p_terms_version text,p_privacy_version text,p_adult_confirmed boolean
) returns boolean
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=(select auth.uid());
begin
 if v_user is null then raise exception 'authentication_required'; end if;
 if p_adult_confirmed is distinct from true then
  raise exception 'current_policy_and_adult_confirmation_required';
 end if;
 if not (
   (p_terms_version='2026-10-15' and p_privacy_version='2026-10-15')
   or (p_terms_version='2026-10-13' and p_privacy_version='2026-10-13'
       and now()<'2026-10-22T00:00:00Z'::timestamptz)
 ) then raise exception 'current_policy_and_adult_confirmation_required'; end if;
 insert into public.legal_acceptances(user_id,terms_version,privacy_version,adult_confirmed)
 values(v_user,p_terms_version,p_privacy_version,true)
 on conflict(user_id,terms_version) do nothing;
 return true;
end; $$;
revoke all on function public.accept_current_legal_terms(text,text,boolean) from public,anon;
grant execute on function public.accept_current_legal_terms(text,text,boolean) to authenticated;

-- The upload action now constitutes the specific user-triggered statement-processing request.
-- Preserve all historic per-document notice records unchanged; allow the previous
-- checkbox-based notice for already open tabs during the bounded transition.
alter table public.document_processing_consents
  drop constraint document_processing_consents_notice_version_check;
alter table public.document_processing_consents
  add constraint document_processing_consents_notice_version_check
  check (notice_version in (
    '2026-10-10',
    '2026-10-10-cloudflare-1',
    '2026-10-12-layered-2',
    '2026-10-12-upload-action-3',
    '2026-10-15-source-deletion-4'
  ));

create or replace function public.prepare_consented_statement_upload(
  p_document_id uuid, p_workspace_id uuid, p_filename text,
  p_mime_type text, p_byte_size bigint, p_sha256 text,
  p_notice_version text, p_client_id uuid default null, p_request_id uuid default null
) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid := (select auth.uid()); v_result jsonb;
begin
  if v_user is null then raise exception 'authentication_required'; end if;
  if not (
    p_notice_version = '2026-10-15-source-deletion-4'
    or (
      p_notice_version in ('2026-10-10-cloudflare-1','2026-10-12-layered-2','2026-10-12-upload-action-3')
      and now() < '2026-10-22T00:00:00Z'::timestamptz
    )
  ) then raise exception 'processing_notice_required'; end if;
  v_result := public.prepare_statement_upload(
    p_document_id,p_workspace_id,p_filename,p_mime_type,
    p_byte_size,p_sha256,p_client_id,p_request_id
  );
  if not exists (
    select 1 from public.documents d
    where d.id=p_document_id and d.uploaded_by=v_user
      and public.is_workspace_member(d.workspace_id)
  ) then raise exception 'upload_consent_access_denied'; end if;
  insert into public.document_processing_consents(document_id,user_id,notice_version)
    values(p_document_id,v_user,p_notice_version)
    on conflict(document_id,user_id,notice_version) do nothing;
  return v_result;
end; $$;
revoke all on function public.prepare_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid) from public,anon;
grant execute on function public.prepare_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid) to authenticated;
