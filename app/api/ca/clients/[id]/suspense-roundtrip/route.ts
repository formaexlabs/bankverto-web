import { NextResponse } from "next/server";
import { workflowContext, UUID } from "@/lib/workflow-context";
import { buildSuspenseQueryWorkbook, matchSuspenseReplies, type SuspenseQueryRow } from "@/lib/exports/suspense-sheet";
import type { TallyLedger } from "@/lib/tally-ledgers";
import { sumDecimals } from "@/lib/decimal-format";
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
    p_feature_key: "ca_suspense_roundtrip",
  });
  if (featureError) {
    console.error("plan_feature_check_failed", {
      route: "ca_suspense_roundtrip",
      workspaceId: ctx.workspaceId,
      featureKey: "ca_suspense_roundtrip",
      code: featureError.code ?? null,
    });
    return {
      error: NextResponse.json(
        { error: "Unable to verify plan access right now. Please try again.", code: "feature_check_unavailable" },
        { status: 503 },
      ),
    } as const;
  }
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

type ScopedTx = {
  id: string;
  direction: string;
  amount: string | number;
  currency: string;
};

async function loadScopedTransactions(
  s: any,
  workspaceId: string,
  clientId: string,
  txIds: string[],
): Promise<Map<string, ScopedTx>> {
  const uniqueIds = [...new Set(txIds.filter((id) => UUID.test(id)))];
  const map = new Map<string, ScopedTx>();
  for (let i = 0; i < uniqueIds.length; i += 500) {
    const chunk = uniqueIds.slice(i, i + 500);
    const { data } = await s
      .from("transactions")
      .select("id, direction, amount, currency, documents!inner(id, client_documents!inner(client_id))")
      .eq("workspace_id", workspaceId)
      .eq("documents.client_documents.client_id", clientId)
      .in("id", chunk);
    for (const row of data || []) {
      map.set(row.id, {
        id: row.id,
        direction: row.direction,
        amount: row.amount,
        currency: row.currency,
      });
    }
  }
  return map;
}

