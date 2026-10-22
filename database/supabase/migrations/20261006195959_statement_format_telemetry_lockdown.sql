-- Keep v16 format telemetry private and write-light.
drop index if exists public.statement_format_observations_format_idx;
drop index if exists public.statement_format_observations_status_idx;

drop policy if exists "deny_direct_statement_format_observations" on public.statement_format_observations;
create policy "deny_direct_statement_format_observations"
on public.statement_format_observations
as restrictive
for all
to public
using (false)
with check (false);

revoke all on public.statement_format_observations from public, anon, authenticated;
revoke all on public.statement_format_coverage from public, anon, authenticated;
