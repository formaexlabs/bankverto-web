-- Cover foreign keys used by client/export deletion and invoice matching.
-- Bound locking so a busy production database fails safely instead of waiting.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
CREATE INDEX IF NOT EXISTS ca_invoice_matches_invoice_workspace_idx ON public.ca_invoice_matches (invoice_id, workspace_id);
CREATE INDEX IF NOT EXISTS ca_invoices_client_id_idx ON public.ca_invoices (client_id);
CREATE INDEX IF NOT EXISTS export_schedules_client_id_idx ON public.export_schedules (client_id);
CREATE INDEX IF NOT EXISTS export_schedules_last_export_id_idx ON public.export_schedules (last_export_id);
CREATE INDEX IF NOT EXISTS export_schedules_pending_export_id_idx ON public.export_schedules (pending_export_id);
