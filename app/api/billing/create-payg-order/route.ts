import type {BillingPrice} from '@/lib/currencies';
import {liveBillingReadiness} from '@/lib/billing-readiness';
import {billingBridge,billingBridgeConfigured} from '@/lib/billing-bridge';
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createRazorpayOrder, razorpayKeyId } from "@/lib/razorpay";

const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{16,128}$/;

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
  if (!IDEMPOTENCY_KEY_RE.test(idempotencyKey)) {
    return NextResponse.json({ error: "A valid Idempotency-Key header is required." }, { status: 400 });
  }

  const body = await request.json().catch(() => null) as {
    packCode?: unknown;
    currency?: unknown;
    expectedAmountMinor?: unknown;
    workspaceId?: unknown;
  } | null;
  if (typeof body?.packCode !== "string") {
    return NextResponse.json({ error: "Invalid pack" }, { status: 400 });
  }

  const currency = body.currency === undefined ? "INR" : body.currency;
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
    return NextResponse.json({ error: "Invalid billing currency." }, { status: 400 });
  }

  const { data: pack } = await supabase
    .from("payg_packs")
    .select("id,code,name,pages,amount_inr_paise,workspace_type,active")
    .eq("code", body.packCode)
    .eq("active", true)
    .single();
  if (!pack) return NextResponse.json({ error: "Pack not found" }, { status: 404 });

  const packType = pack.workspace_type === "personal" ? "personal" : "ca";
  const requestedWorkspaceId =
    new URL(request.url).searchParams.get("workspaceId") ||
    (typeof body.workspaceId === "string" ? body.workspaceId : null);

  let workspaceId = "";
  let activeSubQuery = supabase
    .from("subscriptions")
    .select("id,billing_plans(code,family)")
    .eq("status", "active")
    .gt("current_period_end", new Date().toISOString())
    .limit(1);

  if (packType === "personal") {
    const { data: personalWorkspace, error: wsError } = await supabase
      .from("workspaces")
      .select("id,owner_id,workspace_type")
      .eq("owner_id", user.id)
      .eq("workspace_type", "personal")
      .is("deleted_at", null)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (wsError || !personalWorkspace) {
      return NextResponse.json({ error: "Personal workspace not found." }, { status: 404 });
    }
    if (requestedWorkspaceId && requestedWorkspaceId !== personalWorkspace.id) {
      return NextResponse.json({ error: "PAYG pack does not match the selected workspace." }, { status: 403 });
    }
    workspaceId = personalWorkspace.id;
    activeSubQuery = activeSubQuery.eq("user_id", user.id).is("workspace_id", null);
  } else {
    const { data: caWorkspaces, error: caError } = await supabase.rpc("get_user_ca_workspaces");
    if (caError || !caWorkspaces?.length) {
      return NextResponse.json({ error: "PAYG pages are available only for a CA Workspace." }, { status: 403 });
    }
    const managers = caWorkspaces.filter((w: { role: string }) => w.role === "admin" || w.role === "owner");
    if (!managers.length) {
      return NextResponse.json({ error: "Only CA workspace owners or admins can purchase PAYG pages." }, { status: 403 });
    }
    const workspace = requestedWorkspaceId
      ? managers.find((w: { workspace_id: string }) => w.workspace_id === requestedWorkspaceId)
      : managers[0];
    if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    workspaceId = workspace.workspace_id;
    activeSubQuery = activeSubQuery.eq("workspace_id", workspaceId);
  }

  const { data: activeSub } = await activeSubQuery.maybeSingle();
  const planObj = activeSub
    ? (Array.isArray(activeSub.billing_plans) ? activeSub.billing_plans[0] : activeSub.billing_plans) as { code?: string; family?: string } | null
    : null;
  if (!activeSub || planObj?.code === "personal_free" || planObj?.code === "ca_free") {
    return NextResponse.json(
      {
        error: packType === "personal"
          ? "An active Personal Plus or Pro subscription is required before purchasing extra pages."
          : "An active paid CA subscription is required before purchasing PAYG pages.",
        code: "paid_plan_required",
      },
      { status: 403 },
    );
  }

  if (!liveBillingReadiness().ready) {
    return NextResponse.json({ error: "Live checkout is temporarily unavailable.", code: "billing_configuration_pending" }, { status: 503 });
  }
  if (!billingBridgeConfigured()) {
    return NextResponse.json({ error: "Trusted billing bridge configuration is incomplete." }, { status: 503 });
  }

  let claim: { payment_id: string; provider_id?: string | null; idempotent?: boolean; billing_price?: BillingPrice };
  try {
    claim = await billingBridge({
      action: "reserve_payg",
      actor_id: user.id,
      workspace_id: workspaceId,
      pack_id: pack.id,
      ...(currency !== "INR" ? { currency } : {}),
      idempotency_key: idempotencyKey,
    });
  } catch {
    return NextResponse.json({ error: "Could not reserve this PAYG payment. Retry with the same Idempotency-Key." }, { status: 409 });
  }

  const price = claim.billing_price || (currency === "INR" ? { currency, amount_minor: pack.amount_inr_paise } : null);
  if (!price) return NextResponse.json({ error: "Currency pricing was not confirmed." }, { status: 503 });
  if (body.expectedAmountMinor !== undefined && body.expectedAmountMinor !== price.amount_minor) {
    return NextResponse.json({ error: "The price changed. Refresh pricing before continuing." }, { status: 409 });
  }
  if (claim.provider_id) {
    try {
      return NextResponse.json({
        keyId: razorpayKeyId(),
        orderId: String(claim.provider_id),
        paymentTransactionId: claim.payment_id,
        pack: { code: pack.code, name: pack.name, pages: pack.pages, amountPaise: price.amount_minor, currency: price.currency, workspaceType: packType },
        idempotent: true,
      });
    } catch {
      return NextResponse.json({ error: "Payment provider configuration is incomplete." }, { status: 503 });
    }
  }
  if (claim.idempotent) {
    let resolvedOrderId: string | null = null;
    for (let poll = 0; poll < 4 && !resolvedOrderId; poll++) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      const { data: refreshed } = await supabase
        .from("payment_transactions")
        .select("razorpay_order_id")
        .eq("id", claim.payment_id)
        .maybeSingle();
      if (refreshed?.razorpay_order_id) resolvedOrderId = String(refreshed.razorpay_order_id);
    }
    if (resolvedOrderId) {
      try {
        return NextResponse.json({
          keyId: razorpayKeyId(),
          orderId: resolvedOrderId,
          paymentTransactionId: claim.payment_id,
          pack: { code: pack.code, name: pack.name, pages: pack.pages, amountPaise: price.amount_minor, currency: price.currency, workspaceType: packType },
          idempotent: true,
        });
      } catch {
        return NextResponse.json({ error: "Payment provider configuration is incomplete." }, { status: 503 });
      }
    }
    return NextResponse.json({ error: "This PAYG payment request is already being created. Please retry shortly with the same Idempotency-Key." }, { status: 409 });
  }

  try {
    const order = await createRazorpayOrder({
      amountPaise: price.amount_minor,
      currency: price.currency,
      receipt: `bv_${claim.payment_id.replace(/-/g, "").slice(0, 32)}`,
      notes: {
        bankverto_user_id: user.id,
        bankverto_workspace_id: workspaceId,
        bankverto_workspace_type: packType,
        bankverto_pack_code: pack.code,
        bankverto_payment_transaction_id: claim.payment_id,
      },
    });
    if (!order?.id) throw new Error("provider_order_missing");
    await billingBridge({
      action: "set_payg_order",
      actor_id: user.id,
      payment_id: claim.payment_id,
      provider_id: String(order.id),
    });
    return NextResponse.json({
      keyId: razorpayKeyId(),
      orderId: String(order.id),
      paymentTransactionId: claim.payment_id,
      pack: { code: pack.code, name: pack.name, pages: pack.pages, amountPaise: price.amount_minor, currency: price.currency, workspaceType: packType },
    });
  } catch {
    return NextResponse.json({ error: "Could not create payment order. Please retry with the same Idempotency-Key." }, { status: 502 });
  }
}
