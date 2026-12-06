import { createClient } from "@/lib/supabase/server";
import PersonalLedgerClient, { type PersonalLedgerRow } from "./PersonalLedgerClient";

export default async function TransactionsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: workspaceId } = await supabase.rpc("ensure_personal_workspace");
  if (!workspaceId) return null;

  const [{ data: txRows }, { data: categories }, { data: docs }, { data: accounts }] = await Promise.all([
    supabase
      .from("transactions")
      .select(
        "id, document_id, transaction_date, raw_narration, merchant_raw, merchant_name, description, transaction_label, manual_description, humanized_description, humanized_source, category_id, direction, amount, currency, running_balance, recurring, subscription",
      )
      .eq("workspace_id", workspaceId)
      .order("transaction_date", { ascending: false })
      .order("statement_sequence", { ascending: false, nullsFirst: false })
      .order("id", { ascending: false })
      .limit(500),
    supabase.from("categories").select("id, name, kind").or(`workspace_id.is.null,workspace_id.eq.${workspaceId}`).order("name"),
    supabase.from("documents").select("id, financial_account_id").eq("workspace_id", workspaceId),
    supabase.from("financial_accounts").select("id, name").eq("workspace_id", workspaceId),
  ]);

  const catMap = new Map((categories || []).map((c) => [c.id, c.name]));
  const accMap = new Map((accounts || []).map((a) => [a.id, a.name]));
  const docAccMap = new Map((docs || []).map((d) => [d.id, d.financial_account_id ? accMap.get(d.financial_account_id) ?? null : null]));

  const rows: PersonalLedgerRow[] = (txRows || []).map((t: any) => ({
    id: t.id,
    transaction_date: t.transaction_date,
    raw_narration: t.raw_narration || t.merchant_raw || t.description || "",
    humanized_description: t.manual_description || t.humanized_description || t.transaction_label || t.description || "",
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
  }));

  return <PersonalLedgerClient initialRows={rows} categories={categories || []} />;
}
