-- Audit #3: Server-only device lock session table replacing user-editable user_metadata.active_device_token.
-- RLS is enabled with NO direct client SELECT/INSERT/UPDATE/DELETE policies.
-- Access is restricted strictly to service_role (server routes / helpers).

CREATE TABLE IF NOT EXISTS public.user_device_sessions (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  active_device_token text NOT NULL CHECK (char_length(active_device_token) BETWEEN 16 AND 128),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_device_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_device_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_device_sessions TO service_role;
