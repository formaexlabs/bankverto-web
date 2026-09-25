-- Phase 8: keep NVIDIA rate-control telemetry service-role only.
revoke all on table public.nvidia_nim_rate_events from anon, authenticated;
