-- CA invoice register + exact single-transaction matching.
-- No AI, external accounting API or provider charges. Invoice fields are
-- manually transcribed; a suggested match is NOT verified until a manager
-- explicitly approves it. Amount/currency/client/rail direction are enforced
-- again transactionally at confirmation time.
CREATE TABLE IF NOT EXISTS public.ca_invoices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 client_id uuid NOT NULL REFERENCES public.ca_clients(id) ON DELETE CASCADE,
 invoice_number text NOT NULL CHECK (length(btrim(invoice_number)) BETWEEN 1 AND 100),
 counterparty text NOT NULL CHECK (length(btrim(counterparty)) BETWEEN 1 AND 180),
 invoice_date date NOT NULL,
 due_date date,
 amount numeric(24,4) NOT NULL CHECK (amount > 0),
 currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
 direction text NOT NULL CHECK (direction IN ('receivable','payable')),
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT ca_invoice_date_order CHECK (due_date IS NULL OR due_date >= invoice_date),
 CONSTRAINT ca_invoice_one_number UNIQUE (workspace_id,client_id,invoice_number,direction),
 CONSTRAINT ca_invoice_identity UNIQUE (id,workspace_id)
);
CREATE INDEX IF NOT EXISTS ca_invoices_workspace_client_idx
 ON public.ca_invoices(workspace_id,client_id,created_at DESC);

