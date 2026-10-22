create or replace function public.enforce_monthly_upload_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  month_start timestamptz := date_trunc('month', now());
  uploads integer;
begin
  if public.is_admin() then
    return new;
  end if;

  select count(*)::integer
    into uploads
    from public.documents d
   where d.uploaded_by = new.uploaded_by
     and d.created_at >= month_start
     and d.created_at < month_start + interval '1 month';

  if uploads >= 5 then
    raise exception 'monthly_upload_limit_reached';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_monthly_upload_limit on public.documents;
create trigger enforce_monthly_upload_limit
before insert on public.documents
for each row execute function public.enforce_monthly_upload_limit();
