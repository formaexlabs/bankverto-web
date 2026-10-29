-- Support-only copies. This consent never admits a document to a training or
-- certification corpus. Worker-only cleanup deletes copies after 14 days.
create table public.format_support_uploads(
 id uuid primary key,
 user_id uuid references auth.users(id) on delete set null,
 document_id uuid references public.documents(id) on delete set null,
 original_filename text not null check(length(original_filename) between 1 and 240),
 mime_type text not null,
 byte_size bigint not null check(byte_size between 1 and 26214400),
 source_sha256 text not null check(source_sha256 ~ '^[a-f0-9]{64}$'),
 storage_path text not null unique,
 notice_version text not null check(notice_version='2026-10-29-format-support-1'),
 consented_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '14 days',
 upload_token_until timestamptz not null default now()+interval '125 minutes',
 status text not null default 'pending' check(status in('pending','uploaded','withdrawn')),
 support_request_id uuid references public.support_requests(id) on delete set null,
 source_deleted_at timestamptz
);
create function public.withdraw_orphaned_format_support() returns trigger language plpgsql set search_path=public as $$
begin
 if new.user_id is null or new.document_id is null then new.status:='withdrawn';end if;
 return new;
end;$$;
revoke all on function public.withdraw_orphaned_format_support() from public,anon,authenticated;
create trigger format_support_orphan_withdraw before update of user_id,document_id on public.format_support_uploads for each row execute function public.withdraw_orphaned_format_support();
create index format_support_uploads_user_idx on public.format_support_uploads(user_id,consented_at);
create index format_support_uploads_document_idx on public.format_support_uploads(document_id);
create index format_support_uploads_request_idx on public.format_support_uploads(support_request_id);
create index format_support_uploads_cleanup_idx on public.format_support_uploads(expires_at) where source_deleted_at is null;
alter table public.format_support_uploads enable row level security;
revoke all on public.format_support_uploads from public,anon,authenticated;
grant select on public.format_support_uploads to authenticated;
grant all on public.format_support_uploads to service_role;
create policy format_support_receipt_read on public.format_support_uploads for select to authenticated
 using(public.is_admin() or (user_id=(select auth.uid()) and exists(select 1 from public.documents d where d.id=document_id and (public.can_manage_financial_workspace(d.workspace_id) or (d.uploaded_by=(select auth.uid()) and public.can_access_ca_document(d.id))))));
comment on table public.format_support_uploads is 'Explicit support-only consent receipts. No training/corpus permission. Copies expire after 14 days; scoped RPCs control preparation, completion and withdrawal.';

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('format-support','format-support',false,26214400,array['application/pdf','text/csv','image/png','image/jpeg','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/x-ofx','application/x-qfx','application/xml','application/x-mt940'])
 on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy format_support_insert on storage.objects for insert to authenticated with check(
 bucket_id='format-support' and exists(select 1 from public.format_support_uploads f where f.storage_path=name and f.user_id=(select auth.uid()) and f.status='pending' and f.expires_at>now() and f.source_deleted_at is null));
create policy format_support_read on storage.objects for select to authenticated using(
 bucket_id='format-support' and exists(select 1 from public.format_support_uploads f where f.storage_path=name and (f.user_id=(select auth.uid()) or public.is_admin()) and f.status='uploaded' and f.expires_at>now() and f.source_deleted_at is null));

