drop policy if exists payment_transactions_payg_owner_insert on public.payment_transactions;
create policy payment_transactions_payg_owner_insert on public.payment_transactions
for insert to authenticated
with check ((select auth.uid()) = user_id and kind = 'payg' and workspace_id is not null and is_ca_workspace_manager(workspace_id));
