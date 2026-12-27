import { NextResponse } from "next/server";
import { workflowContext, UUID } from "@/lib/workflow-context";
import { recordAudit } from "@/lib/audit";

async function gate(request: Request, clientId: string) {
  const ctx = await workflowContext(request, true);
  if ("error" in ctx) return ctx;
  if (!ctx.ca || !UUID.test(clientId)) {
    return { error: NextResponse.json({ error: "Select a valid CA client." }, { status: 400 }) } as const;
  }
  const { data: allowed, error: featureError } = await ctx.s.rpc("has_plan_feature", {
    p_user_id: ctx.user.id,
    p_workspace_id: ctx.workspaceId,
    p_feature_key: "ca_multi_bank_accounts",
  });
  if (featureError) {
    return { error: NextResponse.json({ error: "Unable to verify plan access right now. Please try again.", code: "feature_check_unavailable" }, { status: 503 }) } as const;
  }
  if (allowed !== true) {
    return { error: NextResponse.json({ error: "Multi-bank accounts require an active CA plan.", code: "plan_required" }, { status: 403 }) } as const;
  }
  return ctx;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: clientId } = await params;
  const ctx = await gate(request, clientId);
  if ("error" in ctx) return ctx.error;

  const { data, error } = await ctx.s
    .from("ca_client_bank_accounts")
    .select("*")
    .eq("workspace_id", ctx.workspaceId)
    .eq("client_id", clientId)
    .order("created_at");

  if (error) return NextResponse.json({ error: "Could not load client bank accounts." }, { status: 503 });
  return NextResponse.json({ accounts: data || [] }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: clientId } = await params;
  const ctx = await gate(request, clientId);
  if ("error" in ctx) return ctx.error;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  if (body.action === "bind_document") {
    if (!UUID.test(String(body.documentId || "")) || !UUID.test(String(body.bankAccountId || ""))) {
      return NextResponse.json({ error: "Valid documentId and bankAccountId are required." }, { status: 400 });
    }
    const { data: acc } = await ctx.s
      .from("ca_client_bank_accounts")
      .select("id, tally_ledger_name")
      .eq("id", body.bankAccountId)
      .eq("workspace_id", ctx.workspaceId)
      .eq("client_id", clientId)
      .maybeSingle();
    if (!acc) return NextResponse.json({ error: "Bank account not found for this client." }, { status: 404 });

    const { error: updErr } = await ctx.s
      .from("documents")
      .update({ bank_account_id: acc.id })
      .eq("id", body.documentId)
      .eq("workspace_id", ctx.workspaceId);
    if (updErr) return NextResponse.json({ error: "Could not bind statement to bank account." }, { status: 503 });

    await recordAudit(ctx.s, {
      workspaceId: ctx.workspaceId,
      action: "ca_document_bank_bound",
      entityType: "document",
      entityId: body.documentId,
      metadata: { client_id: clientId, bank_account_id: acc.id, tally_ledger_name: acc.tally_ledger_name },
    });
    return NextResponse.json({ ok: true, bank_account_id: acc.id });
  }

  const bankName = typeof body.bank_name === "string" ? body.bank_name.trim() : "";
  const tallyLedgerName = typeof body.tally_ledger_name === "string" ? body.tally_ledger_name.trim() : "";
  const tallyGroup = typeof body.tally_group === "string" && body.tally_group.trim() ? body.tally_group.trim() : "Bank Accounts";
  const accountType = ["current", "savings", "od_cc", "escrow"].includes(body.account_type) ? body.account_type : "current";
  const last4 = typeof body.account_number_last4 === "string" ? body.account_number_last4.trim().slice(-16) || null : null;
  const ifsc = typeof body.ifsc_code === "string" ? body.ifsc_code.trim().toUpperCase().slice(0, 20) || null : null;
  const currency = typeof body.currency === "string" && /^[A-Z]{3}$/.test(body.currency.trim()) ? body.currency.trim() : "INR";
  const openingBalance = body.opening_balance !== undefined && body.opening_balance !== null && body.opening_balance !== ""
    ? Number(body.opening_balance)
    : null;

  if (!bankName || bankName.length > 160 || !tallyLedgerName || tallyLedgerName.length > 160) {
    return NextResponse.json({ error: "Bank Name and exact Tally Bank Ledger Name are required." }, { status: 400 });
  }

  const { data, error } = await ctx.s
    .from("ca_client_bank_accounts")
    .insert({
      workspace_id: ctx.workspaceId,
      client_id: clientId,
      bank_name: bankName,
      account_number_last4: last4,
      ifsc_code: ifsc,
      account_type: accountType,
      tally_ledger_name: tallyLedgerName,
      tally_group: tallyGroup,
      currency,
      opening_balance: Number.isFinite(openingBalance) ? openingBalance : null,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: "Could not save bank account." }, { status: 400 });

  await recordAudit(ctx.s, {
    workspaceId: ctx.workspaceId,
    action: "ca_bank_account_created",
    entityType: "ca_client_bank_account",
    entityId: data.id,
    metadata: { client_id: clientId, tally_ledger_name: tallyLedgerName },
  });

  return NextResponse.json({ account: data }, { status: 201 });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: clientId } = await params;
  const ctx = await gate(request, clientId);
  if ("error" in ctx) return ctx.error;

  const accountId = new URL(request.url).searchParams.get("accountId") || "";
  if (!UUID.test(accountId)) {
    return NextResponse.json({ error: "Valid accountId is required." }, { status: 400 });
  }

  const { error } = await ctx.s
    .from("ca_client_bank_accounts")
    .delete()
    .eq("id", accountId)
    .eq("workspace_id", ctx.workspaceId)
    .eq("client_id", clientId);

  if (error) return NextResponse.json({ error: "Could not delete bank account." }, { status: 503 });
  return NextResponse.json({ ok: true });
}
