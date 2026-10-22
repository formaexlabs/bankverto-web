create or replace function public.can_upload()
returns boolean language sql stable security definer set search_path=public as $$
  select public.is_admin() or (
    select count(*) from public.documents d
    where d.uploaded_by=auth.uid()
      and d.created_at >= date_trunc('month', now())
  ) < 5
$$;

drop policy if exists documents_member_all on public.documents;
create policy documents_select on public.documents for select
using (public.is_workspace_member(workspace_id) or public.is_admin());

create policy documents_insert on public.documents for insert
with check (
  (public.is_workspace_member(workspace_id) or public.is_admin())
  and public.can_upload()
  and uploaded_by=auth.uid()
);

create policy documents_update on public.documents for update
using (public.is_workspace_member(workspace_id) or public.is_admin())
with check (public.is_workspace_member(workspace_id) or public.is_admin());

create policy documents_delete on public.documents for delete
using (public.is_workspace_member(workspace_id) or public.is_admin());

insert into public.categories (workspace_id,name,kind)
select null, x.name, x.kind from (values
('Food & Dining','expense'),('Housing','expense'),('Transport','expense'),('Shopping','expense'),
('Utilities','expense'),('Healthcare','expense'),('Entertainment','expense'),('Travel','expense'),
('Education','expense'),('Subscriptions','expense'),('Transfers','transfer'),('Income','income'),
('Fees & Charges','expense'),('Cash & ATM','expense'),('Other','expense')
) x(name,kind)
where not exists (select 1 from public.categories c where c.workspace_id is null and c.name=x.name);
