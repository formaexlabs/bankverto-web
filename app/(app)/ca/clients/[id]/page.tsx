import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { coverageReport, financialYearStart } from "@/lib/fy-statement-coverage";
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

  const [{ data: allClients }, { data: accounts }, { data: clientDocs }, { data: tallyProfile }, { data: rules }, { data: invoices }] =
    await Promise.all([
      supabase.from("ca_clients").select("id, name").eq("workspace_id", workspaceId).eq("status", "active").order("name"),
      supabase.from("ca_client_accounts").select("*").eq("workspace_id", workspaceId).eq("client_id", clientId).eq("active", true),
      supabase
        .from("client_documents")
        .select("document_id, documents(id, original_filename, status, page_count, source_sha256, source_deleted_at, ca_client_account_id, statement_metadata)")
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
    const [{ data: txRows }, { data: overrideRows }] = await Promise.all([
      supabase
        .from("transactions")
        .select("id, document_id, transaction_date, merchant_raw, raw_narration, merchant_name, description, transaction_label, manual_description, humanized_description, humanized_source, amount, currency, direction, running_balance, source_page, source_row, source_bbox, review_required, ca_flagged_for_query, statement_sequence")
        .eq("workspace_id", workspaceId)
        .in("document_id", docIds)
        .gte("transaction_date", fyStartDate)
        .lte("transaction_date", fyEndDate)
        .order("transaction_date", { ascending: false })
        .order("statement_sequence", { ascending: false, nullsFirst: false })
        .limit(1000),
      supabase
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

  const initialData = {
    workspaceId,
    fyStart,
    client,
    clients: allClients || [],
    accounts: accounts || [],
    documents: docs,
    coverage: coverageReport(
      docs.map((d: any) => ({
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
      })),
      fyStart,
    ),
    transactions: transactions.map((t) => {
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
    }),
    tallyProfile: tallyProfile || null,
    rules: rules || [],
    invoices: invoices || [],
  };

  return <CAClientWorkspaceClient clientId={clientId} initialData={initialData} />;
}
