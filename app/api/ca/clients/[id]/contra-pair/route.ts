import { NextResponse } from "next/server";
import { workflowContext, UUID } from "@/lib/workflow-context";
import { runContraAutoPairing } from "@/lib/ca-contra-pairing";
import { recordAudit } from "@/lib/audit";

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
    p_feature_key: "ca_contra_auto_pairing",
  });
  if (featureError) {
    console.error("plan_feature_check_failed", {
      route: "ca_contra_pair",
      workspaceId: ctx.workspaceId,
      featureKey: "ca_contra_auto_pairing",
      code: featureError.code ?? null,
    });
    return NextResponse.json(
      { error: "Unable to verify plan access right now. Please try again.", code: "feature_check_unavailable" },
      { status: 503 },
    );
  }
  if (allowed !== true) {
    return NextResponse.json(
      { error: "Cross-bank Contra auto-pairing requires CA Practice (Pro) or higher.", code: "plan_required" },
      { status: 403 },
    );
  }

  const result = await runContraAutoPairing(ctx.s, ctx.workspaceId, clientId);
  await recordAudit(ctx.s, {
    workspaceId: ctx.workspaceId,
    action: "ca_contra_auto_paired",
    entityType: "ca_client",
    entityId: clientId,
    metadata: { paired_count: result.pairedCount },
  });

  return NextResponse.json(result);
}
