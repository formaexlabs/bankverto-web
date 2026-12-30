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

type GrantPlanRequest = {
  userIdentifier?: unknown;
  planCode?: unknown;
  durationMonths?: unknown;
};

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

  let body: GrantPlanRequest;
  try {
    body = (await request.json()) as GrantPlanRequest;
  } catch {
    return reply({error: 'Invalid JSON request body.'}, 400);
  }

  const rawIdentifier = typeof body.userIdentifier === 'string' ? body.userIdentifier.trim() : '';
  if (!rawIdentifier) {
    return reply({error: 'Enter a user UUID or email address.'}, 400);
  }

  const planCode = typeof body.planCode === 'string' && body.planCode.trim()
    ? body.planCode.trim()
    : 'personal_pro';
  if (!ALLOWED_PERSONAL_PLANS.has(planCode)) {
    return reply({error: 'Unsupported personal plan code.'}, 400);
  }

  const durationMonths = body.durationMonths === undefined ? 1 : Number(body.durationMonths);
  if (!Number.isInteger(durationMonths) || durationMonths < 1 || durationMonths > 24) {
    return reply({error: 'Duration must be an integer between 1 and 24 months.'}, 400);
  }

  const admin = createServiceAdmin(AbortSignal.timeout(30000));

  // 1. Resolve target user by UUID or email.
  let targetUserId: string | null = null;
  let targetEmail: string | null = null;

  if (UUID_RE.test(rawIdentifier)) {
    const {data: authUserRes, error: authUserErr} = await admin.auth.admin.getUserById(rawIdentifier);
    if (authUserErr || !authUserRes?.user) {
      return reply({error: 'Target user not found.'}, 404);
    }
    targetUserId = authUserRes.user.id;
    targetEmail = authUserRes.user.email ?? null;
  } else {
    const normalizedEmail = rawIdentifier.toLowerCase();
    const perPage = 1000;
    const maxPages = 20;
    let matchedUser: {id: string; email?: string | null} | null = null;

    for (let page = 1; page <= maxPages; page++) {
      const {data: listRes, error: listErr} = await admin.auth.admin.listUsers({page, perPage});
      if (listErr || !listRes) {
        return reply({error: 'Could not look up user by email.'}, 500);
      }
      const users = Array.isArray(listRes.users) ? listRes.users : [];
      const found = users.find((u) => typeof u.email === 'string' && u.email.trim().toLowerCase() === normalizedEmail);
      if (found) {
        matchedUser = {id: found.id, email: found.email ?? normalizedEmail};
        break;
      }
      if (users.length < perPage) break;
    }

    if (!matchedUser?.id) {
      return reply({error: 'No user found with that email address.'}, 404);
    }
    targetUserId = matchedUser.id;
    targetEmail = matchedUser.email ?? normalizedEmail;
  }

  // 2. Resolve billing plan.
  const {data: plan, error: planErr} = await admin
    .from('billing_plans')
    .select('id,code,name,family,billing_interval,upload_limit,page_limit,active')
    .eq('code', planCode)
    .maybeSingle();

  if (planErr || !plan) {
    return reply({error: 'Billing plan not found.'}, 404);
  }
  if (plan.family !== 'personal' || !plan.active) {
    return reply({error: 'Selected plan is not an active Personal plan.'}, 400);
  }

  // 3. Locate or create the target user's Personal workspace cleanly per schema rules.
  let personalWorkspaceId: string | null = null;
  const {data: existingWs, error: wsLookupErr} = await admin
    .from('workspaces')
    .select('id')
    .eq('owner_id', targetUserId)
    .eq('workspace_type', 'personal')
    .order('created_at', {ascending: true})
    .limit(1)
    .maybeSingle();

  if (wsLookupErr) {
    return reply({error: 'Could not look up Personal workspace.'}, 500);
  }

  if (existingWs?.id) {
    personalWorkspaceId = existingWs.id;
  } else {
    const {data: createdWs, error: wsCreateErr} = await admin
      .from('workspaces')
      .insert({name: 'Personal', owner_id: targetUserId, workspace_type: 'personal'})
      .select('id')
      .single();

    if (wsCreateErr || !createdWs?.id) {
      // Handle race with workspaces_one_personal_per_owner unique index
      const {data: retryWs} = await admin
        .from('workspaces')
        .select('id')
        .eq('owner_id', targetUserId)
        .eq('workspace_type', 'personal')
        .order('created_at', {ascending: true})
        .limit(1)
        .maybeSingle();
      if (!retryWs?.id) {
        return reply({error: 'Could not create Personal workspace for target user.'}, 500);
      }
      personalWorkspaceId = retryWs.id;
    } else {
      personalWorkspaceId = createdWs.id;
    }
  }

  const {error: memberErr} = await admin
    .from('workspace_members')
    .upsert(
      {workspace_id: personalWorkspaceId, user_id: targetUserId, role: 'user'},
      {onConflict: 'workspace_id,user_id', ignoreDuplicates: true},
    );
  if (memberErr) {
    return reply({error: 'Could not verify Personal workspace membership.'}, 500);
  }

  // 4. Inspect any open personal subscriptions so we respect subscriptions_one_personal_open
  //    without colliding with an active Razorpay subscription.
  const openStatuses = ['created', 'authenticated', 'active', 'pending', 'halted', 'paused'];
  const {data: openSubs, error: openSubsErr} = await admin
    .from('subscriptions')
    .select('id,status,razorpay_subscription_id,current_period_end')
    .eq('user_id', targetUserId)
    .is('workspace_id', null)
    .in('status', openStatuses);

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
  const subscriptionInterval = plan.billing_interval === 'yearly' ? 'yearly' : 'monthly';
  const grantMetadata = {
    grant_type: 'admin_complimentary',
    granted_by: user.id,
    granted_at: nowIso,
    duration_months: durationMonths,
    plan_code: plan.code,
  };

  // Close any stale/abandoned 'created' or prior complimentary open rows before inserting/updating.
  const openIdsToClose = (openSubs || []).map((s) => s.id);
  let subscriptionId: string | null = null;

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
      workspace_id: null,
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
  subscriptionId = insertedSub.id;

  // 5. Stamp quota_reset_at on any current-month document_usage rows for this Personal workspace
  //    so the user starts with their full Personal Pro page allowance.
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const {data: resetRows, error: resetErr} = await admin
    .from('document_usage')
    .update({quota_reset_at: nowIso})
    .eq('workspace_id', personalWorkspaceId)
    .eq('period_start', periodStart)
    .is('quota_reset_at', null)
    .select('document_id');

  const usageRowsReset = !resetErr && Array.isArray(resetRows) ? resetRows.length : 0;

  // 6. Record audit log entry.
  const {error: auditErr} = await admin.from('audit_logs').insert({
    workspace_id: personalWorkspaceId,
    actor_id: user.id,
    action: 'admin_grant_plan',
    entity_type: 'subscription',
    entity_id: subscriptionId,
    metadata: {
      target_user_id: targetUserId,
      target_email: targetEmail,
      personal_workspace_id: personalWorkspaceId,
      plan_code: plan.code,
      plan_id: plan.id,
      duration_months: durationMonths,
      current_period_start: nowIso,
      current_period_end: periodEndIso,
      cancel_at_period_end: true,
      usage_rows_reset: usageRowsReset,
    },
  });

  return reply({
    ok: true,
    subscription: {
      id: insertedSub.id,
      userId: insertedSub.user_id,
      email: targetEmail,
      workspaceId: personalWorkspaceId,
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
