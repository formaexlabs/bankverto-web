create table public.support_requests(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('support','access','correction','deletion','objection','billing')),
 message text not null check(length(message) between 10 and 4000),status text not null default 'open' check(status in ('open','in_progress','resolved')),
 response text check(length(response)<=4000),created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.support_requests enable row level security;
grant select,insert on public.support_requests to authenticated;
grant update(status,response,updated_at) on public.support_requests to authenticated;
create policy support_read on public.support_requests for select to authenticated using(user_id=auth.uid() or public.is_admin());
create policy support_create on public.support_requests for insert to authenticated with check(user_id=auth.uid() and status='open' and response is null);
create policy support_manage on public.support_requests for update to authenticated using(public.is_admin()) with check(public.is_admin());
create index support_requests_user on public.support_requests(user_id,created_at desc);
