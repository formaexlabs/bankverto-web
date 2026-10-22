create table public.legal_acceptances(
 user_id uuid not null references auth.users(id) on delete cascade,
 terms_version text not null,
 accepted_at timestamptz not null default now(),
 primary key(user_id,terms_version)
);
alter table public.legal_acceptances enable row level security;
revoke all on public.legal_acceptances from anon,authenticated;
grant select on public.legal_acceptances to authenticated;
grant all on public.legal_acceptances to service_role;
create policy legal_acceptance_self on public.legal_acceptances for select to authenticated using(user_id=auth.uid());
create function public.record_signup_consent() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if coalesce(new.raw_user_meta_data->>'terms_accepted','false')<>'true' or new.raw_user_meta_data->>'terms_version' is distinct from '2026-09-27' then
  raise exception 'terms_acceptance_required';
 end if;
 insert into public.legal_acceptances(user_id,terms_version) values(new.id,'2026-09-27');
 return new;
end; $$;
revoke all on function public.record_signup_consent() from public,anon,authenticated;
create trigger record_signup_consent after insert on auth.users for each row execute function public.record_signup_consent();
