
create or replace function public.is_ca_workspace_manager(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspaces w
    join public.workspace_members wm on wm.workspace_id=w.id and wm.user_id=(select auth.uid())
    where w.id=p_workspace_id
      and w.workspace_type='ca'
      and (w.owner_id=(select auth.uid()) or wm.role='admin')
  ) or public.is_admin();
$$;

create or replace function public.can_access_ca_client(p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.ca_clients c
    join public.workspaces w on w.id=c.workspace_id
    where c.id=p_client_id
      and w.workspace_type='ca'
      and (
        public.is_admin()
        or public.is_ca_workspace_manager(c.workspace_id)
        or exists (
          select 1 from public.workspace_members wm
          where wm.workspace_id=c.workspace_id
            and wm.user_id=(select auth.uid())
            and wm.client_id=c.id
        )
      )
  );
$$;

create or replace function public.can_access_ca_document(p_document_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.documents d
    join public.workspaces w on w.id=d.workspace_id
    where d.id=p_document_id
      and w.workspace_type='ca'
      and (
        public.is_admin()
        or public.is_ca_workspace_manager(d.workspace_id)
        or exists (
          select 1
          from public.client_documents cd
          join public.workspace_members wm
            on wm.client_id=cd.client_id
           and wm.workspace_id=d.workspace_id
           and wm.user_id=(select auth.uid())
          where cd.document_id=d.id
        )
      )
  );
$$;

revoke execute on function public.is_ca_workspace_manager(uuid) from public, anon;
revoke execute on function public.can_access_ca_client(uuid) from public, anon;
revoke execute on function public.can_access_ca_document(uuid) from public, anon;
grant execute on function public.is_ca_workspace_manager(uuid) to authenticated;
grant execute on function public.can_access_ca_client(uuid) to authenticated;
grant execute on function public.can_access_ca_document(uuid) to authenticated;

drop policy if exists ca_clients_member_all on public.ca_clients;
create policy ca_clients_select_scoped on public.ca_clients
for select to authenticated
using ((select public.can_access_ca_client(id)));
create policy ca_clients_manager_insert on public.ca_clients
for insert to authenticated
with check ((select public.is_ca_workspace_manager(workspace_id)));
create policy ca_clients_manager_update on public.ca_clients
for update to authenticated
using ((select public.is_ca_workspace_manager(workspace_id)))
with check ((select public.is_ca_workspace_manager(workspace_id)));
create policy ca_clients_manager_delete on public.ca_clients
for delete to authenticated
using ((select public.is_ca_workspace_manager(workspace_id)));

drop policy if exists client_documents_member_all on public.client_documents;
create policy client_documents_select_scoped on public.client_documents
for select to authenticated
using ((select public.can_access_ca_client(client_id)));
create policy client_documents_manager_insert on public.client_documents
for insert to authenticated
with check (
  (select public.is_ca_workspace_manager((select c.workspace_id from public.ca_clients c where c.id=client_id)))
);
create policy client_documents_manager_delete on public.client_documents
for delete to authenticated
using (
  (select public.is_ca_workspace_manager((select c.workspace_id from public.ca_clients c where c.id=client_id)))
);

