-- Extend the established upload contract without replacing its access, consent,
-- identity, quota or dispatch logic. Fail closed if that contract has changed.
do $migration$
declare
  definition text;
  previous_case constant text := $case$when 'jpeg' then 'image/jpeg' else null end$case$;
  native_case constant text := $case$when 'jpeg' then 'image/jpeg'
    when 'ofx' then 'application/x-ofx'
    when 'qfx' then 'application/x-qfx'
    when 'xml' then 'application/xml'
    when 'mt940' then 'application/x-mt940'
    when 'sta' then 'application/x-mt940'
    when 'xlsx' then 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    when 'xls' then 'application/vnd.ms-excel' else null end$case$;
begin
  definition := pg_get_functiondef('public.prepare_statement_upload(uuid,uuid,text,text,bigint,text,uuid,uuid)'::regprocedure);
  if position(previous_case in definition)=0 or position('canonical_mime:=case' in definition)=0 then
    raise exception 'unexpected_upload_contract';
  end if;
  execute replace(definition,previous_case,native_case);
end;
$migration$;

-- Existing MIME types and limits remain intact. This private bucket continues
-- to use its established workspace/object ownership policies.
update storage.buckets
set allowed_mime_types = case when allowed_mime_types is null then null else
  array(select distinct mime from unnest(allowed_mime_types || array[
    'application/x-ofx','application/x-qfx','application/xml','application/x-mt940',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel'
  ]) mime order by mime) end
where id='bank-statements' and public=false;
