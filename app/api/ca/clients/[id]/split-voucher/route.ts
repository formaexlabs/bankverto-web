import { NextResponse } from "next/server";
import { workflowContext, UUID } from "@/lib/workflow-context";
import { sumDecimals } from "@/lib/decimal-format";

type SplitInput = {
  label?: unknown;
  amount?: unknown;
  ledger_account?: unknown;
  dr_cr?: unknown;
};

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: clientId } = await params;
  const ctx = await workflowContext(request, true);
  if ("error" in ctx) return ctx.error;
  if (!ctx.ca || !UUID.test(clientId)) {
    return NextResponse.json({ error: "Select a valid CA client." }, { status: 400 });
  }

  const { data: allowed, error: featureError } = await ctx.s.rpc("has_plan_feature", {
    p_user_id: ctx.user.id,
    p_workspace_id: ctx.workspaceId,
    p_feature_key: "ca_split_vouchers",
  });
  if (featureError) {
    console.error("plan_feature_check_failed", {
      route: "ca_split_voucher",
      workspaceId: ctx.workspaceId,
      featureKey: "ca_split_vouchers",
      code: featureError.code ?? null,
    });
    return NextResponse.json(
      { error: "Unable to verify plan access right now. Please try again.", code: "feature_check_unavailable" },
      { status: 503 },
    );
  }
  if (allowed !== true) {
    return NextResponse.json(
      { error: "Multi-line split vouchers require CA Practice (Pro) or higher.", code: "plan_required" },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  if (!body || !UUID.test(String(body.transactionId || "")) || !Array.isArray(body.allocations)) {
    return NextResponse.json({ error: "Valid transactionId and allocations array are required." }, { status: 400 });
  }

  const allocations = body.allocations as SplitInput[];
  if (allocations.length === 1 || allocations.length > 30) {
    return NextResponse.json({ error: "Provide 0 (to clear) or 2–30 split voucher lines." }, { status: 400 });
  }

  const { data: tx, error: txError } = await ctx.s
    .from("transactions")
    .select("id, amount, direction, document_id, documents!inner(id, client_documents!inner(client_id))")
    .eq("id", body.transactionId)
    .eq("workspace_id", ctx.workspaceId)
    .eq("documents.client_documents.client_id", clientId)
    .maybeSingle();

  if (txError || !tx) {
    return NextResponse.json({ error: "Transaction not found for this CA client." }, { status: 404 });
  }

  if (allocations.length > 0) {
    const parentDirection = tx.direction === "debit" ? "Dr" : "Cr";
    const signedAmounts: string[] = [];
    for (const part of allocations) {
      if (!part || typeof part !== "object") {
        return NextResponse.json({ error: "Each split line must be a valid object." }, { status: 400 });
      }
      const label = typeof part.label === "string" ? part.label.trim() : "";
      const amount = typeof part.amount === "string" ? part.amount.trim() : typeof part.amount === "number" ? String(part.amount) : "";
      const drCr = typeof part.dr_cr === "string" && part.dr_cr.trim() ? part.dr_cr.trim() : parentDirection;
      if (!label || label.length > 160) {
        return NextResponse.json({ error: "Each split line needs a label (1–160 characters)." }, { status: 400 });
      }
      if (!/^\d{1,15}(?:\.\d{1,4})?$/.test(amount) || !/[1-9]/.test(amount)) {
        return NextResponse.json({ error: "Each split line needs a positive exact amount." }, { status: 400 });
      }
      if (drCr !== "Dr" && drCr !== "Cr") {
        return NextResponse.json({ error: "Each split line Dr/Cr flag must be Dr or Cr." }, { status: 400 });
      }
      signedAmounts.push((drCr === parentDirection ? "" : "-") + amount);
    }

    const netSum = sumDecimals(signedAmounts);
    const expectedSum = sumDecimals([String(tx.amount)]);
    if (netSum !== expectedSum) {
      return NextResponse.json(
        {
          error: `Split allocation total (${netSum}) must exactly equal the parent transaction amount (${expectedSum}).`,
          code: "allocation_total_mismatch",
        },
        { status: 400 },
      );
    }
  }

  const { error } = await ctx.s.rpc("set_transaction_allocations", {
    p_transaction: body.transactionId,
    p_allocations: allocations,
  });

  if (error) {
    return NextResponse.json({ error: error.message || "Could not save split voucher lines." }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
