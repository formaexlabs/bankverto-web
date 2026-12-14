import { createClient } from "@/lib/supabase/server";
import { transactionMeaning } from "@/lib/transaction-meaning";
import { getPersonalCrossAccountCandidates } from "@/lib/cross-account-transfers";
import PersonalLedgerClient, { type PersonalLedgerRow } from "./PersonalLedgerClient";
import TransferReview from "./TransferReview";

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string; from?: string; to?: string }>;
}) {
  const query = (await searchParams) ?? {};
  if (query.tab === "transfers") {
    return <TransferReview query={{ from: query.from, to: query.to }} />;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: workspaceId } = await supabase.rpc("ensure_personal_workspace");
  if (!workspaceId) return null;

  const [{ data: txRows }, { data: categories }, { data: docs }, { data: accounts }, crossAccountCandidates] = await Promise.all([
    supabase
      .from("transactions")
      .select(
        "id, document_id, transaction_date, raw_narration, merchant_raw, merchant_name, merchant_name_source, description, transaction_label, manual_description, humanized_description, humanized_source, semantic_model, semantic_counterparty, payment_rail, category_id, category_source, direction, amount, currency, running_balance, recurring, subscription",
      )
      .eq("workspace_id", workspaceId)
      .not("duplicate_candidate", "is", true)
      .order("transaction_date", { ascending: false })
      .order("statement_sequence", { ascending: false, nullsFirst: false })
      .order("id", { ascending: false })
      .limit(500),
    supabase.from("categories").select("id, name, kind").or(`workspace_id.is.null,workspace_id.eq.${workspaceId}`).order("name"),
    supabase.from("documents").select("id, financial_account_id").eq("workspace_id", workspaceId),
    supabase.from("financial_accounts").select("id, name").eq("workspace_id", workspaceId),
    getPersonalCrossAccountCandidates(supabase, workspaceId).catch(() => []),
  ]);

  const catMap = new Map((categories || []).map((c) => [c.id, c.name]));
  const accMap = new Map((accounts || []).map((a) => [a.id, a.name]));
  const docAccMap = new Map((docs || []).map((d) => [d.id, d.financial_account_id ? accMap.get(d.financial_account_id) ?? null : null]));

  const rows: PersonalLedgerRow[] = (txRows || []).map((t: any) => {
    const raw = t.raw_narration || t.merchant_raw || t.description || "";
    const savedHuman = t.manual_description || t.humanized_description || t.transaction_label;
    const cleanFallback = transactionMeaning({
      merchant_raw: t.merchant_raw || raw,
      description: t.description,
      transaction_label: t.transaction_label,
      manual_description: t.manual_description,
      merchant_name: t.merchant_name,
      merchant_name_source: t.merchant_name_source,
      semantic_counterparty: t.semantic_counterparty,
      semantic_model: t.semantic_model,
      payment_rail: t.payment_rail,
      category_source: t.category_source,
      direction: t.direction,
    }).title;
    const displayDesc =
      t.manual_description ||
      (savedHuman && savedHuman !== raw ? savedHuman : cleanFallback) ||
      raw;
    return {
      id: t.id,
      transaction_date: t.transaction_date,
      raw_narration: raw,
      humanized_description: displayDesc,
      humanized_source: t.humanized_source || "ai_gemma4",
      merchant_name: t.merchant_name,
      category_id: t.category_id,
      category_name: t.category_id ? catMap.get(t.category_id) ?? null : null,
      account_name: docAccMap.get(t.document_id) ?? null,
      direction: t.direction,
      amount: String(t.amount),
      currency: t.currency || "INR",
      running_balance: t.running_balance != null ? String(t.running_balance) : null,
      recurring: Boolean(t.recurring),
      subscription: Boolean(t.subscription),
    };
  });

  return (
    <PersonalLedgerClient
      initialRows={rows}
      categories={categories || []}
      crossAccountCandidateCount={crossAccountCandidates.length}
    />
  );
}
