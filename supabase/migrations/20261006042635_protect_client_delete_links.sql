-- A client record can be deleted only after its dependent records are removed.
-- NO ACTION checks also cover direct Data API deletes and concurrent inserts;
-- deleting a client must never detach statements, exports or portal membership.
alter table public.client_documents
 drop constraint client_documents_client_id_fkey,
 add constraint client_documents_client_id_fkey foreign key (client_id) references public.ca_clients(id) on delete no action;

alter table public.workspace_members
 drop constraint workspace_members_client_fk,
 add constraint workspace_members_client_fk foreign key (client_id) references public.ca_clients(id) on delete no action;

alter table public.exports
 drop constraint exports_client_id_fkey,
 add constraint exports_client_id_fkey foreign key (client_id) references public.ca_clients(id) on delete no action;

-- Retired request history stays protected too; this does not restore the feature.
alter table public.ca_document_requests
 drop constraint ca_document_requests_client_id_fkey,
 add constraint ca_document_requests_client_id_fkey foreign key (client_id) references public.ca_clients(id) on delete no action;
