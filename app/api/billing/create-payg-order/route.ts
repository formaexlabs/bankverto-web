import {adminClientConfigured,createAdminClient} from '@/lib/supabase/admin';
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

  const body = await request.json().catch(() => null) as { packCode?: unknown } | null;
  if (typeof body?.packCode !== "string") return NextResponse.json({ error: "Invalid pack" }, { status: 400 });

  const { data: pack } = await supabase
    .from("payg_packs")
    .select("id,code,name,pages,amount_inr_paise,active")
    .eq("code", body.packCode)
    .eq("active", true)
    .single();
  if (!pack) return NextResponse.json({ error: "Pack not found" }, { status: 404 });

  const { data: caWorkspaces, error: caError } = await supabase.rpc("get_user_ca_workspaces");
  if (caError || !caWorkspaces?.length) {
    return NextResponse.json({ error: "PAYG pages are available only for a CA Workspace." }, { status: 403 });
  }

  const managers = caWorkspaces.filter((w: any) => w.role === "admin" || w.role === "owner");
  if (!managers.length) {
    return NextResponse.json({ error: "Only CA workspace owners or admins can purchase PAYG pages." }, { status: 403 });
  }

  const requestedWorkspaceId = new URL(request.url).searchParams.get("workspaceId");
  const workspace = requestedWorkspaceId ? managers.find((w: any) => w.workspace_id === requestedWorkspaceId) : managers[0];
  if(!workspace)return NextResponse.json({error:"Workspace not found"},{status:404});
  const workspaceId = workspace.workspace_id;

  const { data: caSubscription } = await supabase
    .from("subscriptions")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("status", "active").gt("current_period_end",new Date().toISOString())
    .limit(1)
    .maybeSingle();
  if (!caSubscription) {
    return NextResponse.json({ error: "An active CA subscription is required before purchasing PAYG pages." }, { status: 403 });
  }
  if (!adminClientConfigured()) {
    return NextResponse.json({ error: "Server billing database configuration is incomplete." }, { status: 503 });
  }
  const admin = createAdminClient();

  const metadata = { pack_code: pack.code, pages: pack.pages, idempotency_key: idempotencyKey };

  const { data: existing, error: existingError } = await supabase
    .from("payment_transactions")
    .select("id,user_id,workspace_id,status,amount_inr_paise,razorpay_order_id,metadata")
    .eq("user_id", user.id)
    .eq("workspace_id", workspaceId)
    .eq("kind", "payg")
    .filter("metadata->>idempotency_key", "eq", idempotencyKey)
    .maybeSingle();

  if (existingError) {
    return NextResponse.json({ error: "Could not check payment request status." }, { status: 500 });
  }

  if (existing) {
    const existingPackCode = typeof existing.metadata?.pack_code === "string" ? existing.metadata.pack_code : "";
    if (existingPackCode !== pack.code || Number(existing.amount_inr_paise) !== Number(pack.amount_inr_paise)) {
      return NextResponse.json({ error: "Idempotency key was already used for a different PAYG pack." }, { status: 409 });
    }

    if (existing.razorpay_order_id) {
      return NextResponse.json({
        keyId: razorpayKeyId(),
        orderId: String(existing.razorpay_order_id),
        paymentTransactionId: existing.id,
        pack: { code: pack.code, name: pack.name, pages: pack.pages, amountPaise: pack.amount_inr_paise },
        idempotent: true,
      });
    }

    return NextResponse.json({ error: "This PAYG payment request is already being created. Please retry shortly with the same Idempotency-Key." }, { status: 409 });
  }

  const { data: payment, error: claimError } = await admin.from('payment_transactions').insert({
      user_id: user.id,
      workspace_id: workspaceId,
      kind: "payg",
      status: "created",
      amount_inr_paise: pack.amount_inr_paise,
      currency: "INR",
      metadata,
    })
    .select("id")
    .single();

  if (claimError || !payment) {
    const { data: raced } = await supabase
      .from("payment_transactions")
      .select("id,amount_inr_paise,razorpay_order_id,metadata")
      .eq("user_id", user.id)
      .eq("workspace_id", workspaceId)
      .eq("kind", "payg")
      .filter("metadata->>idempotency_key", "eq", idempotencyKey)
      .maybeSingle();

    if (raced?.razorpay_order_id) {
      return NextResponse.json({
        keyId: razorpayKeyId(),
        orderId: String(raced.razorpay_order_id),
        paymentTransactionId: raced.id,
        pack: { code: pack.code, name: pack.name, pages: pack.pages, amountPaise: pack.amount_inr_paise },
        idempotent: true,
      });
    }

    if (raced) {
      return NextResponse.json({ error: "This PAYG payment request is already being created. Please retry shortly with the same Idempotency-Key." }, { status: 409 });
    }

    return NextResponse.json({ error: "Could not create payment record." }, { status: 500 });
  }

  try {
    const order = await createRazorpayOrder({
      amountPaise: pack.amount_inr_paise,
      receipt: `bv_${payment.id.replace(/-/g, "").slice(0, 32)}`,
      notes: {
        bankverto_user_id: user.id,
        bankverto_pack_code: pack.code,
        bankverto_payment_transaction_id: payment.id,
      },
    });

    const { error: updateError } = await admin.from('payment_transactions').update({ razorpay_order_id: String(order.id) })
      .eq("id", payment.id)
      .eq("user_id", user.id);

    if (updateError) {
      return NextResponse.json({ error: "Could not finalize payment setup. Please retry with the same Idempotency-Key." }, { status: 500 });
    }

    return NextResponse.json({
      keyId: razorpayKeyId(),
      orderId: String(order.id),
      paymentTransactionId: payment.id,
      pack: { code: pack.code, name: pack.name, pages: pack.pages, amountPaise: pack.amount_inr_paise },
    });
  } catch {
    return NextResponse.json({ error: "Could not create payment order. Please retry with the same Idempotency-Key." }, { status: 502 });
  }
}