-- Retain historical records while withdrawing the feature and client access.
revoke all on public.ca_document_requests,public.workspace_invites from anon,authenticated;
revoke update(status) on public.ca_document_requests from anon,authenticated;
do $$begin
 if to_regprocedure('public.accept_ca_invitation(text)') is not null then
  revoke execute on function public.accept_ca_invitation(text) from public,anon,authenticated;
 end if;
end$$;
update public.billing_plans set features=coalesce(features,'[]'::jsonb)-'document_requests';
update public.plan_feature_entitlements set enabled=false where feature_key='document_requests';

-- A crafted direct upload RPC cannot attach a new document to a retired request.
-- Existing document jobs can still finish normally.
create or replace function public.reject_retired_upload_request() returns trigger
language plpgsql set search_path=public as $$begin
 if new.upload_request_id is not null then raise exception 'document_requests_removed';end if;
 return new;
end$$;
revoke all on function public.reject_retired_upload_request() from public,anon,authenticated;
create trigger documents_reject_retired_request before insert on public.documents
for each row execute function public.reject_retired_upload_request();
