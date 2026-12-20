import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {parseUploadAllowance} from '@/lib/upload-allowance';
import {hasCABulkUpload} from '@/lib/ca-plan-catalog';

const PLATFORM_ADMIN_USER_ID = '9b49101c-ec61-4f40-ace2-601c1342130b';

export async function GET(request: Request) {
  const s = await createClient();
  const {data: {user}} = await s.auth.getUser();
  const reply = (body: unknown, status = 200) => NextResponse.json(body, {status, headers: {'Cache-Control': 'private, no-store'}});
  if (!user) return reply({error: 'Sign in required'}, 401);
  const params = new URL(request.url).searchParams;
  if (params.has('scope') && params.get('scope') !== 'ca') return reply({error: 'Invalid upload scope.'}, 400);
  const ca = params.get('scope') === 'ca';
  let workspaceId = ca ? params.get('workspaceId') : null;
  if (ca && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspaceId || '')) {
    return reply({error: 'Select a CA workspace before uploading.'}, 400);
  }
  if (!ca) {
    const {data, error} = await s.rpc('ensure_personal_workspace');
    if (error || !data) return reply({error: 'Your upload allowance could not be loaded. Retry shortly.'}, 503);
    workspaceId = data;
  }
  const {data, error} = await s.rpc('get_statement_upload_allowance', {p_workspace_id: workspaceId});
  if (error?.message.includes('workspace_access_denied')) return reply({error: 'You cannot upload to this workspace.'}, 403);
  const allowance = parseUploadAllowance(data);
  if (error || !allowance) return reply({error: 'Your upload allowance could not be loaded. Retry shortly.'}, 503);
  if (ca !== allowance.planCode.startsWith('ca_')) return reply({error: 'You cannot upload to this workspace.'}, 403);
  // Entitlement is resolved here, from the canonical catalog, and never from the plan name.
  if (ca) allowance.bulkUpload = await hasCABulkUpload(s, user.id, allowance.workspaceId);
  if (user.id === PLATFORM_ADMIN_USER_ID) {
    return reply({
      ...allowance,
      uploadLimit: null,
      uploadsRemaining: null,
      pageLimit: null,
      pagesRemaining: null,
    });
  }
  return reply(allowance);
}
