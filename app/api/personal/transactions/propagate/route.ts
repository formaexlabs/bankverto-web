import { NextResponse } from "next/server";
import { personalWorkspaceContext } from "@/lib/personal-workspace-context";

export async function POST(request: Request) {
  const ctx = await personalWorkspaceContext();
  if ("error" in ctx) return ctx.error;

  const body = (await request.json().catch(() => null)) as {
    merchantKey?: string;
    description?: string;
  } | null;

  const merchantKey = typeof body?.merchantKey === "string" ? body.merchantKey.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  if (!merchantKey || !description || description.length > 2000) {
    return NextResponse.json({ error: "Invalid propagation payload." }, { status: 400 });
  }

  const { data: candidates, error: fetchErr } = await ctx.s
    .from("transactions")
    .select("id")
    .eq("workspace_id", ctx.workspaceId)
    .neq("humanized_source", "manual_override")
    .or(`merchant_raw.ilike.%${merchantKey}%,merchant_name.ilike.%${merchantKey}%`)
    .limit(500);

  if (fetchErr) {
    return NextResponse.json({ error: "Could not query matching rows." }, { status: 500 });
  }

  let updated = 0;
  for (const row of candidates ?? []) {
    const { error } = await ctx.s.rpc("update_transaction_review", {
      p_transaction_id: row.id,
      p_patch: { humanized_description: description },
    });
    if (!error) updated++;
  }

  return NextResponse.json({ ok: true, updated });
}
