import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {createServiceAdmin, serviceAdminConfigured} from '@/lib/supabase/service-admin';

export const maxDuration = 60;

const PLATFORM_ADMIN_USER_ID = '9b49101c-ec61-4f40-ace2-601c1342130b';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_PERSONAL_PLANS = new Set([
  'personal_plus',
  'personal_pro',
  'personal_plus_annual',
  'personal_pro_annual',
]);

const ALLOWED_CA_PLANS = new Set([
  'ca_solo',
  'ca_solo_annual',
  'ca_practice',
  'ca_practice_annual',
  'ca_firm',
  'ca_firm_annual',
]);

const ALLOWED_PLANS = new Set([...ALLOWED_PERSONAL_PLANS, ...ALLOWED_CA_PLANS]);

type GrantRequest = {
  action?: unknown;
  userIdentifier?: unknown;
  userId?: unknown;
  email?: unknown;
  planCode?: unknown;
  durationMonths?: unknown;
  workspaceType?: unknown;
  workspaceId?: unknown;
  pages?: unknown;
  validityMonths?: unknown;
  reason?: unknown;
};

type AdminClient = ReturnType<typeof createServiceAdmin>;

function addMonthsUtc(base: Date, months: number): Date {
  const result = new Date(base.getTime());
  const targetMonth = result.getUTCMonth() + months;
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(targetMonth);
  const lastDayOfTargetMonth = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDayOfTargetMonth));
  return result;
}

async function resolveTargetUser(admin: AdminClient, rawIdentifier: string): Promise<
  | {ok: true; userId: string; email: string | null}
  | {ok: false; error: string; status: number}
> {
  if (UUID_RE.test(rawIdentifier)) {
    const {data: authUserRes, error: authUserErr} = await admin.auth.admin.getUserById(rawIdentifier);
    if (authUserErr || !authUserRes?.user) {
      return {ok: false, error: 'Target user not found.', status: 404};
    }
    return {ok: true, userId: authUserRes.user.id, email: authUserRes.user.email ?? null};
  }

  const normalizedEmail = rawIdentifier.toLowerCase();
  const perPage = 1000;
  const maxPages = 20;

  for (let page = 1; page <= maxPages; page++) {
    const {data: listRes, error: listErr} = await admin.auth.admin.listUsers({page, perPage});
    if (listErr || !listRes) {
      return {ok: false, error: 'Could not look up user by email.', status: 500};
    }
    const users = Array.isArray(listRes.users) ? listRes.users : [];
    const found = users.find((u) => typeof u.email === 'string' && u.email.trim().toLowerCase() === normalizedEmail);
    if (found) {
      return {ok: true, userId: found.id, email: found.email ?? normalizedEmail};
    }
    if (users.length < perPage) break;
  }

  return {ok: false, error: 'No user found with that email address.', status: 404};
}

