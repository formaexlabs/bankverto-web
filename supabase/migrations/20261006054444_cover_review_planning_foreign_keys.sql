-- Cover review/planning workflow foreign keys used by joins and cascading deletes.

create index if not exists document_review_signoffs_reopened_by_idx
  on public.document_review_signoffs(reopened_by);
create index if not exists document_review_signoffs_signed_by_idx
  on public.document_review_signoffs(signed_by);
create index if not exists document_review_signoffs_workspace_id_idx
  on public.document_review_signoffs(workspace_id);

create index if not exists personal_planning_records_created_by_idx
  on public.personal_planning_records(created_by);

create index if not exists review_periods_client_id_idx
  on public.review_periods(client_id);
create index if not exists review_periods_financial_account_id_idx
  on public.review_periods(financial_account_id);
create index if not exists review_periods_reopened_by_idx
  on public.review_periods(reopened_by);
create index if not exists review_periods_signed_by_idx
  on public.review_periods(signed_by);

create index if not exists transaction_allocations_created_by_idx
  on public.transaction_allocations(created_by);

create index if not exists transaction_links_created_by_idx
  on public.transaction_links(created_by);
create index if not exists transaction_links_workspace_id_idx
  on public.transaction_links(workspace_id);
