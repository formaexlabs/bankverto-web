
create extension if not exists pg_net with schema extensions;

revoke usage on schema net from public, anon, authenticated;
