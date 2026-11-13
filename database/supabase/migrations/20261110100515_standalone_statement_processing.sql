create table public.bv_documents (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    object_key text generated always as (owner_id::text || '/' || id::text) stored unique,
    date_order text check (date_order in ('dmy', 'mdy')),
    decimal_mark text not null default '.' check (decimal_mark in ('.', ',')),
    allow_ai boolean not null default false,
    created_at timestamptz not null default now()
);

create table public.bv_jobs (
    document_id uuid primary key references public.bv_documents(id) on delete cascade,
    status text not null default 'queued'
        check (status in ('queued', 'running', 'verified', 'review', 'failed')),
    attempt smallint not null default 0 check (attempt between 0 and 3),
    available_at timestamptz not null default now(),
    lease_token uuid,
    lease_expires_at timestamptz,
    updated_at timestamptz not null default now(),
    error_code text,
    check ((status = 'running') = (lease_token is not null and lease_expires_at is not null))
);

create index bv_jobs_poll_idx on public.bv_jobs (status, available_at, lease_expires_at)
    where status in ('queued', 'running');

create table public.bv_results (
    document_id uuid primary key references public.bv_documents(id) on delete cascade,
    result jsonb not null check (jsonb_typeof(result) = 'object')
);

create table public.bv_transactions (
    document_id uuid not null references public.bv_documents(id) on delete cascade,
    row_number integer not null check (row_number > 0),
    source_page integer not null check (source_page > 0),
    transaction_date date not null,
    description text not null check (length(description) > 0),
    direction text not null check (direction in ('debit', 'credit')),
    amount numeric not null check (amount > 0 and amount = trunc(amount, 2)),
    running_balance numeric not null check (running_balance = trunc(running_balance, 2)),
    source jsonb not null check (jsonb_typeof(source) = 'object'),
    primary key (document_id, row_number)
);

alter table public.bv_documents enable row level security;
alter table public.bv_jobs enable row level security;
alter table public.bv_results enable row level security;
alter table public.bv_transactions enable row level security;

revoke all on public.bv_documents, public.bv_jobs, public.bv_results, public.bv_transactions
    from public, anon, authenticated;
grant select on public.bv_documents, public.bv_results, public.bv_transactions to authenticated;
grant insert (date_order, decimal_mark, allow_ai) on public.bv_documents to authenticated;
grant select (document_id, status, attempt, updated_at, error_code),
      insert (document_id) on public.bv_jobs to authenticated;
grant select, insert, update, delete on
    public.bv_documents, public.bv_jobs, public.bv_results, public.bv_transactions to service_role;

create policy bv_documents_read on public.bv_documents for select to authenticated
    using (
        owner_id = (select auth.uid())
        and (select auth.jwt() -> 'app_metadata' -> 'bankverto_ocr_preview') = 'true'::jsonb
    );
create policy bv_documents_create on public.bv_documents for insert to authenticated
    with check (
        owner_id = (select auth.uid())
        and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
        and (select auth.jwt() -> 'app_metadata' -> 'bankverto_ocr_preview') = 'true'::jsonb
    );
create policy bv_jobs_read on public.bv_jobs for select to authenticated
    using (exists (select 1 from public.bv_documents d where d.id = document_id and d.owner_id = (select auth.uid())));
create policy bv_results_read on public.bv_results for select to authenticated
    using (exists (select 1 from public.bv_documents d where d.id = document_id and d.owner_id = (select auth.uid())));
create policy bv_transactions_read on public.bv_transactions for select to authenticated
    using (exists (select 1 from public.bv_documents d where d.id = document_id and d.owner_id = (select auth.uid())));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bv-statement-inputs', 'bv-statement-inputs', false, 26214400, array['application/pdf', 'image/png', 'image/jpeg']);

create policy bv_storage_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'bv-statement-inputs' and exists (
        select 1 from public.bv_documents d where d.object_key = name and d.owner_id = (select auth.uid())
    ));
create policy bv_storage_read on storage.objects for select to authenticated
    using (bucket_id = 'bv-statement-inputs' and exists (
        select 1 from public.bv_documents d where d.object_key = name and d.owner_id = (select auth.uid())
    ));

create policy bv_jobs_enqueue on public.bv_jobs for insert to authenticated
    with check (exists (
        select 1 from public.bv_documents d join storage.objects o
            on o.bucket_id = 'bv-statement-inputs' and o.name = d.object_key
        where d.id = document_id and d.owner_id = (select auth.uid())
    ));

