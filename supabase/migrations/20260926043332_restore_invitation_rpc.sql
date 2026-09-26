-- Invitation acceptance validates auth.uid(), invited email, expiry, and seat limit.
grant execute on function public.accept_ca_invitation(text) to authenticated;
