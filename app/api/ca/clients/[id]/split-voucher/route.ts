import { NextResponse } from "next/server";
import { workflowContext, UUID } from "@/lib/workflow-context";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: clientId } = await params;
  const ctx = await workflowContext(request, true);
  if ("error" in ctx) return ctx.error;
  if (!ctx.ca || !UUID.test(clientId)) {
    return NextResponse.json({ error: "Select a valid CA client." }, { status: 400 });
  }

  const { data: allowed } = await ctx.s.rpc("has_plan_feature", {
    p_user_id: ctx.user.id,
    p_workspace_id: ctx.workspaceId,
    p_feature_key: "ca_split_vouchers",
  });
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

  const { error } = await ctx.s.rpc("set_transaction_allocations", {
    p_transaction: body.transactionId,
    p_allocations: body.allocations,
  });

  if (error) {
    return NextResponse.json({ error: error.message || "Could not save split voucher lines." }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
