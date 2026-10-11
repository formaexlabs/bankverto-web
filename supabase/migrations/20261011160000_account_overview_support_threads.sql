-- User-owned financial account lifecycle and threaded, private support tickets.
CREATE OR REPLACE FUNCTION public.delete_personal_financial_account(p_account_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_workspace uuid;v_actor uuid:=(SELECT auth.uid());v_count integer;
BEGIN
 SELECT a.workspace_id INTO v_workspace FROM public.financial_accounts a
 JOIN public.workspaces w ON w.id=a.workspace_id
 WHERE a.id=p_account_id AND w.workspace_type='personal' AND w.owner_id=v_actor
 AND w.deleted_at IS NULL FOR UPDATE OF a;
 IF v_workspace IS NULL THEN RAISE EXCEPTION 'account_not_found'; END IF;
 SELECT count(*) INTO v_count FROM public.documents WHERE financial_account_id=p_account_id;
 -- ON DELETE SET NULL on documents.financial_account_id preserves every statement
 -- and extracted transaction. This is NOT statement or financial-data deletion.
 DELETE FROM public.financial_accounts WHERE id=p_account_id;
 INSERT INTO public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 VALUES(v_workspace,v_actor,'personal_financial_account_deleted','financial_account',p_account_id,
 jsonb_build_object('unassigned_statement_count',v_count));
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.delete_personal_financial_account(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.delete_personal_financial_account(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.personal_financial_account_analytics(p_account_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_workspace uuid;v_result jsonb;
BEGIN
 SELECT a.workspace_id INTO v_workspace
 FROM public.financial_accounts a JOIN public.workspaces w ON w.id=a.workspace_id
 WHERE a.id=p_account_id AND w.workspace_type='personal'
 AND w.owner_id=(SELECT auth.uid()) AND w.deleted_at IS NULL;
 IF v_workspace IS NULL THEN RAISE EXCEPTION 'account_not_found'; END IF;
 WITH statement_scope AS (
  SELECT id FROM public.documents WHERE workspace_id=v_workspace AND financial_account_id=p_account_id
 ), tx AS (
  SELECT t.id,t.transaction_date,t.direction::text direction,t.amount,t.currency::text currency,
   coalesce(nullif(t.merchant_name,''),nullif(t.description,''),'Statement transaction') merchant
  FROM public.transactions t JOIN statement_scope d ON d.id=t.document_id
  WHERE t.workspace_id=v_workspace
 ), totals AS (
  SELECT count(*) AS n,coalesce(sum(amount) FILTER(WHERE direction='credit'),0) money_in,
  coalesce(sum(amount) FILTER(WHERE direction='debit'),0) money_out,
  min(transaction_date) first_date,max(transaction_date) last_date FROM tx
 ), monthly AS (
  SELECT to_char(date_trunc('month',transaction_date::timestamp),'YYYY-MM') AS month,
   coalesce(sum(amount) FILTER(WHERE direction='credit'),0) money_in,
   coalesce(sum(amount) FILTER(WHERE direction='debit'),0) money_out,count(*) AS entries
   FROM tx GROUP BY 1 ORDER BY 1 DESC LIMIT 12
 )
 SELECT jsonb_build_object(
  'statementCount',(SELECT count(*) FROM statement_scope),
  'transactionCount',(SELECT n FROM totals),
  'moneyIn',(SELECT money_in::text FROM totals),
  'moneyOut',(SELECT money_out::text FROM totals),
  'firstDate',(SELECT first_date FROM totals),
  'lastDate',(SELECT last_date FROM totals),
  'monthly',coalesce((SELECT jsonb_agg(jsonb_build_object('month',month,'moneyIn',money_in::text,'moneyOut',money_out::text,'count',entries) ORDER BY month ASC) FROM monthly),'[]'::jsonb),
  'recent',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'date',transaction_date,'name',merchant,'direction',direction,'amount',amount::text,'currency',currency) ORDER BY transaction_date DESC,id DESC)
      FROM (SELECT * FROM tx ORDER BY transaction_date DESC,id DESC LIMIT 15) recent_tx),'[]'::jsonb)
 ) INTO v_result;
 RETURN v_result;
