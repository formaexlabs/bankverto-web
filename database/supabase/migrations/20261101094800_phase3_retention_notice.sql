-- Seven-day recovery/24-hour browser-resume notice, effective 1 November 2026.
-- Preserve historical acceptance rows and allow already-open signup tabs for seven days.
BEGIN;
-- Version the global privacy notice and software licence consistently with live signup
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
   (v_terms='2026-11-01' and v_privacy='2026-11-01')
   or (v_terms='2026-10-23' and v_privacy='2026-10-23'
       and now()<'2026-11-08T00:00:00Z'::timestamptz)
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
   (p_terms_version='2026-11-01' and p_privacy_version='2026-11-01')
   or (p_terms_version='2026-10-23' and p_privacy_version='2026-10-23'
       and now()<'2026-11-08T00:00:00Z'::timestamptz)
 ) then raise exception 'current_policy_and_adult_confirmation_required'; end if;
 insert into public.legal_acceptances(user_id,terms_version,privacy_version,adult_confirmed)
 values(v_user,p_terms_version,p_privacy_version,true)
 on conflict(user_id,terms_version) do nothing;
 return true;
end; $$;
revoke all on function public.accept_current_legal_terms(text,text,boolean) from public,anon;
grant execute on function public.accept_current_legal_terms(text,text,boolean) to authenticated;


COMMIT;
