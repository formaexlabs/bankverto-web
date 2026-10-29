CREATE OR REPLACE FUNCTION public.record_signup_consent()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
   (v_terms='2026-10-23' and v_privacy='2026-10-23')
   or (v_terms='2026-10-15' and v_privacy='2026-10-15'
       and now()<'2026-10-27T00:00:00Z'::timestamptz)
 ) then raise exception 'current_terms_acceptance_required'; end if;
 insert into public.legal_acceptances(user_id,terms_version,privacy_version,adult_confirmed)
 values(new.id,v_terms,v_privacy,true);
 return new;
end; $function$
