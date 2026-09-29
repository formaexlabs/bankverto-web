-- Application billing/catalog and membership mutations go through checked
-- RPC/server routes. Remove broad table mutation grants that are unnecessary.

drop policy if exists payment_transactions_payg_owner_insert on public.payment_transactions;
revoke insert,update,delete on public.payment_transactions from anon,authenticated;

revoke insert,update,delete on public.payg_credit_ledger from anon,authenticated;
revoke insert,update,delete on public.billing_plans from anon,authenticated;
revoke insert,update,delete on public.payg_packs from anon,authenticated;

revoke insert,update,delete on public.workspace_invites from anon,authenticated;
revoke insert,delete on public.workspace_members from anon,authenticated;

-- The manager assignment API only needs client_id mutation. Re-assert the
-- narrow column grant after removing table-level mutation privileges.
revoke update on public.workspace_members from anon,authenticated;
grant update(client_id) on public.workspace_members to authenticated;

grant all on public.payment_transactions to service_role;
grant all on public.payg_credit_ledger to service_role;
grant all on public.billing_plans to service_role;
grant all on public.payg_packs to service_role;
grant all on public.workspace_invites to service_role;
grant all on public.workspace_members to service_role;