drop policy if exists documents_select on public.documents;
drop policy if exists documents_insert on public.documents;
drop policy if exists documents_update on public.documents;
drop policy if exists documents_delete on public.documents;
create policy documents_select_scoped on public.documents
for select to authenticated
using (
  (workspace_id is not null and (
    (select public.is_admin())
    or (
      exists (
        select 1 from public.workspaces w
        where w.id=documents.workspace_id
          and w.workspace_type='personal'
          and exists (select 1 from public.workspace_members wm where wm.workspace_id=w.id and wm.user_id=(select auth.uid()))
      )
    )
    or (
      exists (select 1 from public.workspaces w where w.id=documents.workspace_id and w.workspace_type='ca')
      and (select public.can_access_ca_document(id))
    )
  ))
);
create policy documents_insert_scoped on public.documents
for insert to authenticated
with check (
  uploaded_by=(select auth.uid())
  and (
    (
      exists (
        select 1 from public.workspaces w
        where w.id=documents.workspace_id and w.workspace_type='personal'
      )
      and (select public.can_upload())
    )
    or (
      exists (
        select 1 from public.workspaces w
        where w.id=documents.workspace_id
          and w.workspace_type='ca'
          and exists (
            select 1 from public.workspace_members wm
            where wm.workspace_id=w.id and wm.user_id=(select auth.uid())
          )
      )
    )
  )
);
create policy documents_update_scoped on public.documents
for update to authenticated
using (
  (select public.is_admin())
  or (
    exists (select 1 from public.workspaces w where w.id=documents.workspace_id and w.workspace_type='personal')
    and exists (select 1 from public.workspace_members wm where wm.workspace_id=documents.workspace_id and wm.user_id=(select auth.uid()))
  )
  or (
    exists (select 1 from public.workspaces w where w.id=documents.workspace_id and w.workspace_type='ca')
    and (select public.can_access_ca_document(id))
  )
)
with check (
  (select public.is_admin())
  or (
    exists (select 1 from public.workspaces w where w.id=documents.workspace_id and w.workspace_type='personal')
    and exists (select 1 from public.workspace_members wm where wm.workspace_id=documents.workspace_id and wm.user_id=(select auth.uid()))
  )
  or (
    exists (select 1 from public.workspaces w where w.id=documents.workspace_id and w.workspace_type='ca')
    and (select public.can_access_ca_document(id))
  )
);
create policy documents_delete_scoped on public.documents
for delete to authenticated
using (
  (select public.is_admin())
  or (
    exists (select 1 from public.workspaces w where w.id=documents.workspace_id and w.workspace_type='personal')
    and exists (select 1 from public.workspace_members wm where wm.workspace_id=documents.workspace_id and wm.user_id=(select auth.uid()))
  )
  or (
    exists (select 1 from public.workspaces w where w.id=documents.workspace_id and w.workspace_type='ca')
    and (select public.is_ca_workspace_manager(workspace_id))
  )
);

drop policy if exists jobs_member_all on public.processing_jobs;
create policy jobs_select_scoped on public.processing_jobs
for select to authenticated
using (
  (select public.is_admin())
  or (
    exists (select 1 from public.workspaces w where w.id=processing_jobs.workspace_id and w.workspace_type='personal')
    and exists (select 1 from public.workspace_members wm where wm.workspace_id=processing_jobs.workspace_id and wm.user_id=(select auth.uid()))
  )
  or (
    exists (select 1 from public.workspaces w where w.id=processing_jobs.workspace_id and w.workspace_type='ca')
    and (select public.can_access_ca_document(document_id))
  )
);
create policy jobs_insert_scoped on public.processing_jobs
for insert to authenticated
with check (
  (select public.is_admin())
  or (
    exists (select 1 from public.documents d where d.id=processing_jobs.document_id and d.workspace_id=processing_jobs.workspace_id)
    and (
      exists (select 1 from public.workspaces w where w.id=processing_jobs.workspace_id and w.workspace_type='personal' and exists (select 1 from public.workspace_members wm where wm.workspace_id=w.id and wm.user_id=(select auth.uid())))
      or exists (select 1 from public.workspaces w where w.id=processing_jobs.workspace_id and w.workspace_type='ca' and (select public.can_access_ca_document(processing_jobs.document_id)))
    )
  )
);
create policy jobs_update_scoped on public.processing_jobs
for update to authenticated
using (
  (select public.is_admin())
  or (
    exists (select 1 from public.workspaces w where w.id=processing_jobs.workspace_id and w.workspace_type='personal')
    and exists (select 1 from public.workspace_members wm where wm.workspace_id=processing_jobs.workspace_id and wm.user_id=(select auth.uid()))
  )
  or (
    exists (select 1 from public.workspaces w where w.id=processing_jobs.workspace_id and w.workspace_type='ca')
    and (select public.can_access_ca_document(document_id))
  )
)
with check (
  (select public.is_admin())
  or (
    exists (select 1 from public.workspaces w where w.id=processing_jobs.workspace_id and w.workspace_type='personal')
    and exists (select 1 from public.workspace_members wm where wm.workspace_id=processing_jobs.workspace_id and wm.user_id=(select auth.uid()))
  )
  or (
    exists (select 1 from public.workspaces w where w.id=processing_jobs.workspace_id and w.workspace_type='ca')
    and (select public.can_access_ca_document(document_id))
  )
);

