-- Anonymous users never mutate tenant or billing state through the public
-- schema. Authenticated mutation grants must correspond to an intentional RLS
-- write path; remove residual grants with no supported write workflow.

revoke insert,update,delete,truncate,references,trigger on all tables in schema public from anon;

revoke insert,update,delete on public.billing_webhook_events from authenticated;
revoke insert,update,delete on public.plan_feature_entitlements from authenticated;
revoke update on public.client_documents from authenticated;
revoke delete on public.support_requests from authenticated;

grant all on public.billing_webhook_events to service_role;
grant all on public.plan_feature_entitlements to service_role;
grant all on public.client_documents to service_role;
grant all on public.support_requests to service_role;
