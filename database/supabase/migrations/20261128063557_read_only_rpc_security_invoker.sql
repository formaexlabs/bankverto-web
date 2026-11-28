-- These read-only RPCs retain the same explicit caller/workspace and plan checks.
-- Their underlying tables, and personal_spending_events, already enforce RLS
-- under authenticated callers with SELECT grants. No elevated execution is required.
alter function public.get_personal_budget_summary(p_month date) security invoker;
alter function public.get_personal_recurring_insights(p_from date, p_to date) security invoker;
alter function public.get_personal_spending_drilldown(p_account_id uuid, p_from date, p_to date, p_currency text, p_kind text, p_name text, p_page integer) security invoker;
alter function public.get_user_ca_workspaces() security invoker;
alter function public.personal_analytics_for_account(p_account_id uuid, p_from date, p_to date, p_currency text) security invoker;
alter function public.personal_budget_planning(p_month date) security invoker;
alter function public.personal_financial_account_analytics(p_account_id uuid) security invoker;