create function public.bv_enqueue(p_document uuid)
returns uuid language sql security invoker set search_path = '' as $$
    insert into public.bv_jobs (document_id) values (p_document)
    on conflict (document_id) do nothing;
    select j.document_id from public.bv_jobs j where j.document_id = p_document;
$$;
revoke all on function public.bv_enqueue(uuid) from public, anon, authenticated;
grant execute on function public.bv_enqueue(uuid) to authenticated;

create function public.bv_claim()
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare claimed jsonb;
begin
    if not pg_try_advisory_xact_lock(2548, 6511) then
        return null;
    end if;
    update public.bv_jobs
    set status = 'failed', lease_token = null, lease_expires_at = null,
        error_code = 'RETRY_LIMIT', updated_at = now()
    where status = 'running' and lease_expires_at <= now() and attempt >= 3;

    if (select count(*) from public.bv_jobs
        where status = 'running' and lease_expires_at > now()) >= 2 then
        return null;
    end if;

    with candidate as (
        select j.document_id from public.bv_jobs j
        where j.attempt < 3 and (
            (j.status = 'queued' and j.available_at <= now())
            or (j.status = 'running' and j.lease_expires_at <= now())
        )
        order by j.available_at, j.document_id
        for update skip locked limit 1
    ), lease as (
        update public.bv_jobs j
        set status = 'running', attempt = j.attempt + 1,
            lease_token = gen_random_uuid(), lease_expires_at = now() + interval '40 minutes',
            error_code = null, updated_at = now()
        from candidate c where c.document_id = j.document_id
        returning j.document_id, j.lease_token
    )
    select jsonb_build_object('document_id', l.document_id, 'lease', l.lease_token)
        into claimed from lease l;
    return claimed;
end;
$$;

create function public.bv_read_claim(p_document uuid, p_lease uuid)
returns jsonb language sql security invoker set search_path = '' as $$
    select jsonb_build_object(
        'object_key', d.object_key, 'date_order', d.date_order,
        'decimal_mark', d.decimal_mark, 'allow_ai', d.allow_ai, 'attempt', j.attempt
    )
    from public.bv_jobs j join public.bv_documents d on d.id = j.document_id
    where j.document_id = p_document and j.status = 'running'
      and j.lease_token = p_lease and j.lease_expires_at > now();
$$;

create function public.bv_retry(p_document uuid, p_lease uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
    update public.bv_jobs j
    set status = case when j.attempt < 3 then 'queued' else 'failed' end,
        available_at = now() + make_interval(secs => 60 * j.attempt),
        lease_token = null, lease_expires_at = null, updated_at = now(),
        error_code = case when j.attempt < 3 then 'WORKER_RETRY' else 'RETRY_LIMIT' end
    where j.document_id = p_document and j.status = 'running'
      and j.lease_token = p_lease and j.lease_expires_at > now();
    return found;
end;
$$;

create function public.bv_finish(p_document uuid, p_lease uuid, p_result jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
    outcome text := p_result ->> 'status';
    verified jsonb := coalesce(p_result -> 'verified_transactions', '[]'::jsonb);
begin
    if outcome is null or outcome not in ('verified', 'review', 'failed')
        or jsonb_typeof(verified) is distinct from 'array' then
        raise exception 'Invalid worker result';
    end if;
    if (outcome = 'verified') <> (jsonb_array_length(verified) > 0) then
        raise exception 'Invalid verified rows';
    end if;
    update public.bv_jobs j
    set status = outcome, lease_token = null, lease_expires_at = null, updated_at = now(),
        error_code = case when outcome = 'failed' then p_result ->> 'error' else null end
    where j.document_id = p_document and j.status = 'running'
      and j.lease_token = p_lease and j.lease_expires_at > now();
    if not found then
        return false;
    end if;

    insert into public.bv_results (document_id, result)
    values (p_document, p_result - 'verified_transactions');
    insert into public.bv_transactions (
        document_id, row_number, source_page, transaction_date, description,
        direction, amount, running_balance, source
    )
    select p_document, ordinal::integer, (row ->> 'page')::integer, (row ->> 'date')::date,
           row ->> 'description', row ->> 'direction', (row ->> 'amount')::numeric,
           (row ->> 'balance')::numeric, row -> 'source'
    from jsonb_array_elements(verified) with ordinality as t(row, ordinal);
    return true;
end;
$$;

revoke all on function public.bv_claim(), public.bv_read_claim(uuid, uuid), public.bv_retry(uuid, uuid),
    public.bv_finish(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.bv_claim(), public.bv_read_claim(uuid, uuid), public.bv_retry(uuid, uuid),
    public.bv_finish(uuid, uuid, jsonb) to service_role;
