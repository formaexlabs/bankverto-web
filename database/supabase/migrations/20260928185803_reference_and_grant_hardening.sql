-- RLS does not apply to TRUNCATE. Public API roles have no maintenance duties.
do $$ declare t record; begin
 for t in select tablename from pg_tables where schemaname='public' loop
  execute format('revoke truncate,references,trigger on table public.%I from anon,authenticated',t.tablename);
 end loop;
end $$;
revoke insert,update,delete on public.profiles,public.workspaces from anon,authenticated;
revoke update on public.workspace_members from authenticated;
grant update(client_id) on public.workspace_members to authenticated;

create function public.validate_merchant_memory_scope() returns trigger
language plpgsql set search_path=public as $$
begin
 if tg_op='UPDATE' and new.workspace_id is distinct from old.workspace_id then raise exception 'immutable_memory_workspace'; end if;
 if new.category_id is not null and not exists(select 1 from categories c where c.id=new.category_id and (c.workspace_id is null or c.workspace_id=new.workspace_id)) then raise exception 'category_workspace_mismatch'; end if;
 if nullif(trim(new.canonical_name),'') is null or length(new.canonical_name)>300 or length(new.merchant_key)>4000 then raise exception 'invalid_merchant_memory'; end if;
 return new;
end; $$;
create trigger merchant_memory_scope before insert or update on public.merchant_memory for each row execute function public.validate_merchant_memory_scope();