function validateRoundtripPair(txA: ScopedTx, txB: ScopedTx): string | null {
  if (txA.id === txB.id) return "Cannot pair a transaction with itself.";
  if (
    !((txA.direction === "debit" && txB.direction === "credit") ||
      (txA.direction === "credit" && txB.direction === "debit"))
  ) {
    return "Suspense round-trip pairs must have opposite directions (one debit and one credit).";
  }
  if (txA.currency !== txB.currency) {
    return "Suspense round-trip pairs must have the same currency.";
  }
  if (sumDecimals([String(txA.amount), "-" + String(txB.amount)]) !== "0") {
    return "Suspense round-trip pairs must have exact matching amounts.";
  }
  return null;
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
    const [{ data: ovs }] = await Promise.all([
      ctx.s
        .from("ca_transaction_tally_overrides")
        .select("transaction_id, ledger_account")
        .eq("workspace_id", ctx.workspaceId)
        .eq("client_id", clientId),
    ]);
    const MAX_SCAN_ROWS = 10000;
    const allTxs: any[] = [];
    for (let offset = 0; offset < MAX_SCAN_ROWS; offset += 1000) {
      const { data: batch, error: batchError } = await ctx.s
        .from("transactions")
        .select("id, document_id, transaction_date, merchant_raw, description, direction, amount")
        .eq("workspace_id", ctx.workspaceId)
        .in("document_id", docIds)
        .order("transaction_date", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + 999);
      if (batchError) {
        console.error("suspense_roundtrip_scan_failed", {
          route: "ca_suspense_roundtrip",
          workspaceId: ctx.workspaceId,
          clientId,
          offset,
          code: batchError.code ?? null,
        });
        return NextResponse.json(
          { error: "Could not load transactions for the suspense workbook. Please try again." },
          { status: 503 },
        );
      }
      if (!batch?.length) break;
      allTxs.push(...batch);
      if (batch.length < 1000) break;
    }
    if (allTxs.length >= MAX_SCAN_ROWS) {
      const { data: overflow, error: overflowError } = await ctx.s
        .from("transactions")
        .select("id")
        .eq("workspace_id", ctx.workspaceId)
        .in("document_id", docIds)
        .order("transaction_date", { ascending: false })
        .order("id", { ascending: false })
        .range(MAX_SCAN_ROWS, MAX_SCAN_ROWS);
      if (overflowError) {
        console.error("suspense_roundtrip_overflow_check_failed", {
          route: "ca_suspense_roundtrip",
          workspaceId: ctx.workspaceId,
          clientId,
          code: overflowError.code ?? null,
        });
        return NextResponse.json(
          { error: "Could not verify transaction count for the suspense workbook. Please try again." },
          { status: 503 },
        );
      }
      if (overflow?.length) {
        return NextResponse.json(
          {
            error: "This client has more than 10,000 transactions. Filter or export in smaller batches before generating a Suspense Excel Round-Trip workbook.",
            code: "suspense_scan_limit_exceeded",
            limit: MAX_SCAN_ROWS,
          },
          { status: 422 },
        );
      }
    }
    const ovMap = new Map((ovs || []).map((o: any) => [o.transaction_id, o.ledger_account]));
    suspenseRows = allTxs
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
    const entries = body.entries as Array<{
      transactionId?: unknown;
      clientExplanation?: unknown;
      debitAmount?: unknown;
      creditAmount?: unknown;
      direction?: unknown;
      amount?: unknown;
      pairTransactionId?: unknown;
    }>;
    const txIds = entries.flatMap((e) => [
      typeof e?.transactionId === "string" ? e.transactionId : "",
      typeof e?.pairTransactionId === "string" ? e.pairTransactionId : "",
    ]);
    const txMap = await loadScopedTransactions(ctx.s, ctx.workspaceId, clientId, txIds);

    for (const entry of entries) {
      const txId = typeof entry?.transactionId === "string" ? entry.transactionId.trim() : "";
      if (!UUID.test(txId) || !txMap.has(txId)) {
        return NextResponse.json({ error: "All suspense reply rows must reference valid transactions of this client." }, { status: 400 });
      }
      const tx = txMap.get(txId)!;
      const debitStr = typeof entry.debitAmount === "string" || typeof entry.debitAmount === "number" ? String(entry.debitAmount).trim() : "";
      const creditStr = typeof entry.creditAmount === "string" || typeof entry.creditAmount === "number" ? String(entry.creditAmount).trim() : "";
      if (debitStr && creditStr) {
        return NextResponse.json({ error: "A suspense row cannot contain both debit and credit amounts." }, { status: 400 });
      }
      if (debitStr || creditStr) {
        const expectedDir = debitStr ? "debit" : "credit";
        const submittedAmt = debitStr || creditStr;
        if (tx.direction !== expectedDir || sumDecimals([String(tx.amount), "-" + submittedAmt]) !== "0") {
          return NextResponse.json({ error: "Uploaded Debit/Credit amount does not match the recorded statement transaction." }, { status: 400 });
        }
      }
      if (typeof entry.pairTransactionId === "string" && entry.pairTransactionId.trim()) {
        const pairTx = txMap.get(entry.pairTransactionId.trim());
        if (!pairTx) {
          return NextResponse.json({ error: "Paired suspense transaction was not found for this client." }, { status: 400 });
        }
        const pairErr = validateRoundtripPair(tx, pairTx);
        if (pairErr) return NextResponse.json({ error: pairErr }, { status: 400 });
      }
    }

    const { data: profile } = await ctx.s
      .from("ca_tally_profiles")
      .select("ledgers")
      .eq("workspace_id", ctx.workspaceId)
      .eq("client_id", clientId)
      .maybeSingle();

    const ledgers = (Array.isArray(profile?.ledgers) ? profile.ledgers : []) as TallyLedger[];
    const proposals = matchSuspenseReplies(
      entries.map((e) => ({
        transactionId: String(e.transactionId || ""),
        clientExplanation: String(e.clientExplanation || ""),
      })),
      ledgers,
    );
    return NextResponse.json({ proposals });
  }

  if (body.action === "apply" && Array.isArray(body.updates)) {
    const updates = body.updates as Array<{
      transactionId?: unknown;
      pairTransactionId?: unknown;
      ledgerAccount?: unknown;
      direction?: unknown;
      amount?: unknown;
      saveRule?: unknown;
      pattern?: unknown;
    }>;

    const txIds = updates.flatMap((u) => [
      typeof u?.transactionId === "string" ? u.transactionId : "",
      typeof u?.pairTransactionId === "string" ? u.pairTransactionId : "",
    ]);
    const txMap = await loadScopedTransactions(ctx.s, ctx.workspaceId, clientId, txIds);

    for (const item of updates) {
      const txId = typeof item?.transactionId === "string" ? item.transactionId.trim() : "";
      if (!UUID.test(txId) || typeof item?.ledgerAccount !== "string" || !item.ledgerAccount.trim()) {
        return NextResponse.json({ error: "Each update requires a valid transactionId and target Tally ledger." }, { status: 400 });
      }
      const tx = txMap.get(txId);
      if (!tx) {
        return NextResponse.json({ error: "Transaction does not belong to this CA client." }, { status: 404 });
      }
      if (typeof item.direction === "string" && item.direction !== tx.direction) {
        return NextResponse.json({ error: "Submitted transaction direction does not match the statement record." }, { status: 400 });
      }
      if (item.amount !== undefined && sumDecimals([String(tx.amount), "-" + String(item.amount)]) !== "0") {
        return NextResponse.json({ error: "Submitted transaction amount does not match the statement record." }, { status: 400 });
      }
      if (typeof item.pairTransactionId === "string" && item.pairTransactionId.trim()) {
        const pairTx = txMap.get(item.pairTransactionId.trim());
        if (!pairTx) {
          return NextResponse.json({ error: "Paired suspense transaction does not belong to this CA client." }, { status: 404 });
        }
        const pairErr = validateRoundtripPair(tx, pairTx);
        if (pairErr) return NextResponse.json({ error: pairErr }, { status: 400 });
      }
    }

    let applied = 0;
    let rulesCreated = 0;
    for (const item of updates) {
      const txId = String(item.transactionId).trim();
      const ledgerAccount = String(item.ledgerAccount).trim();
      const { error } = await ctx.s.rpc("set_ca_transaction_tally_override", {
        p_workspace: ctx.workspaceId,
        p_client: clientId,
        p_transaction: txId,
        p_ledger: ledgerAccount,
        p_voucher: null,
      });
      if (!error) applied++;

      if (typeof item.pairTransactionId === "string" && item.pairTransactionId.trim()) {
        const pairErr = await ctx.s.rpc("set_ca_transaction_tally_override", {
          p_workspace: ctx.workspaceId,
          p_client: clientId,
          p_transaction: item.pairTransactionId.trim(),
          p_ledger: ledgerAccount,
          p_voucher: null,
        });
        if (!pairErr.error) applied++;
      }

      if (item.saveRule && typeof item.pattern === "string" && item.pattern.trim().length >= 3) {
        const pattern = item.pattern.trim().slice(0, 120);
        const { error: ruleErr } = await ctx.s.from("ca_rules").insert({
          workspace_id: ctx.workspaceId,
          name: `Suspense reply: ${pattern.slice(0, 40)}`,
          pattern,
          ledger_account: ledgerAccount,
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
