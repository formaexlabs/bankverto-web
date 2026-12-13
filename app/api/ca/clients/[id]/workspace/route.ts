import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requestedCAWorkspace } from "@/lib/ca-workspace-request";
import { coverageReport, financialYearStart } from "@/lib/fy-statement-coverage";
import { CA_CLIENT_TX_SELECT, mapCAClientTransaction } from "@/lib/ca-client-transactions";
import { isUUID } from "@/lib/request-validation";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const s = await createClient();
  const {
    data: { user },
  } = await s.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: clientId } = await params;
  if (!isUUID(clientId)) return NextResponse.json({ error: "Invalid client ID" }, { status: 400 });

  const url = new URL(request.url);
  const fyParam = Number(url.searchParams.get("fy"));
  const fyStart = Number.isInteger(fyParam) && fyParam >= 2020 && fyParam <= 2030 ? fyParam : financialYearStart();

  let workspaceId = requestedCAWorkspace(request);
  if (!workspaceId) {
    const { data: memberships } = await s.rpc("get_user_ca_workspaces");
    const manager = (memberships || []).find((w: { role: string }) => ["owner", "admin"].includes(w.role));
    workspaceId = manager?.workspace_id ?? null;
  }
  if (!workspaceId) return NextResponse.json({ error: "CA workspace not found" }, { status: 404 });

  const { data: client, error: clientErr } = await s
    .from("ca_clients")
    .select("id, name, email, pan_gstin, default_fy_start, status, created_at")
    .eq("workspace_id", workspaceId)
    .eq("id", clientId)
    .maybeSingle();

  if (clientErr || !client) return NextResponse.json({ error: "Client not found" }, { status: 404 });

  const fyStartDate = `${fyStart}-04-01`;
  const fyEndDate = `${fyStart + 1}-03-31`;

  const [
    { data: allClients },
    { data: accounts },
    { data: bankAccounts },
    { data: clientDocs },
    { data: tallyProfile },
    { data: rules },
    { data: invoices },
    { data: exportsList },
  ] = await Promise.all([
    s.from("ca_clients").select("id, name").eq("workspace_id", workspaceId).eq("status", "active").order("name"),
    s.from("ca_client_accounts").select("*").eq("workspace_id", workspaceId).eq("client_id", clientId).eq("active", true).order("created_at"),
    s.from("ca_client_bank_accounts").select("id, bank_name, tally_ledger_name").eq("workspace_id", workspaceId).eq("client_id", clientId),
    s
      .from("client_documents")
      .select("document_id, documents(id, original_filename, status, page_count, source_sha256, source_deleted_at, ca_client_account_id, bank_account_id, review_period_start, review_period_end, statement_metadata, created_at)")
      .eq("client_id", clientId),
    s.from("ca_tally_profiles").select("*").eq("workspace_id", workspaceId).eq("client_id", clientId).maybeSingle(),
    s.from("ca_rules").select("*").eq("workspace_id", workspaceId).order("created_at", { ascending: false }),
    s.from("ca_invoices").select("*").eq("workspace_id", workspaceId).eq("client_id", clientId).order("invoice_date", { ascending: false }),
    s.from("exports").select("id, format, status, created_at, row_count").eq("workspace_id", workspaceId).eq("client_id", clientId).order("created_at", { ascending: false }).limit(10),
  ]);

  const docs = (clientDocs || [])
    .map((cd: any) => cd.documents)
    .filter(Boolean);
  const docIds = docs.map((d: any) => d.id);

  let transactions: any[] = [];
  let overrides: any[] = [];
  const docBounds = new Map<string, { min: string; max: string }>();
  if (docIds.length > 0) {
    const pagedTxRows: any[] = [];
    for (let offset = 0; offset < 25000; offset += 1000) {
      const { data: batch } = await s
        .from("transactions")
        .select(CA_CLIENT_TX_SELECT)
        .eq("workspace_id", workspaceId)
        .in("document_id", docIds)
        .gte("transaction_date", fyStartDate)
        .lte("transaction_date", fyEndDate)
        .order("transaction_date", { ascending: false })
        .order("statement_sequence", { ascending: false, nullsFirst: false })
        .order("id", { ascending: false })
        .range(offset, offset + 999);
      if (!batch?.length) break;
      pagedTxRows.push(...batch);
      if (batch.length < 1000) break;
    }
    const [{ data: overrideRows }, { data: boundRows }] = await Promise.all([
      s
        .from("ca_transaction_tally_overrides")
        .select("transaction_id, ledger_account, voucher_type_override")
        .eq("workspace_id", workspaceId)
        .eq("client_id", clientId),
      s
        .from("transactions")
        .select("document_id, transaction_date")
        .eq("workspace_id", workspaceId)
        .in("document_id", docIds)
        .limit(5000),
    ]);
    transactions = pagedTxRows;
    overrides = overrideRows || [];
    for (const row of boundRows || []) {
      if (!row.document_id || !row.transaction_date) continue;
      const prev = docBounds.get(row.document_id);
      if (!prev) {
        docBounds.set(row.document_id, { min: row.transaction_date, max: row.transaction_date });
      } else {
        if (row.transaction_date < prev.min) prev.min = row.transaction_date;
        if (row.transaction_date > prev.max) prev.max = row.transaction_date;
      }
    }
  }

  const overrideMap = new Map(overrides.map((o) => [o.transaction_id, o]));
  const docMap = new Map(docs.map((d: any) => [d.id, d]));

  const enrichedTransactions = transactions.map((t) =>
    mapCAClientTransaction(t, overrideMap.get(t.id), docMap.get(t.document_id)),
  );

  const coverageInput = docs.map((d: any) => {
    const bounds = docBounds.get(d.id);
    return {
      id: d.id,
      filename: d.original_filename,
      accountKey: d.ca_client_account_id || "default",
      currency: d.statement_metadata?.currency || "INR",
      sha256: d.source_sha256 || null,
      start: d.review_period_start || d.statement_metadata?.period_start || bounds?.min || null,
      end: d.review_period_end || d.statement_metadata?.period_end || bounds?.max || null,
      labelled: d.status === "completed",
      opening: d.statement_metadata?.opening_balance || null,
      closing: d.statement_metadata?.closing_balance || null,
      balanceVerified: d.statement_metadata?.net_change_check === "matched",
    };
  });

  const coverage = coverageReport(coverageInput, fyStart);

  return NextResponse.json({
    workspaceId,
    fyStart,
    client,
    clients: allClients || [],
    accounts: accounts || [],
    bankAccounts: bankAccounts || [],
    documents: docs,
    coverage,
    transactions: enrichedTransactions,
    tallyProfile: tallyProfile || null,
    rules: rules || [],
    invoices: invoices || [],
    exports: exportsList || [],
  });
}
