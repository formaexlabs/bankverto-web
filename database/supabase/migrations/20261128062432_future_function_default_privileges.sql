-- PostgreSQL global defaults grant EXECUTE to PUBLIC on new functions.
-- Per-schema defaults can add privileges, but cannot remove a global default.
-- Application migrations run as postgres; new browser-callable functions must opt in explicitly.
-- Existing functions, explicit role grants and the public-schema service_role default are unchanged.
alter default privileges for role postgres revoke execute on functions from public;
