-- One MVCC snapshot prevents omissions/duplicates while a document is reprocessed.
-- Security invoker preserves client-document RLS for CA portal members.
create function public.export_transaction_snapshot(p_workspace_id uuid,p_feature text,p_from date default null,p_to date default null,p_client_id uuid default null)
returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare result jsonb;
begin
 if p_feature not in ('csv_export','xlsx_export','json_export') or not public.has_plan_feature(auth.uid(),p_workspace_id,p_feature) then raise exception 'export_access_denied'; end if;
 if p_from>p_to then raise exception 'invalid_date_range'; end if;
 select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('amount',t.amount::text,'running_balance',t.running_balance::text,'category_name',c.name,'ledger_account',l.ledger_account,'tax_code',l.tax_code) order by t.transaction_date desc,t.statement_sequence desc nulls last,t.id),'[]'::jsonb) into result
 from (select * from transactions t where workspace_id=p_workspace_id and (p_from is null or transaction_date>=p_from) and (p_to is null or transaction_date<=p_to)
  and (p_client_id is null or exists(select 1 from client_documents d join ca_clients cl on cl.id=d.client_id where d.document_id=t.document_id and cl.id=p_client_id and cl.workspace_id=p_workspace_id))
  order by transaction_date desc,statement_sequence desc nulls last,id limit 25001) t
 left join categories c on c.id=t.category_id
 left join ca_ledger_mappings l on l.workspace_id=t.workspace_id and l.category_id=t.category_id;
 if jsonb_array_length(result)>25000 then raise exception 'export_row_limit'; end if;
 return result;
end; $$;
revoke all on function public.export_transaction_snapshot(uuid,text,date,date,uuid) from public,anon;
grant execute on function public.export_transaction_snapshot(uuid,text,date,date,uuid) to authenticated;
