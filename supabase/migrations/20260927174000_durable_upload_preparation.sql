-- Queue the durable job before transferring bytes. The claim function waits for
-- the exact storage object without consuming processing attempts.
alter table public.documents add column source_sha256 text check(source_sha256 ~ '^[a-f0-9]{64}$'),
 add column upload_expires_at timestamptz,
 add column upload_request_id uuid references public.ca_document_requests(id) on delete set null;

create function public.prepare_statement_upload(p_document_id uuid,p_workspace_id uuid,p_filename text,p_mime_type text,p_byte_size bigint,p_sha256 text,p_client_id uuid default null,p_request_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare d public.documents; j public.processing_jobs; w public.workspaces; token text; present boolean; canonical_mime text;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 if p_document_id is null or p_workspace_id is null then raise exception 'invalid_upload'; end if;
 if p_filename is null or length(p_filename) not between 1 and 240 or p_filename ~ '[[:cntrl:]/\\]' then raise exception 'invalid_filename'; end if;
 canonical_mime:=case lower(substring(p_filename from '[.]([^.]+)$')) when 'pdf' then 'application/pdf' when 'csv' then 'text/csv' when 'png' then 'image/png' when 'jpg' then 'image/jpeg' when 'jpeg' then 'image/jpeg' else null end;
 if canonical_mime is null or p_mime_type is distinct from canonical_mime or p_byte_size is null or p_byte_size not between 1 and 26214400 or p_sha256 is null or p_sha256 !~ '^[a-f0-9]{64}$' then raise exception 'invalid_upload'; end if;
 select * into w from workspaces where id=p_workspace_id;
 if w.id is null or not public.is_workspace_member(w.id) then raise exception 'workspace_access_denied'; end if;
 if w.workspace_type='personal' then
  if w.owner_id is distinct from auth.uid() or p_client_id is not null or p_request_id is not null then raise exception 'workspace_access_denied'; end if;
 elsif w.workspace_type='ca' then
  if p_client_id is null or not exists(select 1 from ca_clients where id=p_client_id and workspace_id=w.id and status='active') or not public.can_access_ca_client(p_client_id) then raise exception 'client_access_denied'; end if;
  if p_request_id is not null and not exists(select 1 from ca_document_requests where id=p_request_id and workspace_id=w.id and client_id=p_client_id and status in ('open','submitted')) then raise exception 'request_access_denied'; end if;
 else raise exception 'workspace_access_denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_document_id::text,1));
 select * into d from documents where id=p_document_id for update;
 if d.id is null then
  insert into documents(id,workspace_id,uploaded_by,storage_path,original_filename,mime_type,byte_size,status,source_sha256,upload_expires_at,upload_request_id)
  values(p_document_id,w.id,auth.uid(),w.id::text||'/'||p_document_id::text||'/'||regexp_replace(p_filename,'[^a-zA-Z0-9._-]','_','g'),p_filename,canonical_mime,p_byte_size,'uploaded',p_sha256,now()+interval '24 hours',p_request_id)
  returning * into d;
  if p_client_id is not null then perform public.assign_ca_document_client(d.id,p_client_id); end if;
  insert into processing_jobs(document_id,workspace_id,status,stage,idempotency_key,attempts,progress)
  values(d.id,w.id,'queued','awaiting_upload',d.id::text,0,0) returning * into j;
 else
  if d.uploaded_by is distinct from auth.uid() or d.workspace_id<>w.id or d.source_sha256 is distinct from p_sha256 or d.byte_size is distinct from p_byte_size or d.original_filename is distinct from p_filename or d.mime_type is distinct from canonical_mime or d.upload_request_id is distinct from p_request_id
  or (p_client_id is not null and not exists(select 1 from client_documents where document_id=d.id and client_id=p_client_id)) then raise exception 'upload_identity_mismatch'; end if;
  select * into j from processing_jobs where document_id=d.id order by created_at desc limit 1;
  if j.id is null then raise exception 'upload_job_missing'; end if;
 end if;
 select exists(select 1 from storage.objects where bucket_id='bank-statements' and name=d.storage_path) into present;
 if not present and (d.upload_expires_at<=now() or d.status<>'uploaded') then raise exception 'upload_session_expired'; end if;
 if j.status='queued' then
  token:=public.prepare_processing_dispatch(j.id);
  update private.processing_dispatch_tokens set expires_at=greatest(expires_at,d.upload_expires_at+interval '2 hours') where job_id=j.id;
 end if;
 return jsonb_build_object('documentId',d.id,'jobId',j.id,'storagePath',d.storage_path,'uploaded',present,'status',j.status,'dispatchToken',token);
end; $$;
revoke all on function public.prepare_statement_upload(uuid,uuid,text,text,bigint,text,uuid,uuid) from public,anon;
grant execute on function public.prepare_statement_upload(uuid,uuid,text,text,bigint,text,uuid,uuid) to authenticated;

create or replace function public.claim_processing_job(p_job_id uuid,p_worker_id text)
returns public.processing_jobs language plpgsql security definer set search_path=public as $$
declare j public.processing_jobs; d public.documents;
begin
 select * into j from processing_jobs where id=p_job_id for update skip locked;
 if not found then return null; end if;
 if j.status in ('completed','failed','awaiting_input','cancelled') then return j; end if;
 if not (j.status='queued' or (j.status='processing' and j.lease_until<now())) then return null; end if;
 select * into d from documents where id=j.document_id;
 if d.id is null then return null; end if;
 if d.source_sha256 is not null and not exists(select 1 from storage.objects where bucket_id='bank-statements' and name=d.storage_path) then
  if d.upload_expires_at<=now() then
   update processing_jobs set status='failed',stage='failed',error_code='upload_incomplete',error_message='The file transfer did not complete within 24 hours',worker_id=null,lease_until=null where id=j.id returning * into j;
   update documents set status='failed',error_code='upload_incomplete',error_message='Choose the source file again to start a new upload' where id=d.id;
   return j;
  end if;
  return null;
 end if;
 if coalesce(j.attempts,0)>=5 then
  update processing_jobs set status='failed',stage='failed',progress=100,error_code='max_processing_attempts',error_message='Processing retry limit reached',lease_until=null,worker_id=null,
   input_secret_ciphertext=null,input_secret_nonce=null,input_secret_expires_at=null where id=j.id returning * into j;
  update documents set status='failed',error_code='max_processing_attempts',error_message='Processing retry limit reached' where id=j.document_id;
  return j;
 end if;
 update documents set status='processing' where id=d.id;
 if d.upload_request_id is not null then
  update ca_document_requests set status='submitted' where id=d.upload_request_id and workspace_id=d.workspace_id and status='open';
 end if;
 update processing_jobs set status='processing',stage='worker_claimed',progress=greatest(coalesce(progress,0),5),attempts=coalesce(attempts,0)+1,
  worker_id=p_worker_id,lease_until=now()+interval '18 minutes',started_at=coalesce(started_at,now()),updated_at=now()
 where id=j.id returning * into j;
 return j;
end; $$;
revoke all on function public.claim_processing_job(uuid,text) from public,anon,authenticated;
grant execute on function public.claim_processing_job(uuid,text) to service_role;


-- All new uploads go through the validated, idempotent preparation RPC.
revoke insert on public.documents,public.processing_jobs from authenticated,anon;
revoke update(status) on public.documents from authenticated;
