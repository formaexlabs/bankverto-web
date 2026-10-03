-- Production fix: the prior JSON object-length helper is unavailable on the deployed
-- Postgres surface. Validate an empty object by enumerating its keys instead.

create or replace function public.update_transaction_review(
  p_transaction_id uuid,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $function$
declare
  v_user uuid:=auth.uid();
  v_tx public.transactions%rowtype;
  v_workspace_type text;
  v_owner uuid;
  v_category uuid;
  v_merchant_name text;
  v_description text;
  v_review boolean;
  v_result jsonb;
begin
  if v_user is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if p_transaction_id is null
     or p_patch is null
     or jsonb_typeof(p_patch)<>'object'
     or not exists(select 1 from jsonb_object_keys(p_patch))
  then
    raise exception 'invalid_transaction_patch';
  end if;
  if exists(select 1 from jsonb_object_keys(p_patch) k where k not in ('merchant_name','description','category_id','review_required')) then
    raise exception 'invalid_transaction_patch';
  end if;

  select * into v_tx from public.transactions where id=p_transaction_id for update;
  if v_tx.id is null then raise exception 'transaction_not_found' using errcode='P0002'; end if;

  select workspace_type,owner_id into v_workspace_type,v_owner from public.workspaces where id=v_tx.workspace_id;
  if v_workspace_type='personal' then
    if v_owner is distinct from v_user and not public.is_admin() then raise exception 'transaction_access_denied' using errcode='42501'; end if;
  elsif v_workspace_type='ca' then
    if not public.is_ca_workspace_manager(v_tx.workspace_id) and not public.is_admin() then raise exception 'transaction_access_denied' using errcode='42501'; end if;
  else
    raise exception 'transaction_access_denied' using errcode='42501';
  end if;

  if p_patch ? 'merchant_name' then
    if jsonb_typeof(p_patch->'merchant_name')<>'string' then raise exception 'invalid_merchant_name'; end if;
    v_merchant_name:=trim(p_patch->>'merchant_name');
    if length(v_merchant_name) not between 1 and 300 then raise exception 'invalid_merchant_name'; end if;
  end if;

  if p_patch ? 'description' then
    if jsonb_typeof(p_patch->'description')<>'string' then raise exception 'invalid_description'; end if;
    v_description:=p_patch->>'description';
    if length(v_description)>2000 then raise exception 'invalid_description'; end if;
  end if;

  if p_patch ? 'review_required' then
    if jsonb_typeof(p_patch->'review_required')<>'boolean' then raise exception 'invalid_review_flag'; end if;
    v_review:=(p_patch->>'review_required')::boolean;
  end if;

  if p_patch ? 'category_id' then
    if jsonb_typeof(p_patch->'category_id')='null' then
      v_category:=null;
    elsif jsonb_typeof(p_patch->'category_id')='string'
      and (p_patch->>'category_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    then
      v_category:=(p_patch->>'category_id')::uuid;
      if not exists(select 1 from public.categories c where c.id=v_category and (c.workspace_id is null or c.workspace_id=v_tx.workspace_id)) then
        raise exception 'category_not_available';
      end if;
    else
      raise exception 'invalid_category';
    end if;
  end if;

  update public.transactions t
  set
    merchant_name=case when p_patch ? 'merchant_name' then v_merchant_name else t.merchant_name end,
    merchant_name_source=case when p_patch ? 'merchant_name' then 'manual' else t.merchant_name_source end,
    merchant_name_confidence=case when p_patch ? 'merchant_name' then 1 else t.merchant_name_confidence end,
    merchant_name_incomplete=case when p_patch ? 'merchant_name' then false else t.merchant_name_incomplete end,
    description=case when p_patch ? 'description' then v_description else t.description end,
    category_id=case when p_patch ? 'category_id' then v_category else t.category_id end,
    category_source=case when p_patch ? 'category_id' then 'manual' else t.category_source end,
    category_confidence=case when p_patch ? 'category_id' and v_category is not null then 1 when p_patch ? 'category_id' then null else t.category_confidence end,
    category_review_required=case when p_patch ? 'category_id' then v_category is null else t.category_review_required end,
    category_rationale=case when p_patch ? 'category_id' and v_category is not null then 'Confirmed manually in the transaction ledger' when p_patch ? 'category_id' then 'Category cleared manually' else t.category_rationale end,
    review_required=case when p_patch ? 'review_required' then v_review else t.review_required end
  where t.id=v_tx.id;

  select jsonb_build_object(
    'id',t.id,'merchant_raw',t.merchant_raw,'merchant_name',t.merchant_name,
    'merchant_name_source',t.merchant_name_source,'merchant_name_confidence',t.merchant_name_confidence,
    'merchant_name_incomplete',t.merchant_name_incomplete,'description',t.description,
    'category_id',t.category_id,'category_source',t.category_source,
    'category_confidence',t.category_confidence,'category_review_required',t.category_review_required,
    'category_rationale',t.category_rationale,'review_required',t.review_required
  ) into v_result
  from public.transactions t where t.id=v_tx.id;

  return v_result;
end;
$function$;

revoke all on function public.update_transaction_review(uuid,jsonb) from public,anon;
grant execute on function public.update_transaction_review(uuid,jsonb) to authenticated,service_role;
