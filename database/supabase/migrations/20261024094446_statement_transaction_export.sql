-- A single snapshot of one visible statement, with caller RLS and plan access.
create function public.export_statement_transaction_snapshot(p_document_id uuid,p_feature text)
returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare v_workspace uuid; result jsonb;
begin
 select workspace_id into v_workspace from public.documents where id=p_document_id and status='completed';
 if auth.uid() is null or v_workspace is null or p_feature is null or p_feature not in ('csv_export','xlsx_export','json_export')
    or public.has_plan_feature(auth.uid(),v_workspace,p_feature) is distinct from true then
  raise exception 'export_access_denied';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'statement_sequence',t.statement_sequence,'transaction_date',t.transaction_date,
  'transaction_time',t.transaction_time,'transaction_label',t.transaction_label,
  'merchant_raw',t.merchant_raw,'amount',t.amount::text,'transaction_type',t.transaction_type
 ) order by t.transaction_date desc,t.statement_sequence desc nulls last,t.id),'[]'::jsonb) into result
 from (select * from public.transactions where document_id=p_document_id and workspace_id=v_workspace
       order by transaction_date desc,statement_sequence desc nulls last,id limit 25001) t;
 if jsonb_array_length(result)>25000 then raise exception 'export_row_limit'; end if;
 return result;
end; $$;
revoke all on function public.export_statement_transaction_snapshot(uuid,text) from public,anon;
grant execute on function public.export_statement_transaction_snapshot(uuid,text) to authenticated;
