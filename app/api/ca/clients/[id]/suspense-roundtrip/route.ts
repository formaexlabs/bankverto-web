import { NextResponse } from "next/server";
import { workflowContext, UUID } from "@/lib/workflow-context";
import { buildSuspenseQueryWorkbook, matchSuspenseReplies, type SuspenseQueryRow } from "@/lib/exports/suspense-sheet";
import type { TallyLedger } from "@/lib/tally-ledgers";
import { recordAudit } from "@/lib/audit";

async function gate(request: Request, clientId: string) {
  const ctx = await workflowContext(request, true);
  if ("error" in ctx) return ctx;
  if (!ctx.ca || !UUID.test(clientId)) {
    return { error: NextResponse.json({ error: "Select a valid CA client." }, { status: 400 }) } as const;
  }
  const { data: allowed } = await ctx.s.rpc("has_plan_feature", {
    p_user_id: ctx.user.id,
    p_workspace_id: ctx.workspaceId,
    p_feature_key: "ca_suspense_roundtrip",
  });
  if (allowed !== true) {
    return {
      error: NextResponse.json(
        { error: "Client Suspense Excel Round-Trip requires CA Practice (Pro) or higher.", code: "plan_required" },
        { status: 403 },
      ),
    } as const;
  }
  return ctx;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: clientId } = await params;
  const ctx = await gate(request, clientId);
  if ("error" in ctx) return ctx.error;

  const [{ data: client }, { data: profile }, { data: clientDocs }, { data: bankAccounts }] = await Promise.all([
    ctx.s.from("ca_clients").select("name").eq("id", clientId).eq("workspace_id", ctx.workspaceId).maybeSingle(),
    ctx.s.from("ca_tally_profiles").select("suspense_ledger").eq("client_id", clientId).eq("workspace_id", ctx.workspaceId).maybeSingle(),
    ctx.s.from("client_documents").select("document_id, documents(id, bank_account_id)").eq("client_id", clientId),
    ctx.s.from("ca_client_bank_accounts").select("id, bank_name, tally_ledger_name").eq("client_id", clientId).eq("workspace_id", ctx.workspaceId),
  ]);

  if (!client) return NextResponse.json({ error: "Client not found." }, { status: 404 });

  const suspenseLedger = (profile?.suspense_ledger || "Suspense A/c").toLowerCase();
  const docs = (clientDocs || []).map((cd: any) => cd.documents).filter(Boolean);
  const docIds = docs.map((d: any) => d.id);
  const accMap = new Map((bankAccounts || []).map((a: any) => [a.id, `${a.bank_name} (${a.tally_ledger_name})`]));
  const docBankMap = new Map(docs.map((d: any) => [d.id, d.bank_account_id ? accMap.get(d.bank_account_id) || "Bank Account" : "Primary Bank"]));

  let suspenseRows: SuspenseQueryRow[] = [];
  if (docIds.length > 0) {
    const [{ data: txs }, { data: ovs }] = await Promise.all([
      ctx.s
        .from("transactions")
        .select("id, document_id, transaction_date, merchant_raw, description, direction, amount")
        .eq("workspace_id", ctx.workspaceId)
        .in("document_id", docIds)
        .order("transaction_date", { ascending: false })
        .limit(1000),
      ctx.s
        .from("ca_transaction_tally_overrides")
        .select("transaction_id, ledger_account")
        .eq("workspace_id", ctx.workspaceId)
        .eq("client_id", clientId),
    ]);
    const ovMap = new Map((ovs || []).map((o: any) => [o.transaction_id, o.ledger_account]));
    suspenseRows = (txs || [])
      .filter((t: any) => {
        const assigned = (ovMap.get(t.id) || "").toLowerCase();
        return !assigned || assigned === suspenseLedger;
      })
      .map((t: any) => ({
        id: t.id,
        transaction_date: t.transaction_date,
        bank_account_name: docBankMap.get(t.document_id) || "Primary Bank",
        narration: t.merchant_raw || t.description || "",
        direction: t.direction as "debit" | "credit",
        amount: String(t.amount),
      }));
  }

  const workbook = await buildSuspenseQueryWorkbook(suspenseRows, client.name);
  const filename = `${client.name.replace(/[^a-zA-Z0-9_-]+/g, "_")}_Suspense_Query.xlsx`;
  return new NextResponse(new Uint8Array(workbook), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: clientId } = await params;
  const ctx = await gate(request, clientId);
  if ("error" in ctx) return ctx.error;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  if (body.action === "preview" && Array.isArray(body.entries)) {
    const { data: profile } = await ctx.s
      .from("ca_tally_profiles")
      .select("ledgers")
      .eq("workspace_id", ctx.workspaceId)
      .eq("client_id", clientId)
      .maybeSingle();

    const ledgers = (Array.isArray(profile?.ledgers) ? profile.ledgers : []) as TallyLedger[];
    const proposals = matchSuspenseReplies(body.entries, ledgers);
    return NextResponse.json({ proposals });
  }

  if (body.action === "apply" && Array.isArray(body.updates)) {
    let applied = 0;
    let rulesCreated = 0;
    for (const item of body.updates) {
      if (!UUID.test(String(item.transactionId || "")) || typeof item.ledgerAccount !== "string" || !item.ledgerAccount.trim()) {
        continue;
      }
      const { error } = await ctx.s
        .from("ca_transaction_tally_overrides")
        .upsert(
          {
            workspace_id: ctx.workspaceId,
            client_id: clientId,
            transaction_id: item.transactionId,
            ledger_account: item.ledgerAccount.trim(),
            updated_by: ctx.user.id,
          },
          { onConflict: "client_id,transaction_id" },
        );
      if (!error) applied++;

      if (item.saveRule && typeof item.pattern === "string" && item.pattern.trim().length >= 3) {
        const pattern = item.pattern.trim().slice(0, 120);
        const { error: ruleErr } = await ctx.s.from("ca_rules").insert({
          workspace_id: ctx.workspaceId,
          name: `Suspense reply: ${pattern.slice(0, 40)}`,
          pattern,
          ledger_account: item.ledgerAccount.trim(),
          created_by: ctx.user.id,
        });
        if (!ruleErr) rulesCreated++;
      }
    }

    await recordAudit(ctx.s, {
      workspaceId: ctx.workspaceId,
      action: "ca_suspense_replies_applied",
      entityType: "ca_client",
      entityId: clientId,
      metadata: { applied, rules_created: rulesCreated },
    });

    return NextResponse.json({ ok: true, applied, rulesCreated });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
