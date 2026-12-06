import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requestedCAWorkspace } from "@/lib/ca-workspace-request";
import { coverageReport, financialYearStart } from "@/lib/fy-statement-coverage";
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
    { data: clientDocs },
    { data: tallyProfile },
    { data: rules },
    { data: invoices },
    { data: exportsList },
  ] = await Promise.all([
    s.from("ca_clients").select("id, name").eq("workspace_id", workspaceId).eq("status", "active").order("name"),
    s.from("ca_client_accounts").select("*").eq("workspace_id", workspaceId).eq("client_id", clientId).eq("active", true).order("created_at"),
    s
      .from("client_documents")
      .select("document_id, documents(id, original_filename, status, page_count, source_sha256, source_deleted_at, ca_client_account_id, statement_metadata, created_at)")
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
  if (docIds.length > 0) {
    const [{ data: txRows }, { data: overrideRows }] = await Promise.all([
      s
        .from("transactions")
        .select("id, document_id, transaction_date, merchant_raw, raw_narration, merchant_name, counterparty_name, description, transaction_label, manual_description, humanized_description, humanized_source, transaction_intent, amount, currency, direction, running_balance, source_page, source_row, source_bbox, review_required, category_review_required, ca_flagged_for_query, statement_sequence")
        .eq("workspace_id", workspaceId)
        .in("document_id", docIds)
        .gte("transaction_date", fyStartDate)
        .lte("transaction_date", fyEndDate)
        .order("transaction_date", { ascending: false })
        .order("statement_sequence", { ascending: false, nullsFirst: false })
        .order("id", { ascending: false })
        .limit(1000),
      s
        .from("ca_transaction_tally_overrides")
        .select("transaction_id, ledger_account, voucher_type_override")
        .eq("workspace_id", workspaceId)
        .eq("client_id", clientId),
    ]);
    transactions = txRows || [];
    overrides = overrideRows || [];
  }

  const overrideMap = new Map(overrides.map((o) => [o.transaction_id, o]));
  const docMap = new Map(docs.map((d: any) => [d.id, d]));

  const enrichedTransactions = transactions.map((t) => {
    const ov = overrideMap.get(t.id);
    const doc = docMap.get(t.document_id);
    return {
      ...t,
      raw_narration: t.raw_narration || t.merchant_raw || t.description || "",
      humanized_description: t.manual_description || t.humanized_description || t.transaction_label || t.description || "",
      ledger_account: ov?.ledger_account ?? null,
      voucher_type: ov?.voucher_type_override ?? (t.direction === "credit" ? "Receipt" : "Payment"),
      source_deleted_at: doc?.source_deleted_at ?? null,
      document_filename: doc?.original_filename ?? "Statement",
    };
  });

  const coverageInput = docs.map((d: any) => ({
    id: d.id,
    filename: d.original_filename,
    accountKey: d.ca_client_account_id || "default",
    currency: d.statement_metadata?.currency || "INR",
    sha256: d.source_sha256 || null,
    start: d.statement_metadata?.period_start || null,
    end: d.statement_metadata?.period_end || null,
    labelled: d.status === "completed",
    opening: d.statement_metadata?.opening_balance || null,
    closing: d.statement_metadata?.closing_balance || null,
    balanceVerified: d.statement_metadata?.net_change_check === "matched",
  }));

  const coverage = coverageReport(coverageInput, fyStart);

  return NextResponse.json({
    workspaceId,
    fyStart,
    client,
    clients: allClients || [],
    accounts: accounts || [],
    documents: docs,
    coverage,
    transactions: enrichedTransactions,
    tallyProfile: tallyProfile || null,
    rules: rules || [],
    invoices: invoices || [],
    exports: exportsList || [],
  });
}