async function resolveCaWorkspaceForUser(
  admin: AdminClient,
  targetUserId: string,
  requestedWorkspaceId: string | null,
): Promise<{ok: true; workspaceId: string} | {ok: false; error: string; status: number}> {
  if (requestedWorkspaceId) {
    if (!UUID_RE.test(requestedWorkspaceId)) {
      return {ok: false, error: 'Invalid CA workspace ID.', status: 400};
    }
    const {data: ws, error: wsErr} = await admin
      .from('workspaces')
      .select('id,owner_id,workspace_type,deleted_at')
      .eq('id', requestedWorkspaceId)
      .is('deleted_at', null)
      .maybeSingle();
    if (wsErr) return {ok: false, error: 'Could not look up CA workspace.', status: 500};
    if (!ws || ws.workspace_type !== 'ca') {
      return {ok: false, error: 'CA workspace not found.', status: 404};
    }
    if (ws.owner_id === targetUserId) return {ok: true, workspaceId: ws.id};
    const {data: member, error: memberErr} = await admin
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', ws.id)
      .eq('user_id', targetUserId)
      .maybeSingle();
    if (memberErr) return {ok: false, error: 'Could not verify CA workspace membership.', status: 500};
    if (member && (member.role === 'owner' || member.role === 'admin')) {
      return {ok: true, workspaceId: ws.id};
    }
    return {ok: false, error: 'Target user does not own or manage that CA workspace.', status: 400};
  }

  const [{data: ownedRows, error: ownedErr}, {data: memberRows, error: memberErr}] = await Promise.all([
    admin
      .from('workspaces')
      .select('id')
      .eq('owner_id', targetUserId)
      .eq('workspace_type', 'ca')
      .is('deleted_at', null)
      .order('created_at', {ascending: true}),
    admin
      .from('workspace_members')
      .select('workspace_id,role')
      .eq('user_id', targetUserId)
      .in('role', ['owner', 'admin']),
  ]);
  if (ownedErr || memberErr) {
    return {ok: false, error: 'Could not look up CA workspaces for target user.', status: 500};
  }

  const candidateIds = new Set<string>();
  for (const row of ownedRows || []) {
    if (typeof row.id === 'string') candidateIds.add(row.id);
  }
  const extraMemberIds = (memberRows || [])
    .map((m) => (typeof m.workspace_id === 'string' ? m.workspace_id : null))
    .filter((id): id is string => Boolean(id && !candidateIds.has(id)));
  if (extraMemberIds.length > 0) {
    const {data: extraWs, error: extraErr} = await admin
      .from('workspaces')
      .select('id')
      .in('id', extraMemberIds)
      .eq('workspace_type', 'ca')
      .is('deleted_at', null);
    if (extraErr) return {ok: false, error: 'Could not look up managed CA workspaces.', status: 500};
    for (const row of extraWs || []) {
      if (typeof row.id === 'string') candidateIds.add(row.id);
    }
  }

  if (candidateIds.size === 0) {
    return {ok: false, error: 'Target user has no active CA workspace.', status: 404};
  }
  if (candidateIds.size > 1) {
    return {ok: false, error: 'Target user manages multiple CA workspaces. Specify workspaceId.', status: 400};
  }
  return {ok: true, workspaceId: Array.from(candidateIds)[0]};
}

async function resolveOrCreatePersonalWorkspace(
  admin: AdminClient,
  targetUserId: string,
  requestedWorkspaceId: string | null,
  createIfMissing: boolean,
): Promise<{ok: true; workspaceId: string} | {ok: false; error: string; status: number}> {
  if (requestedWorkspaceId) {
    if (!UUID_RE.test(requestedWorkspaceId)) {
      return {ok: false, error: 'Invalid Personal workspace ID.', status: 400};
    }
    const {data: ws, error: wsErr} = await admin
      .from('workspaces')
      .select('id,owner_id,workspace_type,deleted_at')
      .eq('id', requestedWorkspaceId)
      .eq('owner_id', targetUserId)
      .eq('workspace_type', 'personal')
      .is('deleted_at', null)
      .maybeSingle();
    if (wsErr) return {ok: false, error: 'Could not look up Personal workspace.', status: 500};
    if (!ws?.id) return {ok: false, error: 'Personal workspace not found for target user.', status: 404};
    return {ok: true, workspaceId: ws.id};
  }

  const {data: existingWs, error: wsLookupErr} = await admin
    .from('workspaces')
    .select('id')
    .eq('owner_id', targetUserId)
    .eq('workspace_type', 'personal')
    .is('deleted_at', null)
    .order('created_at', {ascending: true})
    .limit(1)
    .maybeSingle();

  if (wsLookupErr) {
    return {ok: false, error: 'Could not look up Personal workspace.', status: 500};
  }
  if (existingWs?.id) {
    return {ok: true, workspaceId: existingWs.id};
  }
  if (!createIfMissing) {
    return {ok: false, error: 'Personal workspace not found for target user.', status: 404};
  }

  const {data: createdWs, error: wsCreateErr} = await admin
    .from('workspaces')
    .insert({name: 'Personal', owner_id: targetUserId, workspace_type: 'personal'})
    .select('id')
    .single();

  if (wsCreateErr || !createdWs?.id) {
    const {data: retryWs} = await admin
      .from('workspaces')
      .select('id')
      .eq('owner_id', targetUserId)
      .eq('workspace_type', 'personal')
      .is('deleted_at', null)
      .order('created_at', {ascending: true})
      .limit(1)
      .maybeSingle();
    if (!retryWs?.id) {
      return {ok: false, error: 'Could not create Personal workspace for target user.', status: 500};
    }
    return {ok: true, workspaceId: retryWs.id};
  }

  return {ok: true, workspaceId: createdWs.id};
}

