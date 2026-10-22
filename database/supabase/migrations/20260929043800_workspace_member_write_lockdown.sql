-- CA team membership mutations are authorized by checked server routes/RPCs.
-- Clients may read scoped membership rows but cannot mutate membership directly.
revoke insert,update,delete on public.workspace_members from anon,authenticated;
grant select on public.workspace_members to authenticated;
grant all on public.workspace_members to service_role;
