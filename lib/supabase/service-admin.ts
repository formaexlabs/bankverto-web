import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {serviceFetch} from './service-fetch';

export function serviceAdminConfigured() {
  const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(endpoint && key);
}

export function createServiceAdmin(signal?: AbortSignal, timeoutMs?: number) {
  if (!serviceAdminConfigured()) throw new Error('server_database_unavailable');
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(), process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(), {
    auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false},
    global: {fetch: signal ? (input, init) => {
      const caller = init?.signal ?? (input instanceof Request ? input.signal : undefined);
      return serviceFetch(input, {...init, signal: caller ? AbortSignal.any([caller, signal]) : signal}, timeoutMs);
    } : serviceFetch},
  });
}
