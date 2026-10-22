-- Tenant references must agree even when a client calls PostgREST directly.
create function public.validate_ca_record_scope() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if not exists(select 1 from workspaces where id=new.workspace_id and workspace_type='ca') then raise exception 'ca_workspace_required'; end if;
 if tg_op='UPDATE' and new.workspace_id is distinct from old.workspace_id then raise exception 'immutable_workspace'; end if;
 if tg_table_name in ('ca_rules','ca_ledger_mappings') then
  if new.category_id is not null and not exists(select 1 from categories c where c.id=new.category_id and (c.workspace_id is null or c.workspace_id=new.workspace_id)) then raise exception 'category_workspace_mismatch'; end if;
 elsif tg_table_name='ca_reconciliation_items' then
  if not exists(select 1 from transactions t where t.id=new.transaction_id and t.workspace_id=new.workspace_id) then raise exception 'transaction_workspace_mismatch'; end if;
 elsif tg_table_name='ca_document_requests' then
  if not exists(select 1 from ca_clients c where c.id=new.client_id and c.workspace_id=new.workspace_id) then raise exception 'client_workspace_mismatch'; end if;
  if tg_op='UPDATE' and auth.role()='authenticated' and not public.is_ca_workspace_manager(new.workspace_id) then
   if old.status not in ('open','submitted') or new.status<>'submitted' or (to_jsonb(new)-'status') is distinct from (to_jsonb(old)-'status') then raise exception 'invalid_client_request_update'; end if;
  end if;
 end if;
 return new;
end; $$;
create trigger ca_rules_scope before insert or update on public.ca_rules for each row execute function public.validate_ca_record_scope();
create trigger ca_ledger_scope before insert or update on public.ca_ledger_mappings for each row execute function public.validate_ca_record_scope();
create trigger ca_reconciliation_scope before insert or update on public.ca_reconciliation_items for each row execute function public.validate_ca_record_scope();
create trigger ca_requests_scope before insert or update on public.ca_document_requests for each row execute function public.validate_ca_record_scope();

create function public.enforce_workspace_rule_limit() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if length(trim(new.pattern))<3 or (nullif(trim(new.merchant_name),'') is null and new.category_id is null) then raise exception 'invalid_workspace_rule'; end if;
 if length(new.merchant_name)>200 then raise exception 'invalid_workspace_rule'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.workspace_id::text,0));
 if tg_op='INSERT' and (select count(*) from ca_rules where workspace_id=new.workspace_id)>=500 then raise exception 'workspace_rule_limit'; end if;
 return new;
end; $$;
create trigger ca_rules_capacity before insert or update on public.ca_rules for each row execute function public.enforce_workspace_rule_limit();

-- Legacy finalizers remain internal implementation details, not alternate public write paths.
revoke all on function public.finalize_document_processing(uuid,uuid,integer,jsonb) from public,anon,authenticated;
