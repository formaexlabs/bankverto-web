import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {createServiceAdmin, serviceAdminConfigured} from '@/lib/supabase/service-admin';

export const maxDuration = 60;

const PLATFORM_ADMIN_USER_ID = '9b49101c-ec61-4f40-ace2-601c1342130b';

export async function POST() {
  const reply = (body: unknown, status = 200) =>
    NextResponse.json(body, {status, headers: {'Cache-Control': 'private, no-store'}});

  const supabase = await createClient();
  const {data: {user}} = await supabase.auth.getUser();
  if (!user) return reply({error: 'Authentication required.'}, 401);
  if (user.id !== PLATFORM_ADMIN_USER_ID) return reply({error: 'Forbidden.'}, 403);

  const {data: adminAllowed, error: adminError} = await supabase.rpc('is_admin');
  if (adminError || adminAllowed !== true) return reply({error: 'Forbidden.'}, 403);

  if (!serviceAdminConfigured()) return reply({error: 'Service database is not configured.'}, 503);

  const now = new Date();
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const resetAt = now.toISOString();

  const admin = createServiceAdmin(AbortSignal.timeout(30000));
  const {data: resetRows, error: resetError} = await admin
    .from('document_usage')
    .update({quota_reset_at: resetAt})
    .eq('period_start', periodStart)
    .is('quota_reset_at', null)
    .neq('user_id', PLATFORM_ADMIN_USER_ID)
    .select('document_id');

  if (resetError) {
    return reply({error: 'Could not reset current-period usage counters.'}, 500);
  }

  const resetCount = Array.isArray(resetRows) ? resetRows.length : 0;

  const {error: auditError} = await admin.from('audit_logs').insert({
    workspace_id: null,
    actor_id: user.id,
    action: 'admin_monthly_quota_reset',
    entity_type: 'document_usage',
    entity_id: null,
    metadata: {
      period_start: periodStart,
      quota_reset_at: resetAt,
      reset_rows_count: resetCount,
      excluded_admin_user_id: PLATFORM_ADMIN_USER_ID,
    },
  });

  return reply({
    ok: true,
    periodStart,
    resetAt,
    resetCount,
    auditRecorded: !auditError,
  });
}
