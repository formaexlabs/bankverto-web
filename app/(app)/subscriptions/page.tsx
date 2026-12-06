import { createClient } from "@/lib/supabase/server";
import { indiaCalendarDate } from "@/lib/india";
import SubscriptionsClient, { type SubscriptionItem } from "./SubscriptionsClient";

export default async function SubscriptionsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const today = indiaCalendarDate();
  const [{ data: tracked }, { data: insights }, { data: entitlements }] = await Promise.all([
    supabase.from("recurring_subscriptions").select("*").eq("user_id", user.id).order("last_charged_at", { ascending: false }),
    supabase.rpc("get_personal_recurring_insights", { p_from: null, p_to: today }),
    supabase.rpc("get_effective_personal_entitlements", { p_user_id: user.id }),
  ]);

  const planCode = Array.isArray(entitlements) ? entitlements[0]?.plan_code ?? "personal_free" : "personal_free";
  const byName = new Map<string, SubscriptionItem>();

  for (const t of tracked || []) {
    byName.set(t.display_name.toLowerCase(), {
      id: t.id,
      display_name: t.display_name,
      billing_cycle: t.billing_cycle,
      average_amount: String(t.average_amount),
      currency: t.currency,
      payment_rail: t.payment_rail || "UPI AutoPay",
      last_charged_at: t.last_charged_at,
      next_expected_at: t.next_expected_at,
      status: t.status,
    });
  }

  for (const ins of insights || []) {
    const key = String(ins.merchant_name || "").toLowerCase();
    if (!key || byName.has(key)) continue;
    const days = Number(ins.interval_days || 30);
    const cycle = days > 300 ? "yearly" : days > 75 ? "quarterly" : "monthly";
    byName.set(key, {
      id: null,
      display_name: ins.merchant_name,
      billing_cycle: cycle,
      average_amount: String(ins.average_amount),
      currency: ins.currency || "INR",
      payment_rail: "UPI AutoPay",
      last_charged_at: ins.latest_date,
      next_expected_at: null,
      status: "active",
    });
  }

  return <SubscriptionsClient initialItems={[...byName.values()]} planCode={planCode} />;
}
