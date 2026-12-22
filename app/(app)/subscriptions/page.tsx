import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { indiaCalendarDate } from "@/lib/india";
import {
  mergeSubscriptionInsights,
  normalizeSubscriptionCounterparty,
  type RecurringInsightRow,
} from "@/lib/subscription-normalization";
import SubscriptionsClient, {
  type PlanStatus,
  type SubscriptionCounts,
  type SubscriptionItem,
} from "./SubscriptionsClient";

/** Free workspaces see this many active subscriptions; the rest are counted but not sent to the browser. */
const FREE_VISIBLE_LIMIT = 3;

/**
 * Brokerage funding (UPI/IMPS transfers into a trading account) is a one-off transfer, not a mandate.
 * Matching is anchored to the start of the counterparty name so "Dhanlaxmi Bank" is not a match.
 */
const BROKERAGE_RE = /^(?:fyers|raise|zerodha|groww|upstox|dhan|angel(?:\s+(?:one|broking))?)\b/i;
/** A rail is only reported as a mandate when the narration itself carries one of these tokens. */
const MANDATE_TOKEN_RE = /\b(?:mandate|e-?mandate|auto\s?-?pay|nach|ecs|standing\s+instruction|umrn)\b/i;
const NACH_TOKEN_RE = /\b(?:nach|ecs)\b/i;

const DEFAULT_RAIL = "UPI AutoPay";
const BROKERAGE_RAIL = "Brokerage funding";

function expandBrokerName(name: string): string {
  // Statement narrations truncate "... Securities" to "... Se"; only expand when the broker is unambiguous.
  if (BROKERAGE_RE.test(name) && /\sSe$/i.test(name)) return name.replace(/\sSe$/i, " Securities");
  return name;
}

function resolveRail(name: string, storedRail: string | null | undefined, evidence: string): string {
  const explicitStored = storedRail && storedRail !== DEFAULT_RAIL ? storedRail : null;
  if (!BROKERAGE_RE.test(name)) return storedRail || DEFAULT_RAIL;
  if (explicitStored) return explicitStored;
  if (MANDATE_TOKEN_RE.test(evidence)) return NACH_TOKEN_RE.test(evidence) ? "NACH / e-mandate" : DEFAULT_RAIL;
  return BROKERAGE_RAIL;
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
    const norm = normalizeSubscriptionCounterparty(String(t.display_name || ""));
    // The stored pattern key was derived from the original narration; it is the stable identity.
    const patternKey = t.merchant_pattern_key ? String(t.merchant_pattern_key).toUpperCase() : norm.canonicalKey;
    if (t.status === "revoked" || t.status === "cancelled") {
      suppressedKeys.add(patternKey);
      suppressedKeys.add(norm.canonicalKey);
    }
    byName.set(`${patternKey}::${String(t.currency || "INR").toUpperCase()}`, {
      id: t.id,
      display_name: expandBrokerName(String(t.display_name || "")),
      match_name: String(t.display_name || ""),
      billing_cycle: t.billing_cycle,
      average_amount: String(t.average_amount),
      currency: t.currency,
      payment_rail: resolveRail(String(t.display_name || ""), t.payment_rail, `${t.display_name || ""} ${t.merchant_pattern_key || ""}`),
      last_charged_at: t.last_charged_at,
      next_expected_at: t.next_expected_at,
      status: t.status,
    });
  }

  // Normalization strips rail prefixes such as "UPI Mandate", so record mandate evidence from the raw names first.
  const mandateKeys = new Set<string>();
  for (const row of (insights ?? []) as RecurringInsightRow[]) {
    const raw = String(row.merchant_name || "");
    if (MANDATE_TOKEN_RE.test(raw)) mandateKeys.add(normalizeSubscriptionCounterparty(raw).canonicalKey);
  }

  const normalizedInsights = mergeSubscriptionInsights((insights ?? []) as RecurringInsightRow[], suppressedKeys);
  for (const ins of normalizedInsights) {
    const norm = normalizeSubscriptionCounterparty(String(ins.merchant_name || ""));
    const mapKey = `${norm.canonicalKey}::${String(ins.currency || "INR").toUpperCase()}`;
    if (!norm.canonicalKey || byName.has(mapKey)) continue;
    const days = Number(ins.interval_days || 30);
    const cycle = days > 300 ? "yearly" : days > 75 ? "quarterly" : "monthly";
    byName.set(mapKey, {
      id: null,
      display_name: expandBrokerName(String(ins.merchant_name || "")),
      match_name: String(ins.merchant_name || ""),
      billing_cycle: cycle,
      average_amount: String(ins.average_amount),
      currency: ins.currency || "INR",
      payment_rail: resolveRail(String(ins.merchant_name || ""), null, mandateKeys.has(norm.canonicalKey) ? "mandate" : ""),
      last_charged_at: ins.latest_date,
      next_expected_at: null,
      status: "active",
    });
  }

  const all = [...byName.values()];
  const activeAll = all.filter((i) => i.status === "active");
  const inactive = all.filter((i) => i.status !== "active");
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
