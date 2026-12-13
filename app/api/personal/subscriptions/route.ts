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
  const [{ data: tracked, error: trackedErr }, { data: insights, error: insightsErr }, { data: entitlements }] =
    await Promise.all([
      ctx.s
        .from("recurring_subscriptions")
        .select("*")
        .eq("user_id", ctx.user.id)
        .order("last_charged_at", { ascending: false }),
      ctx.s.rpc("get_personal_recurring_insights", { p_from: null, p_to: today }),
      ctx.s.rpc("get_effective_personal_entitlements", { p_user_id: ctx.user.id }),
    ]);

  if (trackedErr && insightsErr) {
    return NextResponse.json({ error: "Could not load subscriptions." }, { status: 503 });
  }

  const planCode = Array.isArray(entitlements) ? entitlements[0]?.plan_code ?? "personal_free" : "personal_free";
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
    planCode,
  });
}

export async function POST(request: Request) {
  const ctx = await personalWorkspaceContext();
  if ("error" in ctx) return ctx.error;

  const body = (await request.json().catch(() => null)) as {
    subscriptionId?: string;
    merchantName?: string;
    amount?: number;
    currency?: string;
    lastChargedAt?: string;
    paymentRail?: string;
    reason?: string;
  } | null;

  let subscriptionId = body?.subscriptionId;

  if (!subscriptionId && body?.merchantName) {
    const normalized = normalizeSubscriptionCounterparty(body.merchantName);
    const { data: upserted, error: upsertErr } = await ctx.s
      .from("recurring_subscriptions")
      .upsert(
        {
          user_id: ctx.user.id,
          workspace_id: ctx.workspaceId,
          merchant_pattern_key: normalized.canonicalKey,
          display_name: normalized.displayName,
          billing_cycle: "monthly",
          average_amount: Number(body.amount ?? 0),
          currency: body.currency ?? "INR",
          last_charged_at: body.lastChargedAt ?? indiaCalendarDate(),
          payment_rail: body.paymentRail ?? "UPI AutoPay",
          status: "active",
        },
        { onConflict: "user_id,merchant_pattern_key" },
      )
      .select("id")
      .single();
    if (upsertErr || !upserted) {
      return NextResponse.json({ error: "Could not prepare subscription for revocation." }, { status: 500 });
    }
    subscriptionId = upserted.id;
  }

  if (!subscriptionId) {
    return NextResponse.json({ error: "Subscription ID is required." }, { status: 400 });
  }

  const { error } = await ctx.s.rpc("revoke_personal_subscription", {
    p_subscription_id: subscriptionId,
    p_reason: body?.reason ?? null,
  });

  if (error) {
    return NextResponse.json({ error: "Could not revoke subscription." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, revoked: true });
}

export async function PATCH(request: Request) {
  const ctx = await personalWorkspaceContext();
  if ("error" in ctx) return ctx.error;

  const body = (await request.json().catch(() => null)) as { subscriptionId?: string } | null;
  if (!body?.subscriptionId) {
    return NextResponse.json({ error: "Subscription ID is required." }, { status: 400 });
  }

  const { error } = await ctx.s.rpc("restore_personal_subscription", {
    p_subscription_id: body.subscriptionId,
  });
  if (error) {
    return NextResponse.json({ error: "Could not restore subscription." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, restored: true });
}
