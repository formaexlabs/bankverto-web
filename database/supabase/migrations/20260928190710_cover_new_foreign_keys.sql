-- Cover newly introduced foreign keys used by delete/update checks and scoped lookups.
create index if not exists documents_upload_request_id_idx
 on public.documents(upload_request_id) where upload_request_id is not null;
create index if not exists exports_client_id_idx
 on public.exports(client_id) where client_id is not null;
create index if not exists financial_accounts_created_by_idx
 on public.financial_accounts(created_by);
create index if not exists personal_budgets_category_id_idx
 on public.personal_budgets(category_id) where category_id is not null;
create index if not exists personal_budgets_created_by_idx
 on public.personal_budgets(created_by);