drop policy if exists transactions_member_all on public.transactions;
create policy transactions_scoped_all on public.transactions
for all to authenticated
using (
  (select public.is_admin())
  or exists (select 1 from public.workspaces w where w.id=transactions.workspace_id and w.workspace_type='personal' and exists (select 1 from public.workspace_members wm where wm.workspace_id=w.id and wm.user_id=(select auth.uid())))
  or (
    exists (select 1 from public.workspaces w where w.id=transactions.workspace_id and w.workspace_type='ca')
    and (select public.can_access_ca_document(document_id))
  )
)
with check (
  (select public.is_admin())
  or exists (select 1 from public.workspaces w where w.id=transactions.workspace_id and w.workspace_type='personal' and exists (select 1 from public.workspace_members wm where wm.workspace_id=w.id and wm.user_id=(select auth.uid())))
  or (
    exists (select 1 from public.workspaces w where w.id=transactions.workspace_id and w.workspace_type='ca')
    and (select public.can_access_ca_document(document_id))
  )
);

drop policy if exists merchant_memory_member_all on public.merchant_memory;
create policy merchant_memory_scoped_all on public.merchant_memory
for all to authenticated
using (
  (select public.is_admin())
  or exists (select 1 from public.workspaces w where w.id=merchant_memory.workspace_id and w.workspace_type='personal' and exists (select 1 from public.workspace_members wm where wm.workspace_id=w.id and wm.user_id=(select auth.uid())))
  or (exists (select 1 from public.workspaces w where w.id=merchant_memory.workspace_id and w.workspace_type='ca') and (select public.is_ca_workspace_manager(workspace_id)))
)
with check (
  (select public.is_admin())
  or exists (select 1 from public.workspaces w where w.id=merchant_memory.workspace_id and w.workspace_type='personal' and exists (select 1 from public.workspace_members wm where wm.workspace_id=w.id and wm.user_id=(select auth.uid())))
  or (exists (select 1 from public.workspaces w where w.id=merchant_memory.workspace_id and w.workspace_type='ca') and (select public.is_ca_workspace_manager(workspace_id)))
);

drop policy if exists exports_member_all on public.exports;
create policy exports_scoped_all on public.exports
for all to authenticated
using (
  (select public.is_admin())
  or exists (select 1 from public.workspaces w where w.id=exports.workspace_id and w.workspace_type='personal' and exists (select 1 from public.workspace_members wm where wm.workspace_id=w.id and wm.user_id=(select auth.uid())))
  or (exists (select 1 from public.workspaces w where w.id=exports.workspace_id and w.workspace_type='ca') and (select public.is_ca_workspace_manager(workspace_id)))
)
with check (
  (select public.is_admin())
  or exists (select 1 from public.workspaces w where w.id=exports.workspace_id and w.workspace_type='personal' and exists (select 1 from public.workspace_members wm where wm.workspace_id=w.id and wm.user_id=(select auth.uid())))
  or (exists (select 1 from public.workspaces w where w.id=exports.workspace_id and w.workspace_type='ca') and (select public.is_ca_workspace_manager(workspace_id)))
);

create index if not exists workspace_members_user_id_idx on public.workspace_members(user_id);
create index if not exists workspace_members_client_id_idx on public.workspace_members(client_id);
create index if not exists client_documents_client_id_idx on public.client_documents(client_id);
create index if not exists client_documents_document_id_idx on public.client_documents(document_id);
create index if not exists ca_clients_workspace_id_idx on public.ca_clients(workspace_id);
create index if not exists documents_workspace_created_idx2 on public.documents(workspace_id,created_at desc);
create index if not exists transactions_document_id_idx2 on public.transactions(document_id);
create index if not exists transactions_category_id_idx2 on public.transactions(category_id);
create index if not exists processing_jobs_workspace_status_idx2 on public.processing_jobs(workspace_id,status,created_at);
create index if not exists exports_workspace_id_idx on public.exports(workspace_id);
create index if not exists merchant_memory_workspace_category_idx on public.merchant_memory(workspace_id,category_id);
create index if not exists subscriptions_workspace_id_idx2 on public.subscriptions(workspace_id);
create index if not exists payment_transactions_workspace_id_idx2 on public.payment_transactions(workspace_id);
create index if not exists payment_transactions_plan_id_idx2 on public.payment_transactions(plan_id);
create index if not exists payment_transactions_subscription_id_idx2 on public.payment_transactions(subscription_id);
create index if not exists payment_transactions_user_id_idx2 on public.payment_transactions(user_id);
create index if not exists payg_credit_ledger_workspace_id_idx2 on public.payg_credit_ledger(workspace_id);
create index if not exists payg_credit_ledger_pack_id_idx2 on public.payg_credit_ledger(pack_id);

drop index if exists public.merchant_memory_workspace_key_idx;