create function public.prepare_format_support_upload(p_id uuid,p_document uuid,p_filename text,p_mime text,p_bytes bigint,p_sha256 text,p_consented boolean,p_notice text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();d public.documents%rowtype;f public.format_support_uploads%rowtype;v_extension text;
begin
 if v_user is null then raise exception 'authentication_required';end if;
 if p_consented is distinct from true or p_notice is distinct from '2026-10-29-format-support-1' then raise exception 'format_support_consent_required';end if;
 select * into d from public.documents where id=p_document;
 if d.id is null or not (public.can_manage_financial_workspace(d.workspace_id) or (d.uploaded_by=v_user and public.can_access_ca_document(d.id))) then raise exception 'format_support_access_denied';end if;
 if d.status::text<>'failed' then raise exception 'failed_statement_required';end if;
 v_extension:=lower(substring(p_filename from '\.([A-Za-z0-9]+)$'));
 if p_id is null or p_filename is null or length(p_filename) not between 1 and 240 or p_bytes is null or p_bytes not between 1 and 26214400 or p_sha256 is null or p_sha256 !~ '^[a-f0-9]{64}$'
 or p_mime is distinct from (case v_extension when 'pdf' then 'application/pdf' when 'csv' then 'text/csv' when 'png' then 'image/png' when 'jpg' then 'image/jpeg' when 'jpeg' then 'image/jpeg' when 'xls' then 'application/vnd.ms-excel' when 'xlsx' then 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' when 'ofx' then 'application/x-ofx' when 'qfx' then 'application/x-qfx' when 'xml' then 'application/xml' when 'mt940' then 'application/x-mt940' when 'sta' then 'application/x-mt940' else null end)
 or v_extension is null or v_extension not in('pdf','csv','png','jpg','jpeg','xls','xlsx','ofx','qfx','xml','mt940','sta') then raise exception 'invalid_format_support_file';end if;
 perform pg_advisory_xact_lock(hashtextextended(v_user::text,1987));
 select * into f from public.format_support_uploads where id=p_id;
 if f.id is not null then
  if f.user_id<>v_user or f.document_id<>p_document or f.source_sha256<>p_sha256 or f.byte_size<>p_bytes or f.mime_type<>p_mime or f.original_filename<>p_filename or f.status='withdrawn' or f.expires_at<=now() then raise exception 'format_support_identity_mismatch';end if;
 else
  if (select count(*) from public.format_support_uploads where user_id=v_user and source_deleted_at is null)>=3 then raise exception 'format_support_limit';end if;
  insert into public.format_support_uploads(id,user_id,document_id,original_filename,mime_type,byte_size,source_sha256,storage_path,notice_version)
   values(p_id,v_user,p_document,p_filename,p_mime,p_bytes,p_sha256,v_user::text||'/'||p_id::text||'/source.'||v_extension,p_notice) returning * into f;
 end if;
 if f.status='pending' then update public.format_support_uploads set upload_token_until=now()+interval '125 minutes' where id=f.id;end if;
 return jsonb_build_object('id',f.id,'storagePath',f.storage_path,'uploaded',f.status='uploaded','requestId',f.support_request_id);
end;$$;

create function public.finish_format_support_upload(p_id uuid) returns uuid
language plpgsql security definer set search_path=public as $$
declare f public.format_support_uploads%rowtype;d public.documents%rowtype;v_ticket uuid;v_bytes bigint;v_mime text;
begin
 select * into f from public.format_support_uploads where id=p_id and user_id=(select auth.uid()) for update;
 if f.id is null then raise exception 'format_support_access_denied';end if;
 select * into d from public.documents where id=f.document_id;
 if d.id is null or not(public.can_manage_financial_workspace(d.workspace_id) or (d.uploaded_by=auth.uid() and public.can_access_ca_document(d.id))) then raise exception 'format_support_access_denied';end if;
 if f.status='withdrawn' or f.expires_at<=now() or f.source_deleted_at is not null then raise exception 'format_support_expired';end if;
 if f.status='uploaded' and f.support_request_id is not null then return f.support_request_id;end if;
 select (metadata->>'size')::bigint,metadata->>'mimetype' into v_bytes,v_mime from storage.objects where bucket_id='format-support' and name=f.storage_path;
 if v_bytes is distinct from f.byte_size or v_mime is distinct from f.mime_type then raise exception 'format_support_transfer_incomplete';end if;
 insert into public.support_requests(user_id,kind,message,status)
 values(f.user_id,'support','Format support for statement '||f.document_id::text||'. A source copy was explicitly shared for format troubleshooting under '||f.notice_version||'. This is not training or corpus consent.','open') returning id into v_ticket;
 update public.format_support_uploads set status='uploaded',support_request_id=v_ticket where id=f.id;
 return v_ticket;
end;$$;

create function public.withdraw_format_support_upload(p_id uuid) returns boolean
language plpgsql security definer set search_path=public as $$
begin
 update public.format_support_uploads set status='withdrawn' where id=p_id and user_id=(select auth.uid());
 return found;
end;$$;
revoke all on function public.prepare_format_support_upload(uuid,uuid,text,text,bigint,text,boolean,text),public.finish_format_support_upload(uuid),public.withdraw_format_support_upload(uuid) from public,anon;
grant execute on function public.prepare_format_support_upload(uuid,uuid,text,text,bigint,text,boolean,text),public.finish_format_support_upload(uuid),public.withdraw_format_support_upload(uuid) to authenticated;

create function public.pending_format_support_cleanup() returns table(id uuid,storage_path text)
language sql security definer set search_path=public as $$
 select f.id,f.storage_path from public.format_support_uploads f where f.source_deleted_at is null and f.upload_token_until<=now() and (f.status='withdrawn' or f.expires_at<=now()) order by f.expires_at limit 20;
$$;
create function public.complete_format_support_cleanup(p_id uuid) returns boolean
language plpgsql security definer set search_path=public as $$
begin
 update public.format_support_uploads f set source_deleted_at=now(),original_filename='Source copy removed',source_sha256=repeat('0',64),storage_path='removed/'||f.id::text where f.id=p_id and f.upload_token_until<=now() and (f.status='withdrawn' or f.expires_at<=now()) and not exists(select 1 from storage.objects o where o.bucket_id='format-support' and o.name=f.storage_path);
 return found;
end;$$;
revoke all on function public.pending_format_support_cleanup(),public.complete_format_support_cleanup(uuid) from public,anon,authenticated;
grant execute on function public.pending_format_support_cleanup(),public.complete_format_support_cleanup(uuid) to service_role;