export async function POST(request: Request) {
  const reply = (body: unknown, status = 200) =>
    NextResponse.json(body, {status, headers: {'Cache-Control': 'private, no-store'}});

  const supabase = await createClient();
  const {data: {user}} = await supabase.auth.getUser();
  if (!user) return reply({error: 'Authentication required.'}, 401);
  if (user.id !== PLATFORM_ADMIN_USER_ID) return reply({error: 'Forbidden.'}, 403);

  const {data: adminAllowed, error: adminError} = await supabase.rpc('is_admin');
  if (adminError || adminAllowed !== true) return reply({error: 'Forbidden.'}, 403);

  if (!serviceAdminConfigured()) return reply({error: 'Service database is not configured.'}, 503);

  let body: GrantRequest;
  try {
    body = (await request.json()) as GrantRequest;
  } catch {
    return reply({error: 'Invalid JSON request body.'}, 400);
  }

  const action = body.action === undefined || body.action === null || body.action === ''
    ? 'grant_plan'
    : typeof body.action === 'string'
      ? body.action.trim()
      : '';
  if (action !== 'grant_plan' && action !== 'grant_payg_pages') {
    return reply({error: 'Unsupported admin grant action.'}, 400);
  }

  const rawIdentifier =
    typeof body.userIdentifier === 'string' && body.userIdentifier.trim()
      ? body.userIdentifier.trim()
      : typeof body.userId === 'string' && body.userId.trim()
        ? body.userId.trim()
        : typeof body.email === 'string' && body.email.trim()
          ? body.email.trim()
          : '';
  if (!rawIdentifier) {
    return reply({error: 'Enter a user UUID or email address.'}, 400);
  }

  const requestedWorkspaceId =
    typeof body.workspaceId === 'string' && body.workspaceId.trim()
      ? body.workspaceId.trim()
      : null;

  const admin = createServiceAdmin(AbortSignal.timeout(30000));
  const resolvedUser = await resolveTargetUser(admin, rawIdentifier);
  if (!resolvedUser.ok) {
    return reply({error: resolvedUser.error}, resolvedUser.status);
  }
  const targetUserId = resolvedUser.userId;

  if (action === 'grant_payg_pages') {
    const workspaceType = body.workspaceType === 'ca' ? 'ca' : body.workspaceType === 'personal' ? 'personal' : '';
    if (!workspaceType) {
      return reply({error: 'workspaceType must be personal or ca.'}, 400);
    }

    const pages = Number(body.pages);
    if (!Number.isInteger(pages) || pages < 1 || pages > 25000) {
      return reply({error: 'Pages must be an integer between 1 and 25,000.'}, 400);
    }

    const validityMonths = body.validityMonths === undefined || body.validityMonths === null || body.validityMonths === ''
      ? 12
      : Number(body.validityMonths);
    if (!Number.isInteger(validityMonths) || validityMonths < 1 || validityMonths > 36) {
      return reply({error: 'Validity must be an integer between 1 and 36 months.'}, 400);
    }

    const trimmedReason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (trimmedReason.length > 200) {
      return reply({error: 'Reason must be 200 characters or fewer.'}, 400);
    }

    const wsRes = workspaceType === 'ca'
      ? await resolveCaWorkspaceForUser(admin, targetUserId, requestedWorkspaceId)
      : await resolveOrCreatePersonalWorkspace(admin, targetUserId, requestedWorkspaceId, true);
    if (!wsRes.ok) {
      return reply({error: wsRes.error}, wsRes.status);
    }
    const workspaceId = wsRes.workspaceId;

    const now = new Date();
    const expiresAt = addMonthsUtc(now, validityMonths);
    const expiresAtIso = expiresAt.toISOString();

    const {data: insertedLot, error: insertLotErr} = await admin
      .from('payg_credit_ledger')
      .insert({
        user_id: targetUserId,
        workspace_id: workspaceId,
        pack_id: null,
        payment_transaction_id: null,
        pages_delta: pages,
        remaining_pages: pages,
        reason: 'admin_grant',
        expires_at: expiresAtIso,
      })
      .select('id,user_id,workspace_id,pages_delta,remaining_pages,reason,expires_at,created_at')
      .single();

    if (insertLotErr || !insertedLot) {
      return reply({error: 'Could not grant extra pages.'}, 500);
    }

    const {error: auditErr} = await admin.from('audit_logs').insert({
      workspace_id: workspaceId,
      actor_id: user.id,
      action: 'admin_grant_payg_pages',
      entity_type: 'payg_credit_ledger',
      entity_id: insertedLot.id,
      metadata: {
        target_user_id: targetUserId,
        workspace_id: workspaceId,
        workspaceType,
        pages,
        validityMonths,
        expires_at: expiresAtIso,
        reason: trimmedReason || null,
      },
    });

    return reply({
      ok: true,
      action: 'grant_payg_pages',
      grant: {
        id: insertedLot.id,
        userId: insertedLot.user_id,
        workspaceId: insertedLot.workspace_id,
        workspaceType,
        pages: insertedLot.pages_delta,
        remainingPages: insertedLot.remaining_pages,
        validityMonths,
        expiresAt: insertedLot.expires_at,
        reason: trimmedReason || null,
      },
      auditRecorded: !auditErr,
    });
  }

  // action === 'grant_plan'
  const planCode = typeof body.planCode === 'string' && body.planCode.trim()
    ? body.planCode.trim()
    : 'personal_pro';
  if (!ALLOWED_PLANS.has(planCode)) {
    return reply({error: 'Unsupported plan code.'}, 400);
  }

  const durationMonths = body.durationMonths === undefined ? 1 : Number(body.durationMonths);
  if (!Number.isInteger(durationMonths) || durationMonths < 1 || durationMonths > 24) {
    return reply({error: 'Duration must be an integer between 1 and 24 months.'}, 400);
  }

  const {data: plan, error: planErr} = await admin
    .from('billing_plans')
    .select('id,code,name,family,billing_interval,upload_limit,page_limit,active')
    .eq('code', planCode)
    .maybeSingle();

  if (planErr || !plan) {
    return reply({error: 'Billing plan not found.'}, 404);
  }
  if (!plan.active || (plan.family !== 'personal' && plan.family !== 'ca')) {
    return reply({error: 'Selected plan is not an active Personal or CA plan.'}, 400);
  }

  const expectedInterval = planCode.endsWith('_annual') ? 'yearly' : 'monthly';
  const subscriptionInterval = plan.billing_interval === 'yearly' ? 'yearly' : 'monthly';
  if (subscriptionInterval !== expectedInterval) {
    return reply({error: 'Plan billing interval does not match plan code.'}, 400);
  }

  const isCaPlan = plan.family === 'ca';
  const wsRes = isCaPlan
    ? await resolveCaWorkspaceForUser(admin, targetUserId, requestedWorkspaceId)
    : await resolveOrCreatePersonalWorkspace(admin, targetUserId, requestedWorkspaceId, true);
  if (!wsRes.ok) {
    return reply({error: wsRes.error}, wsRes.status);
  }
  const targetWorkspaceId = wsRes.workspaceId;

  if (!isCaPlan) {
    const {error: memberErr} = await admin
      .from('workspace_members')
      .upsert(
        {workspace_id: targetWorkspaceId, user_id: targetUserId, role: 'user'},
        {onConflict: 'workspace_id,user_id', ignoreDuplicates: true},
      );
    if (memberErr) {
      return reply({error: 'Could not verify Personal workspace membership.'}, 500);
    }
  }

  // Inspect open subscriptions for this scope.
  // CA unique indexes (subscriptions_one_ca_live / subscriptions_one_ca_checkout) key on workspace_id only,
  // so CA lookups must NOT filter by user_id (another manager may have created the prior live subscription).
  // Personal unique indexes (subscriptions_one_personal_live / subscriptions_one_personal_checkout) key on user_id with workspace_id IS NULL.
  const openStatuses = ['created', 'authenticated', 'active', 'pending', 'halted', 'paused'];
  const baseOpenQuery = admin
    .from('subscriptions')
    .select('id,status,razorpay_subscription_id,current_period_end')
    .in('status', openStatuses);
  const openQuery = isCaPlan
    ? baseOpenQuery.eq('workspace_id', targetWorkspaceId)
    : baseOpenQuery.eq('user_id', targetUserId).is('workspace_id', null);
  const {data: openSubs, error: openSubsErr} = await openQuery;

  if (openSubsErr) {
    return reply({error: 'Could not inspect existing subscriptions.'}, 500);
  }

  const activeRazorpaySub = (openSubs || []).find(
    (s) => Boolean(s.razorpay_subscription_id) && ['active', 'authenticated', 'pending'].includes(s.status),
  );
  if (activeRazorpaySub) {
    return reply({
      error: 'User already has an active Razorpay subscription. Cancel or expire it before granting complimentary access.',
    }, 409);
  }

  const now = new Date();
  const periodEnd = addMonthsUtc(now, durationMonths);
  const nowIso = now.toISOString();
  const periodEndIso = periodEnd.toISOString();
  const grantMetadata = {
    grant_type: 'admin_complimentary',
    granted_by: user.id,
    granted_at: nowIso,
    duration_months: durationMonths,
    plan_code: plan.code,
  };

  const openIdsToClose = (openSubs || []).map((s) => s.id);
  if (openIdsToClose.length > 0) {
    const {error: closeErr} = await admin
      .from('subscriptions')
      .update({
        status: 'cancelled',
        cancel_at_period_end: true,
        updated_at: nowIso,
      })
      .in('id', openIdsToClose);
    if (closeErr) {
      return reply({error: 'Could not supersede prior open subscription record.'}, 500);
    }
  }

  const {data: insertedSub, error: insertSubErr} = await admin
    .from('subscriptions')
    .insert({
      user_id: targetUserId,
      workspace_id: isCaPlan ? targetWorkspaceId : null,
      plan_id: plan.id,
      billing_interval: subscriptionInterval,
      status: 'active',
      razorpay_subscription_id: null,
      razorpay_customer_id: null,
      current_period_start: nowIso,
      current_period_end: periodEndIso,
      cancel_at_period_end: true,
      metadata: grantMetadata,
    })
    .select('id,user_id,plan_id,status,current_period_start,current_period_end,cancel_at_period_end')
    .single();

  if (insertSubErr || !insertedSub) {
    return reply({error: 'Could not activate complimentary subscription.'}, 500);
  }

  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const {data: resetRows, error: resetErr} = await admin
    .from('document_usage')
    .update({quota_reset_at: nowIso})
    .eq('workspace_id', targetWorkspaceId)
    .eq('period_start', periodStart)
    .is('quota_reset_at', null)
    .select('document_id');

  const usageRowsReset = !resetErr && Array.isArray(resetRows) ? resetRows.length : 0;

  const {error: auditErr} = await admin.from('audit_logs').insert({
    workspace_id: targetWorkspaceId,
    actor_id: user.id,
    action: 'admin_grant_plan',
    entity_type: 'subscription',
    entity_id: insertedSub.id,
    metadata: {
      target_user_id: targetUserId,
      workspace_id: targetWorkspaceId,
      plan_family: plan.family,
      plan_code: plan.code,
      plan_id: plan.id,
      billing_interval: subscriptionInterval,
      duration_months: durationMonths,
      current_period_start: nowIso,
      current_period_end: periodEndIso,
      cancel_at_period_end: true,
      usage_rows_reset: usageRowsReset,
    },
  });

  return reply({
    ok: true,
    action: 'grant_plan',
    subscription: {
      id: insertedSub.id,
      userId: insertedSub.user_id,
      workspaceId: targetWorkspaceId,
      planFamily: plan.family,
      planCode: plan.code,
      planName: plan.name,
      status: insertedSub.status,
      currentPeriodStart: insertedSub.current_period_start,
      currentPeriodEnd: insertedSub.current_period_end,
      cancelAtPeriodEnd: insertedSub.cancel_at_period_end,
      uploadLimit: plan.upload_limit,
      pageLimit: plan.page_limit,
    },
    usageRowsReset,
    auditRecorded: !auditErr,
  });
}
