-- Forward migration: public_merchant_registry (service-role reference table)
-- Note: For initial 169,976-row bulk loads, operators may load rows before
-- building secondary indexes to minimize WAL bloat; this migration defines the
-- canonical schema, RLS lockdown, indexes, and batched lookup RPC.

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

create table if not exists public.public_merchant_registry (
  id bigint generated always as identity primary key,
  alias_norm text not null,
  display_name text not null,
  match_mode text not null check (match_mode in ('exact', 'isin', 'token')),
  direction text not null default 'both' check (direction in ('dr', 'cr', 'both')),
  country_code text not null,
  region text not null,
  personal_category text not null,
  ca_category text not null,
  mcc_code text,
  source text not null,
  license text not null,
  confidence real not null,
  location_count integer not null default 1,
  raw_category text,
  is_active boolean not null default true
);

comment on table public.public_merchant_registry is
  'Intentionally service-only public merchant reference registry. Accessed via server/service-role lookup RPC only; no client table access or RLS policies.';

alter table public.public_merchant_registry enable row level security;

revoke all on table public.public_merchant_registry from public, anon, authenticated;
grant select, insert, update, delete on table public.public_merchant_registry to service_role;

create unique index if not exists idx_public_merchant_registry_key
  on public.public_merchant_registry (alias_norm, match_mode, direction, country_code);

create index if not exists idx_public_merchant_registry_alias_trgm
  on public.public_merchant_registry using gin (alias_norm extensions.gin_trgm_ops);

create or replace function public.lookup_public_merchants(
  p_aliases text[],
  p_isins text[],
  p_country text default 'IN'
)
returns table (
  alias_norm text,
  display_name text,
  match_mode text,
  direction text,
  country_code text,
  region text,
  personal_category text,
  ca_category text,
  mcc_code text,
  source text,
  confidence real,
  location_count integer,
  raw_category text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    r.alias_norm,
    r.display_name,
    r.match_mode,
    r.direction,
    r.country_code,
    r.region,
    r.personal_category,
    r.ca_category,
    r.mcc_code,
    r.source,
    r.confidence,
    r.location_count,
    r.raw_category
  from public.public_merchant_registry r
  where r.is_active = true
    and (
      (
        coalesce(array_length(p_isins, 1), 0) > 0
        and r.match_mode = 'isin'
        and r.alias_norm = any(p_isins)
      )
      or (
        coalesce(array_length(p_aliases, 1), 0) > 0
        and r.match_mode in ('exact', 'token')
        and r.alias_norm = any(p_aliases)
        and r.country_code in (upper(coalesce(nullif(trim(p_country), ''), 'IN')), 'GLOBAL')
      )
    )
  order by
    case when r.country_code = upper(coalesce(nullif(trim(p_country), ''), 'IN')) then 0 else 1 end,
    case r.source
      when 'curated_core' then 1
      when 'nse_equity' then 2
      when 'pointspick_mcc' then 3
      when 'overture_in' then 4
      when 'overture_global_brands' then 5
      else 9
    end,
    r.location_count desc,
    r.confidence desc;
$$;

revoke all on function public.lookup_public_merchants(text[], text[], text) from public, anon, authenticated;
grant execute on function public.lookup_public_merchants(text[], text[], text) to service_role;
