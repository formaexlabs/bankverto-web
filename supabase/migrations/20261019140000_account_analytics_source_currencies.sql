-- Keep exact account activity totals in each source currency; account labels never convert amounts.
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
  SELECT t.id,t.transaction_date,t.direction::text direction,t.amount,coalesce(nullif(t.currency::text,''),'XXX') currency,
   coalesce(nullif(t.merchant_name,''),nullif(t.description,''),'Statement transaction') merchant
  FROM public.transactions t JOIN statement_scope d ON d.id=t.document_id
  WHERE t.workspace_id=v_workspace
 ), totals AS (
  SELECT count(*) AS n,min(transaction_date) first_date,max(transaction_date) last_date FROM tx
 ) , currency_totals AS (
  SELECT currency, count(*) AS entries,
   coalesce(sum(amount) FILTER(WHERE direction='credit'),0) money_in,
   coalesce(sum(amount) FILTER(WHERE direction='debit'),0) money_out
  FROM tx GROUP BY currency
 ), latest_months AS (
  SELECT DISTINCT date_trunc('month',transaction_date::timestamp) AS month
  FROM tx ORDER BY month DESC LIMIT 12
 ), monthly AS (
  SELECT to_char(date_trunc('month',transaction_date::timestamp),'YYYY-MM') AS month,currency,
   coalesce(sum(amount) FILTER(WHERE direction='credit'),0) money_in,
   coalesce(sum(amount) FILTER(WHERE direction='debit'),0) money_out,count(*) AS entries
   FROM tx WHERE date_trunc('month',transaction_date::timestamp) IN (SELECT month FROM latest_months)
   GROUP BY 1,2
 )
 SELECT jsonb_build_object(
  'statementCount',(SELECT count(*) FROM statement_scope),
  'transactionCount',(SELECT n FROM totals),
  'currency',(SELECT CASE WHEN count(*)=1 THEN min(currency) END FROM currency_totals),
  'moneyIn',(SELECT CASE WHEN count(*)=1 THEN min(money_in)::text END FROM currency_totals),
  'moneyOut',(SELECT CASE WHEN count(*)=1 THEN min(money_out)::text END FROM currency_totals),
  'currencyTotals',coalesce((SELECT jsonb_agg(jsonb_build_object('currency',currency,'moneyIn',money_in::text,'moneyOut',money_out::text,'count',entries) ORDER BY currency) FROM currency_totals),'[]'::jsonb),
  'firstDate',(SELECT first_date FROM totals),
  'lastDate',(SELECT last_date FROM totals),
  'monthly',coalesce((SELECT jsonb_agg(jsonb_build_object('month',month,'currency',currency,'moneyIn',money_in::text,'moneyOut',money_out::text,'count',entries) ORDER BY month ASC,currency) FROM monthly),'[]'::jsonb),
  'recent',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'date',transaction_date,'name',merchant,'direction',direction,'amount',amount::text,'currency',currency) ORDER BY transaction_date DESC,id DESC)
      FROM (SELECT * FROM tx ORDER BY transaction_date DESC,id DESC LIMIT 15) recent_tx),'[]'::jsonb)
 ) INTO v_result;
 RETURN v_result;
END; $$;
REVOKE ALL ON FUNCTION public.personal_financial_account_analytics(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.personal_financial_account_analytics(uuid) TO authenticated;