END; $$;
REVOKE ALL ON FUNCTION public.personal_financial_account_analytics(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.personal_financial_account_analytics(uuid) TO authenticated;

-- Extend legacy ticket states so a requester can explicitly close a ticket.
ALTER TABLE public.support_requests DROP CONSTRAINT IF EXISTS support_requests_status_check;
ALTER TABLE public.support_requests ADD CONSTRAINT support_requests_status_check
 CHECK(status IN ('open','in_progress','resolved','closed'));

CREATE TABLE public.support_ticket_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ticket_id uuid NOT NULL REFERENCES public.support_requests(id) ON DELETE CASCADE,
 author_id uuid NOT NULL,
 author_role text NOT NULL CHECK (author_role IN ('customer','admin')),
 body text NOT NULL CHECK(length(btrim(body)) BETWEEN 2 AND 4000),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_ticket_messages_thread ON public.support_ticket_messages(ticket_id,created_at,id);
ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.support_ticket_messages FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.support_ticket_messages TO authenticated;
CREATE POLICY support_ticket_participant_read ON public.support_ticket_messages
FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.support_requests r WHERE r.id=ticket_id
 AND (r.user_id=(SELECT auth.uid()) OR public.is_admin())));

CREATE OR REPLACE FUNCTION public.post_support_ticket_message(p_ticket uuid,p_body text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_actor uuid:=(SELECT auth.uid());v_owner uuid;v_admin boolean;v_id uuid;
BEGIN
 IF v_actor IS NULL OR p_body IS NULL OR length(btrim(p_body)) NOT BETWEEN 2 AND 4000
 THEN RAISE EXCEPTION 'invalid_ticket_reply'; END IF;
 SELECT user_id INTO v_owner FROM public.support_requests WHERE id=p_ticket FOR UPDATE;
 v_admin:=public.is_admin();
 IF v_owner IS NULL OR (v_owner<>v_actor AND NOT v_admin) THEN
 RAISE EXCEPTION 'support_access_denied'; END IF;
 INSERT INTO public.support_ticket_messages(ticket_id,author_id,author_role,body)
 VALUES(p_ticket,v_actor,CASE WHEN v_admin AND v_actor<>v_owner THEN 'admin' ELSE 'customer' END,btrim(p_body))
 RETURNING id INTO v_id;
 UPDATE public.support_requests SET
 status=CASE WHEN v_admin AND v_actor<>v_owner THEN 'in_progress' ELSE 'open' END,
 updated_at=now()
 WHERE id=p_ticket;
 RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.post_support_ticket_message(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.post_support_ticket_message(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_support_ticket_status(p_ticket uuid,p_status text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_owner uuid;v_actor uuid:=(SELECT auth.uid());v_admin boolean:=public.is_admin();
BEGIN
 SELECT user_id INTO v_owner FROM public.support_requests WHERE id=p_ticket FOR UPDATE;
 IF v_owner IS NULL OR v_actor IS NULL OR (v_owner<>v_actor AND NOT v_admin)
 THEN RAISE EXCEPTION 'support_access_denied'; END IF;
 IF p_status NOT IN ('open','in_progress','resolved','closed')
 OR (NOT v_admin AND p_status NOT IN ('open','closed'))
 THEN RAISE EXCEPTION 'support_invalid_status'; END IF;
 UPDATE public.support_requests SET status=p_status,updated_at=now() WHERE id=p_ticket;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.set_support_ticket_status(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_support_ticket_status(uuid,text) TO authenticated;

COMMENT ON TABLE public.support_ticket_messages IS 'Append-only customer/admin replies. Existing support_requests.message remains the first message; legacy response remains visible.';
