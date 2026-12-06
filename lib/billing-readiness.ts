type Configuration = Record<string, string | undefined>;

/** Technical checkout controls aligned to the 15-variable environment schema. */
export function liveBillingReadiness(env: Configuration = process.env) {
  const value = (key: string) => (env[key] || "").trim();
  const missing: string[] = [];
  const keyId = value("RAZORPAY_KEY_ID") || value("NEXT_PUBLIC_RAZORPAY_KEY_ID");
  if (!/^rzp_(live|test)_[A-Za-z0-9]+$/.test(keyId)) {
    missing.push("Razorpay public key");
  }
  if (!value("RAZORPAY_KEY_SECRET")) missing.push("Razorpay server secret");
  if (!value("RAZORPAY_WEBHOOK_SECRET")) missing.push("Webhook signing secret");
  try {
    const rawUrl = value("NEXT_PUBLIC_SUPABASE_URL").replace(/\/+$/, "");
    const endpoint = new URL(rawUrl);
    if (
      endpoint.protocol !== "https:" ||
      endpoint.username ||
      endpoint.password ||
      endpoint.pathname !== "/" ||
      endpoint.search ||
      endpoint.hash ||
      !value("SUPABASE_SERVICE_ROLE_KEY")
    ) {
      throw new Error();
    }
  } catch {
    missing.push("Supabase billing database");
  }
  return { ready: missing.length === 0, missing };
}
