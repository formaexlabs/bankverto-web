-- Enforce CA ledger mapping inside the database. Prior splits are unchanged.
CREATE OR REPLACE FUNCTION public.set_transaction_allocations(p_transaction uuid, p_allocations jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t public.transactions%rowtype;v_total numeric;v_part jsonb;v_position integer:=0;
begin
 select * into t from public.transactions where id=p_transaction;
 if t.id is null or not public.can_manage_financial_workspace(t.workspace_id) then raise exception 'transaction_access_denied'; end if;
 perform public.assert_financial_document_unlocked(t.document_id,t.transaction_date);
 if p_allocations is null or jsonb_typeof(p_allocations)<>'array' or jsonb_array_length(p_allocations)>30 or jsonb_array_length(p_allocations)=1 then raise exception 'invalid_allocations'; end if;
 -- Direct PostgREST calls must not access paid accounting functionality.
 if exists (select 1 from jsonb_array_elements(p_allocations) allocation
    where nullif(btrim(allocation->>'ledger_account'),'') is not null) then
  if not exists (select 1 from public.workspaces w
      where w.id=t.workspace_id and w.workspace_type='ca' and w.deleted_at is null)
     or not public.has_plan_feature(auth.uid(),t.workspace_id,'ledger_mapping') then
    raise exception 'ledger_mapping_plan_required' using errcode='42501';
  end if;
 end if;
 v_total:=0;
 for v_part in select value from jsonb_array_elements(p_allocations) loop
  if jsonb_typeof(v_part)<>'object' or length(trim(coalesce(v_part->>'label',''))) not between 1 and 160 or coalesce(v_part->>'amount','') !~ '^[0-9]{1,15}(\.[0-9]{1,4})?$' or (v_part->>'amount')::numeric<=0 or (v_part->>'ledger_account' is not null and length(trim(v_part->>'ledger_account')) not between 1 and 160) then raise exception 'invalid_allocations'; end if;
  v_total:=v_total+(v_part->>'amount')::numeric;
 end loop;
 if jsonb_array_length(p_allocations)>0 and v_total<>t.amount then raise exception 'allocation_total_mismatch'; end if;
 delete from public.transaction_allocations where transaction_id=t.id;
 for v_part in select value from jsonb_array_elements(p_allocations) loop
  v_position:=v_position+1;
  insert into public.transaction_allocations(transaction_id,workspace_id,position,label,amount,ledger_account,created_by) values(t.id,t.workspace_id,v_position,trim(v_part->>'label'),(v_part->>'amount')::numeric,nullif(trim(v_part->>'ledger_account'),''),auth.uid());
 end loop;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata) values(t.workspace_id,auth.uid(),'transaction.allocations_saved','transaction',t.id,jsonb_build_object('count',v_position));
end; $function$

