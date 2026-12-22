import { NextResponse } from "next/server";
import { personalWorkspaceContext } from "@/lib/personal-workspace-context";
import { indiaCalendarDate } from "@/lib/india";
import {
  mergeSubscriptionInsights,
  normalizeSubscriptionCounterparty,
  type RecurringInsightRow,
} from "@/lib/subscription-normalization";

export async function GET() {
  const ctx = await personalWorkspaceContext();
  if ("error" in ctx) return ctx.error;

  const today = indiaCalendarDate();
  const [{ data: tracked, error: trackedErr }, { data: insights, error: insightsErr }, { data: paidAccess, error: accessError }] =
    await Promise.all([
      ctx.s
        .from("recurring_subscriptions")
        .select("*")
        .eq("user_id", ctx.user.id)
        .order("last_charged_at", { ascending: false }),
      ctx.s.rpc("get_personal_recurring_insights", { p_from: null, p_to: today }),
      // Entitlement is evaluated for the active Personal workspace ID resolved by personalWorkspaceContext().
      ctx.s.rpc("has_plan_feature", {
        p_user_id: ctx.user.id,
        p_workspace_id: ctx.workspaceId,
        p_feature_key: "subscription_calendar",
      }),
    ]);

  if (trackedErr && insightsErr) {
    return NextResponse.json({ error: "Could not load subscriptions." }, { status: 503 });
  }

  const planStatus = accessError ? "unverified" : paidAccess === true ? "paid" : "free";
  const suppressedKeys = new Set<string>();
  for (const row of tracked ?? []) {
    if (row.status === "revoked" || row.status === "cancelled") {
      if (row.merchant_pattern_key) suppressedKeys.add(String(row.merchant_pattern_key).toUpperCase());
      if (row.display_name) suppressedKeys.add(normalizeSubscriptionCounterparty(String(row.display_name)).canonicalKey);
    }
  }
  const normalizedInsights = mergeSubscriptionInsights((insights ?? []) as RecurringInsightRow[], suppressedKeys);
  return NextResponse.json({
    tracked: tracked ?? [],
    insights: normalizedInsights,
    workspaceId: ctx.workspaceId,
    planStatus,
  });
}

// Writes require the same workspace-scoped entitlement that GET reports. Fails closed.
async function subscriptionWriteDenial(ctx: Exclude<Awaited<ReturnType<typeof personalWorkspaceContext>>, { error: unknown }>) {
  const { data, error } = await ctx.s.rpc("has_plan_feature", {
    p_user_id: ctx.user.id,
    p_workspace_id: ctx.workspaceId,
    p_feature_key: "subscription_calendar",
  });
  if (error) return NextResponse.json({ error: "Could not check your plan. Please retry." }, { status: 503 });
  if (data !== true) {
    return NextResponse.json(PLAN_REQUIRED, { status: 403 });
  }
  return null;
}

const PLAN_REQUIRED = { error: "Managing subscription tracking requires a paid plan.", code: "plan_required" };

function subscriptionWriteError(error: { code?: string; message?: string }, fallback: string) {
  if (error.message?.includes("plan_required")) return NextResponse.json(PLAN_REQUIRED, { status: 403 });
  if (error.code === "42501") return NextResponse.json({ error: fallback }, { status: 403 });
  if (error.code === "P0002") return NextResponse.json({ error: "Subscription not found." }, { status: 404 });
  if (error.code === "22023") return NextResponse.json({ error: "Invalid subscription details." }, { status: 400 });
  // PGRST202: the database function has not been deployed yet.
  return NextResponse.json({ error: fallback }, { status: error.code === "PGRST202" ? 503 : 500 });
}

export async function POST(request: Request) {
  const ctx = await personalWorkspaceContext();
  if ("error" in ctx) return ctx.error;
  const denied = await subscriptionWriteDenial(ctx);
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as {
    subscriptionId?: string;
    merchantName?: string;
    amount?: number;
    currency?: string;
    lastChargedAt?: string;
    paymentRail?: string;
    reason?: string;
  } | null;

  const subscriptionId = body?.subscriptionId || null;
  const merchant = body?.merchantName ? normalizeSubscriptionCounterparty(body.merchantName) : null;
  if (!subscriptionId && !merchant) {
    return NextResponse.json({ error: "Subscription ID is required." }, { status: 400 });
  }

  // The database function repeats the ownership and plan checks; users cannot write the tables directly.
  const { data, error } = await ctx.s.rpc("stop_personal_subscription", {
    p_workspace_id: ctx.workspaceId,
    p_subscription_id: subscriptionId,
    p_merchant_key: merchant?.canonicalKey ?? null,
    p_display_name: merchant?.displayName ?? null,
    p_amount: Number(body?.amount ?? 0),
    p_currency: body?.currency ?? "INR",
    p_last_charged_at: body?.lastChargedAt ?? indiaCalendarDate(),
    // Never invent a rail: an unspecified rail is stored as unknown rather than as a mandate.
    p_payment_rail: typeof body?.paymentRail === "string" ? body.paymentRail : null,
    p_reason: body?.reason ?? null,
  });
  if (error) return subscriptionWriteError(error, "Could not stop tracking this subscription.");
  return NextResponse.json({ ok: true, revoked: true, subscriptionId: data });
}

export async function PATCH(request: Request) {
  const ctx = await personalWorkspaceContext();
  if ("error" in ctx) return ctx.error;
  const denied = await subscriptionWriteDenial(ctx);
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as { subscriptionId?: string } | null;
  if (!body?.subscriptionId) {
    return NextResponse.json({ error: "Subscription ID is required." }, { status: 400 });
  }

  const { error } = await ctx.s.rpc("resume_personal_subscription", {
    p_workspace_id: ctx.workspaceId,
    p_subscription_id: body.subscriptionId,
  });
  if (error) return subscriptionWriteError(error, "Could not restore subscription.");
  return NextResponse.json({ ok: true, restored: true });
}
