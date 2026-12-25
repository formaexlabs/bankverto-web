import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { indiaCalendarDate } from "@/lib/india";
import {
  mergeSubscriptionInsights,
  normalizeSubscriptionCounterparty,
  type RecurringInsightRow,
} from "@/lib/subscription-normalization";
import {
  classifyRecurringItem,
  expandBrokerName,
  resolveRecurringRail,
  type RecurringClassification,
  type SubscriptionStatus,
} from "@/lib/subscriptions/cancel-guides";
import SubscriptionsClient, {
  type PlanStatus,
  type SubscriptionCounts,
  type SubscriptionItem,
} from "./SubscriptionsClient";

/** Free workspaces see this many active subscriptions; the rest are counted but not sent to the browser. */
const FREE_VISIBLE_LIMIT = 3;

const MANDATE_TOKEN_RE = /\b(?:mandate|e-?mandate|auto\s?-?pay|nach|ecs|standing\s+instruction|umrn|upi)\b/i;

const VALID_CLASSIFICATIONS = new Set<RecurringClassification>([
  "subscription",
  "loan_emi",
  "brokerage_transfer",
  "unknown_recurring",
]);

function isStoppedStatus(status: string): boolean {
  return status === "revoked" || status === "cancelled" || status === "stopped_tracking";
}

function isPrimaryVisibleStatus(status: string): boolean {
  return status === "active" || status === "cancel_requested" || status === "charged_again";
}

export default async function SubscriptionsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: workspaceId } = await supabase.rpc("ensure_personal_workspace");
  if (!workspaceId) {
    return (
      <div className="workspace-card" role="alert">
        <h1 className="caldera-compact-heading">Subscriptions</h1>
        <p style={{ margin: "8px 0 12px" }}>Your Personal workspace could not be loaded, so subscriptions cannot be shown.</p>
        <Link href="/workspaces?choose=1" className="capsule-btn capsule-outline">
          View workspaces
        </Link>
      </div>
    );
  }

  // Best-effort reconciliation before reading; safely skipped if the new migration is not applied yet.
  await supabase
    .rpc("reconcile_personal_subscription_statuses", { p_workspace_id: workspaceId })
    .then(() => null, () => null);

  const today = indiaCalendarDate();
  const [{ data: tracked }, { data: insights }, { data: paidAccess, error: accessError }] = await Promise.all([
    supabase.from("recurring_subscriptions").select("*").eq("user_id", user.id).order("last_charged_at", { ascending: false }),
    supabase.rpc("get_personal_recurring_insights", { p_from: null, p_to: today }),
    // Entitlement is evaluated for the active Personal workspace ID, the same way as the subscription calendar.
    supabase.rpc("has_plan_feature", {
      p_user_id: user.id,
      p_workspace_id: workspaceId,
      p_feature_key: "subscription_calendar",
    }),
  ]);

  const planStatus: PlanStatus = accessError ? "unverified" : paidAccess === true ? "paid" : "free";
  const byName = new Map<string, SubscriptionItem>();
  const suppressedKeys = new Set<string>();

  for (const t of tracked || []) {
    const rawName = String(t.display_name || "");
    const norm = normalizeSubscriptionCounterparty(rawName);
    const patternKey = t.merchant_pattern_key ? String(t.merchant_pattern_key).toUpperCase() : norm.canonicalKey;
    const status = String(t.status || "active") as SubscriptionStatus;
    if (isStoppedStatus(status)) {
      suppressedKeys.add(patternKey);
      suppressedKeys.add(norm.canonicalKey);
    }
    const evidence = `${rawName} ${t.merchant_pattern_key || ""}`;
    const storedClass =
      typeof t.classification === "string" && VALID_CLASSIFICATIONS.has(t.classification as RecurringClassification)
        ? (t.classification as RecurringClassification)
        : null;
    const classification = storedClass ?? classifyRecurringItem(rawName, { evidence, storedRail: t.payment_rail });
    byName.set(`${patternKey}::${String(t.currency || "INR").toUpperCase()}`, {
      id: t.id,
      display_name: expandBrokerName(rawName),
      match_name: rawName,
      billing_cycle: t.billing_cycle,
      average_amount: String(t.average_amount),
      currency: t.currency,
      payment_rail: resolveRecurringRail(rawName, classification, t.payment_rail, evidence),
      classification,
      last_charged_at: t.last_charged_at,
      next_expected_at: t.next_expected_at,
      status,
      cancel_requested_at: t.cancel_requested_at ?? null,
      expected_end_date: t.expected_end_date ?? null,
      verified_stopped_at: t.verified_stopped_at ?? null,
      charged_again_at: t.charged_again_at ?? null,
    });
  }

  // Normalization strips rail prefixes such as "UPI Mandate", so record mandate evidence from the raw names first.
  const rawEvidenceByKey = new Map<string, string>();
  for (const row of (insights ?? []) as RecurringInsightRow[]) {
    const raw = String(row.merchant_name || "");
    const key = normalizeSubscriptionCounterparty(raw).canonicalKey;
    if (MANDATE_TOKEN_RE.test(raw)) {
      const prev = rawEvidenceByKey.get(key) ?? "";
      rawEvidenceByKey.set(key, `${prev} ${raw}`.trim());
    }
  }

  const normalizedInsights = mergeSubscriptionInsights((insights ?? []) as RecurringInsightRow[], suppressedKeys);
  for (const ins of normalizedInsights) {
    const rawName = String(ins.merchant_name || "");
    const norm = normalizeSubscriptionCounterparty(rawName);
    const mapKey = `${norm.canonicalKey}::${String(ins.currency || "INR").toUpperCase()}`;
    if (!norm.canonicalKey || byName.has(mapKey)) continue;
    const days = Number(ins.interval_days || 30);
    const cycle = days > 300 ? "yearly" : days > 75 ? "quarterly" : "monthly";
    const evidence = rawEvidenceByKey.get(norm.canonicalKey) ?? "";
    const classification = classifyRecurringItem(rawName, {
      evidence,
      isSubscriptionHint: Boolean(ins.is_subscription),
    });
    byName.set(mapKey, {
      id: null,
      display_name: expandBrokerName(rawName),
      match_name: rawName,
      billing_cycle: cycle,
      average_amount: String(ins.average_amount),
      currency: ins.currency || "INR",
      payment_rail: resolveRecurringRail(rawName, classification, null, evidence),
      classification,
      last_charged_at: ins.latest_date,
      next_expected_at: null,
      status: "active",
      cancel_requested_at: null,
      expected_end_date: null,
      verified_stopped_at: null,
      charged_again_at: null,
    });
  }

  const all = [...byName.values()];
  const activeAll = all.filter((i) => isPrimaryVisibleStatus(i.status));
  const inactive = all.filter((i) => !isPrimaryVisibleStatus(i.status));
  // Anything that is not verified as paid is limited, so a failed check can never widen access.
  const limited = planStatus !== "paid";
  const visibleActive = limited ? activeAll.slice(0, FREE_VISIBLE_LIMIT) : activeAll;
  const counts: SubscriptionCounts = {
    totalActive: activeAll.length,
    visibleActive: visibleActive.length,
    lockedActive: activeAll.length - visibleActive.length,
  };

  return <SubscriptionsClient initialItems={[...visibleActive, ...inactive]} planStatus={planStatus} counts={counts} />;
}
