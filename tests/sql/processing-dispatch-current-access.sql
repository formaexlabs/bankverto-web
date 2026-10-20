-- Isolated TEST project only. Fixtures, subscriptions and tokens all roll back.
begin;
do $acceptance$
declare
 v_owner uuid:=gen_random_uuid(); v_uploader uuid:=gen_random_uuid(); v_manager uuid:=gen_random_uuid(); v_outsider uuid:=gen_random_uuid();
 v_practice uuid:=gen_random_uuid(); v_client uuid:=gen_random_uuid(); v_other_client uuid:=gen_random_uuid();
 v_document uuid:=gen_random_uuid(); v_job uuid:=gen_random_uuid(); v_subscription uuid:=gen_random_uuid();
 v_personal uuid; v_personal_document uuid:=gen_random_uuid(); v_personal_job uuid:=gen_random_uuid();
 v_plan uuid; v_token text; v_value text;
begin
 perform set_config('request.jwt.claim.sub','',true);
 insert into auth.users(id,email,raw_user_meta_data) select id,id::text||'@security-fixture.invalid',
  '{"terms_accepted":true,"adult_confirmed":true,"terms_version":"2026-10-15","privacy_version":"2026-10-15"}'::jsonb
  from unnest(array[v_owner,v_uploader,v_manager,v_outsider]) as ids(id);
 select w.id into strict v_personal from public.workspaces w where w.owner_id=v_owner and w.workspace_type='personal';
 select p.id into strict v_plan from public.billing_plans p where p.code='ca_practice' and p.active;
 insert into public.workspaces(id,name,owner_id,workspace_type) values(v_practice,'Synthetic dispatch security',v_owner,'ca');
 insert into public.subscriptions(id,user_id,workspace_id,plan_id,billing_interval,status,current_period_end)
  values(v_subscription,v_owner,v_practice,v_plan,'monthly','active',now()+interval '1 day');
 insert into public.ca_clients(id,workspace_id,name) values(v_client,v_practice,'Synthetic client'),(v_other_client,v_practice,'Synthetic second client');
 insert into public.workspace_members(workspace_id,user_id,role,client_id)
  values(v_practice,v_uploader,'user',v_client),(v_practice,v_manager,'admin',null);
 insert into public.documents(id,workspace_id,uploaded_by,storage_path,original_filename,mime_type,byte_size,status)
  values(v_document,v_practice,v_uploader,v_practice::text||'/'||v_document::text||'/fixture.csv','synthetic-security.csv','text/csv',100,'failed'),
        (v_personal_document,v_personal,v_owner,v_personal::text||'/'||v_personal_document::text||'/fixture.csv','synthetic-personal-security.csv','text/csv',100,'failed');
 insert into public.client_documents(document_id,client_id) values(v_document,v_client);
 insert into public.processing_jobs(id,workspace_id,document_id,status,idempotency_key)
  values(v_job,v_practice,v_document,'failed',v_job::text),(v_personal_job,v_personal,v_personal_document,'failed',v_personal_job::text);
 perform set_config('request.jwt.claim.role','authenticated',true);
 perform set_config('request.jwt.claim.sub',v_uploader::text,true);
 set local role authenticated;
 v_token:=public.prepare_processing_dispatch(v_job);
 if length(v_token)<>64 then raise exception 'uploader_token_missing'; end if;
 reset role;
 perform set_config('request.jwt.claim.sub',v_manager::text,true);
 set local role authenticated;
 v_value:=public.prepare_processing_dispatch(v_job);
 if v_value is distinct from v_token then raise exception 'manager_access_or_idempotency_failed'; end if;
 reset role;
 perform set_config('request.jwt.claim.sub',v_owner::text,true);
 set local role authenticated;
 v_value:=public.prepare_processing_dispatch(v_personal_job);
 if length(v_value)<>64 then raise exception 'personal_owner_token_missing'; end if;
 reset role;
 update public.subscriptions set status='cancelled' where id=v_subscription;
 perform set_config('request.jwt.claim.sub',v_uploader::text,true);
 set local role authenticated;
 begin
  perform public.prepare_processing_dispatch(v_job);
  raise exception 'downgraded_uploader_accepted';
 exception when insufficient_privilege then
  if sqlerrm<>'processing_access_denied' then raise; end if;
 end;
 reset role;
 perform set_config('request.jwt.claim.sub',v_manager::text,true);
 set local role authenticated;
 begin
  perform public.prepare_processing_dispatch(v_job);
  raise exception 'downgraded_manager_accepted';
 exception when insufficient_privilege then
  if sqlerrm<>'processing_access_denied' then raise; end if;
 end;
 reset role;
 perform set_config('request.jwt.claim.sub',v_owner::text,true);
 set local role authenticated;
 v_value:=public.prepare_processing_dispatch(v_job);
 if v_value is distinct from v_token then raise exception 'downgraded_ca_owner_denied'; end if;
 reset role;
 update public.subscriptions set status='active' where id=v_subscription;
 update public.workspace_members set client_id=v_other_client where workspace_id=v_practice and user_id=v_uploader;
 perform set_config('request.jwt.claim.sub',v_uploader::text,true);
 set local role authenticated;
 begin
  perform public.prepare_processing_dispatch(v_job);
  raise exception 'reassigned_uploader_accepted';
 exception when insufficient_privilege then
  if sqlerrm<>'processing_access_denied' then raise; end if;
 end;
 reset role;
 perform set_config('request.jwt.claim.sub',v_outsider::text,true);
 set local role authenticated;
 begin
  perform public.prepare_processing_dispatch(v_job);
  raise exception 'foreign_user_accepted';
 exception when insufficient_privilege then
  if sqlerrm<>'processing_access_denied' then raise; end if;
 end;
 reset role;
 if has_function_privilege('anon','public.prepare_processing_dispatch(uuid)','EXECUTE') then raise exception 'anonymous_dispatch_grant'; end if;
 if has_column_privilege('authenticated','public.workspace_members','client_id','UPDATE') then raise exception 'direct_member_update_grant'; end if;
end;
$acceptance$;
rollback;
select 'PASS: real test-project authenticated owner/uploader/manager, downgrade/reassignment/foreign denial, no anonymous grant; fixtures rolled back' as result;
