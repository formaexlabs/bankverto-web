-- Follow-up to 20261011193000: explicitly reject missing adult confirmation.
create or replace function public.record_signup_consent() returns trigger
language plpgsql security definer set search_path=public as $$
declare
 v_terms text:=new.raw_user_meta_data->>'terms_version';
 v_privacy text:=new.raw_user_meta_data->>'privacy_version';
 v_adult boolean:=(new.raw_user_meta_data->>'adult_confirmed')='true';
begin
 if new.raw_user_meta_data->>'terms_accepted' is distinct from 'true' then raise exception 'terms_acceptance_required'; end if;
 if v_adult is distinct from true then raise exception 'current_policy_and_adult_confirmation_required'; end if;
 if (v_terms='2026-10-11' and v_privacy='2026-10-11')
    or (v_terms='2026-10-10' and v_privacy='2026-10-10' and now()<'2026-10-12T00:00:00Z'::timestamptz) then
  insert into public.legal_acceptances(user_id,terms_version,privacy_version,adult_confirmed)
   values(new.id,v_terms,v_privacy,true);
 else raise exception 'current_terms_acceptance_required'; end if;
 return new;
end; $$;
revoke all on function public.record_signup_consent() from public,anon,authenticated;
