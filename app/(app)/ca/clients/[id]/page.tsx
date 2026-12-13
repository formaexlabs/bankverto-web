import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { coverageReport, financialYearStart } from "@/lib/fy-statement-coverage";
import { CA_CLIENT_TX_SELECT, mapCAClientTransaction } from "@/lib/ca-client-transactions";
import CAClientWorkspaceClient from "./CAClientWorkspaceClient";

export default async function CAClientWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: clientId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: memberships } = await supabase.rpc("get_user_ca_workspaces");
  const requested = (await cookies()).get("bankverto_ca_workspace")?.value;
  const membership = requested
    ? (memberships || []).find((w: { workspace_id: string }) => w.workspace_id === requested)
    : (memberships || []).find((w: { role: string }) => ["owner", "admin"].includes(w.role)) || (memberships || [])[0];

  if (!membership) return null;
  const workspaceId = membership.workspace_id;

  const { data: client } = await supabase
    .from("ca_clients")
    .select("id, name, email, pan_gstin, default_fy_start, status, created_at")
    .eq("workspace_id", workspaceId)
    .eq("id", clientId)
    .maybeSingle();

  if (!client) {
    return (
      <div className="workspace-card">
        <h1 className="caldera-compact-heading">Client Not Found</h1>
      </div>
    );
  }

  const fyStart = client.default_fy_start ?? financialYearStart();
  const fyStartDate = `${fyStart}-04-01`;
  const fyEndDate = `${fyStart + 1}-03-31`;

  const [{ data: allClients }, { data: accounts }, { data: bankAccounts }, { data: clientDocs }, { data: tallyProfile }, { data: rules }, { data: invoices }] =
    await Promise.all([
      supabase.from("ca_clients").select("id, name").eq("workspace_id", workspaceId).eq("status", "active").order("name"),
      supabase.from("ca_client_accounts").select("*").eq("workspace_id", workspaceId).eq("client_id", clientId).eq("active", true),
      supabase.from("ca_client_bank_accounts").select("id, bank_name, tally_ledger_name").eq("workspace_id", workspaceId).eq("client_id", clientId),
      supabase
        .from("client_documents")
        .select("document_id, documents(id, original_filename, status, page_count, source_sha256, source_deleted_at, ca_client_account_id, bank_account_id, statement_metadata)")
        .eq("client_id", clientId),
      supabase.from("ca_tally_profiles").select("*").eq("workspace_id", workspaceId).eq("client_id", clientId).maybeSingle(),
      supabase.from("ca_rules").select("*").eq("workspace_id", workspaceId).order("created_at", { ascending: false }),
      supabase.from("ca_invoices").select("*").eq("workspace_id", workspaceId).eq("client_id", clientId).order("invoice_date", { ascending: false }),
    ]);

  const docs = (clientDocs || []).map((cd: any) => cd.documents).filter(Boolean);
  const docIds = docs.map((d: any) => d.id);

  let transactions: any[] = [];
  let overrides: any[] = [];
  if (docIds.length > 0) {
    const pagedTxRows: any[] = [];
    for (let offset = 0; offset < 25000; offset += 1000) {
      const { data: batch } = await supabase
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
    const { data: overrideRows } = await supabase
      .from("ca_transaction_tally_overrides")
      .select("transaction_id, ledger_account, voucher_type_override")
      .eq("workspace_id", workspaceId)
      .eq("client_id", clientId);
    transactions = pagedTxRows;
    overrides = overrideRows || [];
  }

  const overrideMap = new Map(overrides.map((o) => [o.transaction_id, o]));
  const docMap = new Map(docs.map((d: any) => [d.id, d]));

  const initialData = {
    workspaceId,
    fyStart,
    client,
    clients: allClients || [],
    accounts: accounts || [],
    bankAccounts: bankAccounts || [],
    documents: docs,
    coverage: coverageReport(
      docs.map((d: any) => ({
        id: d.id,
        filename: d.original_filename,
        accountKey: d.bank_account_id || d.ca_client_account_id || "default",
        bank_account_id: d.bank_account_id || null,
        currency: d.statement_metadata?.currency || "INR",
        sha256: d.source_sha256 || null,
        start: d.statement_metadata?.period_start || null,
        end: d.statement_metadata?.period_end || null,
        labelled: d.status === "completed",
        opening: d.statement_metadata?.opening_balance || null,
        closing: d.statement_metadata?.closing_balance || null,
        balanceVerified: d.statement_metadata?.net_change_check === "matched",
      })),
      fyStart,
    ),
    transactions: transactions.map((t) =>
      mapCAClientTransaction(t, overrideMap.get(t.id), docMap.get(t.document_id)),
    ),
    tallyProfile: tallyProfile || null,
    rules: rules || [],
    invoices: invoices || [],
  };

  return <CAClientWorkspaceClient clientId={clientId} initialData={initialData} />;
}