CREATE TABLE IF NOT EXISTS public.ca_invoice_matches (
 invoice_id uuid PRIMARY KEY,
 workspace_id uuid NOT NULL,
 transaction_id uuid NOT NULL UNIQUE REFERENCES public.transactions(id) ON DELETE CASCADE,
 matched_by uuid NOT NULL,
 matched_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT ca_invoice_match_invoice_fk
  FOREIGN KEY (invoice_id,workspace_id)
  REFERENCES public.ca_invoices(id,workspace_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ca_invoice_matches_workspace_idx
 ON public.ca_invoice_matches(workspace_id,matched_at DESC);

ALTER TABLE public.ca_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ca_invoice_matches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ca_invoices,public.ca_invoice_matches FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.ca_invoices,public.ca_invoice_matches TO authenticated;
CREATE POLICY ca_invoice_manager_read ON public.ca_invoices FOR SELECT TO authenticated
 USING(public.is_ca_workspace_manager(workspace_id));
CREATE POLICY ca_invoice_match_manager_read ON public.ca_invoice_matches FOR SELECT TO authenticated
 USING(public.is_ca_workspace_manager(workspace_id));

-- Only these RPCs may mutate data, with a manager session. No browser direct
-- DML grant. The audit row and financial matching change commit together.
CREATE OR REPLACE FUNCTION public.create_ca_invoice(
 p_workspace uuid,p_client uuid,p_number text,p_counterparty text,
 p_date date,p_due date,p_amount numeric,p_currency text,p_direction text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_id uuid;v_count int;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT public.is_ca_workspace_manager(p_workspace) THEN
  RAISE EXCEPTION 'invoice_access_denied';
 END IF;
 IF p_number IS NULL OR length(btrim(p_number)) NOT BETWEEN 1 AND 100
 OR p_counterparty IS NULL OR length(btrim(p_counterparty)) NOT BETWEEN 1 AND 180
 OR p_date IS NULL OR p_date < DATE '2000-01-01'
 OR p_date > (current_date + 366)
 OR (p_due IS NOT NULL AND p_due < p_date)
 OR p_currency IS NULL OR p_currency !~ '^[A-Z]{3}$'
 OR p_direction IS NULL OR p_direction NOT IN ('receivable','payable')
 OR p_amount IS NULL OR p_amount <= 0 OR p_amount > 100000000000000
 OR p_amount <> round(p_amount,4) THEN
  RAISE EXCEPTION 'invoice_invalid_details';
 END IF;
 -- Serialize workspace creation attempts to enforce bounded free pilot usage.
 PERFORM 1 FROM public.workspaces w
  WHERE w.id=p_workspace AND w.workspace_type='ca' AND w.deleted_at IS NULL
  FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS (
  SELECT 1 FROM public.ca_clients c
   WHERE c.id=p_client AND c.workspace_id=p_workspace AND c.status='active'
 ) THEN
  RAISE EXCEPTION 'invoice_client_unavailable';
 END IF;
 SELECT count(*) INTO v_count FROM public.ca_invoices WHERE workspace_id=p_workspace;
 IF v_count >= 250 THEN RAISE EXCEPTION 'invoice_register_limit'; END IF;
 INSERT INTO public.ca_invoices(
  workspace_id,client_id,invoice_number,counterparty,invoice_date,due_date,
  amount,currency,direction,created_by
 ) VALUES (
  p_workspace,p_client,btrim(p_number),btrim(p_counterparty),p_date,p_due,
  p_amount,p_currency,p_direction,(SELECT auth.uid())
 ) RETURNING id INTO v_id;
 INSERT INTO public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 VALUES(p_workspace,(SELECT auth.uid()),'ca_invoice_created','ca_invoice',v_id,
  jsonb_build_object('source','manual_invoice_register'));
 RETURN v_id;
EXCEPTION WHEN unique_violation THEN
 RAISE EXCEPTION 'invoice_duplicate_number';
END; $$;
REVOKE ALL ON FUNCTION public.create_ca_invoice(uuid,uuid,text,text,date,date,numeric,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_ca_invoice(uuid,uuid,text,text,date,date,numeric,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.suggest_ca_invoice_matches(p_invoice uuid)
RETURNS TABLE(transaction_id uuid,transaction_date date,amount numeric,currency text,
 direction text,counterparty text,document_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_invoice public.ca_invoices%ROWTYPE;
BEGIN
 SELECT * INTO v_invoice FROM public.ca_invoices WHERE id=p_invoice;
 IF NOT FOUND OR (SELECT auth.uid()) IS NULL
 OR NOT public.is_ca_workspace_manager(v_invoice.workspace_id) THEN
  RAISE EXCEPTION 'invoice_access_denied';
 END IF;
 RETURN QUERY SELECT t.id,t.transaction_date,t.amount,t.currency::text,
  t.direction::text,coalesce(t.merchant_name,t.merchant_raw,t.description,''),
  t.document_id
 FROM public.transactions t JOIN public.client_documents cd
  ON cd.document_id=t.document_id
 LEFT JOIN public.ca_invoice_matches occupied ON occupied.transaction_id=t.id
 WHERE cd.client_id=v_invoice.client_id AND t.workspace_id=v_invoice.workspace_id
  AND t.currency::text=v_invoice.currency
  AND t.amount=v_invoice.amount
  AND t.direction::text=CASE v_invoice.direction
    WHEN 'receivable' THEN 'credit' ELSE 'debit' END
  AND t.transaction_date BETWEEN (v_invoice.invoice_date - 30)
                             AND (v_invoice.invoice_date + 365)
  AND occupied.transaction_id IS NULL
 ORDER BY abs(t.transaction_date - v_invoice.invoice_date),t.transaction_date,t.id
 LIMIT 30;
END; $$;
REVOKE ALL ON FUNCTION public.suggest_ca_invoice_matches(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.suggest_ca_invoice_matches(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.confirm_ca_invoice_match(p_invoice uuid,p_transaction uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_invoice public.ca_invoices%ROWTYPE;v_tx public.transactions%ROWTYPE;
BEGIN
 SELECT * INTO v_invoice FROM public.ca_invoices WHERE id=p_invoice FOR UPDATE;
 IF NOT FOUND OR (SELECT auth.uid()) IS NULL
 OR NOT public.is_ca_workspace_manager(v_invoice.workspace_id) THEN
  RAISE EXCEPTION 'invoice_access_denied';
 END IF;
 IF EXISTS(SELECT 1 FROM public.ca_invoice_matches WHERE invoice_id=p_invoice) THEN
  RAISE EXCEPTION 'invoice_already_matched';
 END IF;
 SELECT * INTO v_tx FROM public.transactions WHERE id=p_transaction FOR UPDATE;
 IF NOT FOUND
 OR v_tx.workspace_id<>v_invoice.workspace_id
 OR v_tx.currency::text<>v_invoice.currency
 OR v_tx.amount<>v_invoice.amount
 OR v_tx.direction::text<>(CASE v_invoice.direction WHEN 'receivable' THEN 'credit' ELSE 'debit' END)
 OR v_tx.transaction_date NOT BETWEEN (v_invoice.invoice_date-30) AND (v_invoice.invoice_date+365)
 OR NOT EXISTS (
   SELECT 1 FROM public.client_documents cd
   WHERE cd.document_id=v_tx.document_id AND cd.client_id=v_invoice.client_id
 ) THEN
  RAISE EXCEPTION 'invoice_match_mismatch';
 END IF;
 IF EXISTS(SELECT 1 FROM public.ca_invoice_matches WHERE transaction_id=p_transaction) THEN
  RAISE EXCEPTION 'transaction_already_matched';
 END IF;
 INSERT INTO public.ca_invoice_matches(invoice_id,workspace_id,transaction_id,matched_by)
  VALUES(p_invoice,v_invoice.workspace_id,p_transaction,(SELECT auth.uid()));
 INSERT INTO public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 VALUES(v_invoice.workspace_id,(SELECT auth.uid()),'ca_invoice_match_confirmed','ca_invoice',p_invoice,
  jsonb_build_object('transaction_id',p_transaction));
 RETURN true;
EXCEPTION WHEN unique_violation THEN
 RAISE EXCEPTION 'transaction_or_invoice_already_matched';
END; $$;
REVOKE ALL ON FUNCTION public.confirm_ca_invoice_match(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.confirm_ca_invoice_match(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_ca_invoice_match(p_invoice uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_invoice public.ca_invoices%ROWTYPE;v_tx uuid;
BEGIN
 SELECT * INTO v_invoice FROM public.ca_invoices WHERE id=p_invoice FOR UPDATE;
 IF NOT FOUND OR (SELECT auth.uid()) IS NULL
 OR NOT public.is_ca_workspace_manager(v_invoice.workspace_id) THEN
  RAISE EXCEPTION 'invoice_access_denied';
 END IF;
 DELETE FROM public.ca_invoice_matches WHERE invoice_id=p_invoice
  RETURNING transaction_id INTO v_tx;
 IF v_tx IS NULL THEN RETURN false; END IF;
 INSERT INTO public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 VALUES(v_invoice.workspace_id,(SELECT auth.uid()),'ca_invoice_match_removed','ca_invoice',p_invoice,
  jsonb_build_object('transaction_id',v_tx));
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.remove_ca_invoice_match(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.remove_ca_invoice_match(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_ca_invoice(p_invoice uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_invoice public.ca_invoices%ROWTYPE;
BEGIN
 SELECT * INTO v_invoice FROM public.ca_invoices WHERE id=p_invoice FOR UPDATE;
 IF NOT FOUND OR (SELECT auth.uid()) IS NULL
 OR NOT public.is_ca_workspace_manager(v_invoice.workspace_id) THEN
  RAISE EXCEPTION 'invoice_access_denied';
 END IF;
 IF EXISTS(SELECT 1 FROM public.ca_invoice_matches WHERE invoice_id=p_invoice) THEN
  RAISE EXCEPTION 'invoice_match_must_be_removed_first';
 END IF;
 DELETE FROM public.ca_invoices WHERE id=p_invoice;
 INSERT INTO public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 VALUES(v_invoice.workspace_id,(SELECT auth.uid()),'ca_invoice_deleted','ca_invoice',p_invoice,
 jsonb_build_object('source','manual_invoice_register'));
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.delete_ca_invoice(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.delete_ca_invoice(uuid) TO authenticated;

COMMENT ON TABLE public.ca_invoices IS
 'Manual invoice metadata entered by a CA manager; no original invoice file, OCR, tax validation or proof of payment.';
COMMENT ON TABLE public.ca_invoice_matches IS
 'Manager-confirmed, exact single-statement-transaction invoice associations; not verified settlement evidence.';
