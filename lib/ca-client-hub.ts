import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { financialYearStart } from "@/lib/fy-statement-coverage";
import { CA_CLIENT_TX_SELECT, mapCAClientTransaction } from "@/lib/ca-client-transactions";
import { computeClientBankAccountHealth, type CABankAccount } from "@/lib/ca-bank-accounts";

export type CAFeatureFlags = {
  ca_multi_bank_accounts: boolean;
  ca_tally_masters_validation: boolean;
  ca_split_vouchers: boolean;
  ca_contra_auto_pairing: boolean;
  ca_suspense_roundtrip: boolean;
  ca_maker_reviewer_workflow: boolean;
  ca_invoice_bill_allocations: boolean;
};

export async function loadCAClientHubData(clientId: string) {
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
  const workspaceId = membership.workspace_id as string;

  const { data: client } = await supabase
    .from("ca_clients")
    .select("id, name, email, pan_gstin, default_fy_start, status, created_at")
    .eq("workspace_id", workspaceId)
    .eq("id", clientId)
    .maybeSingle();

  if (!client) return { notFound: true as const, workspaceId };

  const fyStart = client.default_fy_start ?? financialYearStart();
  const fyStartDate = `${fyStart}-04-01`;
  const fyEndDate = `${fyStart + 1}-03-31`;

  const [
    { data: bankAccounts },
    { data: clientDocs },
    { data: tallyProfile },
    { data: rules },
    { data: invoices },
    { data: exportsList },
    { data: memberRole },
    ...featureChecks
  ] = await Promise.all([
    supabase.from("ca_client_bank_accounts").select("*").eq("workspace_id", workspaceId).eq("client_id", clientId).order("created_at"),
    supabase
      .from("client_documents")
      .select("document_id, documents(id, original_filename, status, page_count, source_sha256, source_deleted_at, bank_account_id, review_period_start, review_period_end, statement_metadata, created_at)")
      .eq("client_id", clientId),
    supabase.from("ca_tally_profiles").select("*").eq("workspace_id", workspaceId).eq("client_id", clientId).maybeSingle(),
    supabase.from("ca_rules").select("*").eq("workspace_id", workspaceId).order("created_at", { ascending: false }),
    supabase.from("ca_invoices").select("*").eq("workspace_id", workspaceId).eq("client_id", clientId).order("invoice_date", { ascending: false }),
    supabase.from("exports").select("id, format, status, row_count, error_code, created_at, expires_at").eq("workspace_id", workspaceId).eq("client_id", clientId).in("format", ["tally_xml", "tally_xlsx"]).order("created_at", { ascending: false }).limit(20),
    supabase.rpc("ca_member_role", { p_workspace_id: workspaceId }),
    supabase.rpc("has_plan_feature", { p_user_id: user.id, p_workspace_id: workspaceId, p_feature_key: "ca_multi_bank_accounts" }),
    supabase.rpc("has_plan_feature", { p_user_id: user.id, p_workspace_id: workspaceId, p_feature_key: "ca_tally_masters_validation" }),
    supabase.rpc("has_plan_feature", { p_user_id: user.id, p_workspace_id: workspaceId, p_feature_key: "ca_split_vouchers" }),
    supabase.rpc("has_plan_feature", { p_user_id: user.id, p_workspace_id: workspaceId, p_feature_key: "ca_contra_auto_pairing" }),
    supabase.rpc("has_plan_feature", { p_user_id: user.id, p_workspace_id: workspaceId, p_feature_key: "ca_suspense_roundtrip" }),
    supabase.rpc("has_plan_feature", { p_user_id: user.id, p_workspace_id: workspaceId, p_feature_key: "ca_maker_reviewer_workflow" }),
    supabase.rpc("has_plan_feature", { p_user_id: user.id, p_workspace_id: workspaceId, p_feature_key: "ca_invoice_bill_allocations" }),
  ]);

  const docs = (clientDocs || []).map((cd: any) => cd.documents).filter(Boolean);
  const docIds = docs.map((d: any) => d.id);

  let transactions: any[] = [];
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
    const ovMap = new Map((overrideRows || []).map((o: any) => [o.transaction_id, o]));
    const docMap = new Map(docs.map((d: any) => [d.id, d]));
    transactions = pagedTxRows.map((t: any) => {
      const doc = docMap.get(t.document_id);
      return {
        ...mapCAClientTransaction(t, ovMap.get(t.id), doc),
        bank_account_id: doc?.bank_account_id ?? null,
      };
    });
  }

  const features: CAFeatureFlags = {
    ca_multi_bank_accounts: featureChecks[0]?.data === true,
    ca_tally_masters_validation: featureChecks[1]?.data === true,
    ca_split_vouchers: featureChecks[2]?.data === true,
    ca_contra_auto_pairing: featureChecks[3]?.data === true,
    ca_suspense_roundtrip: featureChecks[4]?.data === true,
    ca_maker_reviewer_workflow: featureChecks[5]?.data === true,
    ca_invoice_bill_allocations: featureChecks[6]?.data === true,
  };

  const accountsList = (bankAccounts || []) as CABankAccount[];
  const accountHealth = computeClientBankAccountHealth(accountsList, docs, fyStart);
  const suspenseLedger = tallyProfile?.suspense_ledger || "Suspense A/c";
  const suspenseCount = transactions.filter(
    (t) => !t.ledger_account || t.ledger_account.toLowerCase() === suspenseLedger.toLowerCase(),
  ).length;
  const pendingReviewCount = transactions.filter((t) => t.review_required || t.category_review_required || t.review_status === "unreviewed").length;

  return {
    notFound: false as const,
    workspaceId,
    client,
    fyStart,
    caRole: (memberRole === "staff" ? "staff" : "partner") as "partner" | "staff",
    features,
    bankAccounts: accountsList,
    accountHealth,
    documents: docs,
    tallyProfile: tallyProfile || null,
    rules: rules || [],
    invoices: invoices || [],
    exports: exportsList || [],
    transactions,
    counters: {
      suspenseCount,
      pendingReviewCount,
      bankAccountCount: accountsList.length,
      unmappedDocCount: docs.filter((d: any) => d.status === "completed" && !d.bank_account_id).length,
    },
  };
}
