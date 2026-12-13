import { transactionMeaning } from "@/lib/transaction-meaning";

export const CA_CLIENT_TX_SELECT = [
  "id",
  "document_id",
  "transaction_date",
  "merchant_raw",
  "raw_narration",
  "merchant_name",
  "merchant_name_source",
  "counterparty_name",
  "semantic_counterparty",
  "semantic_model",
  "category_source",
  "description",
  "transaction_label",
  "manual_description",
  "humanized_description",
  "humanized_source",
  "transaction_intent",
  "payment_rail",
  "purpose_context",
  "ca_voucher_type",
  "ca_tally_primary_group",
  "ca_suggested_ledger",
  "ca_compliance_tags",
  "amount",
  "currency",
  "direction",
  "running_balance",
  "source_page",
  "source_row",
  "source_bbox",
  "review_required",
  "category_review_required",
  "ca_flagged_for_query",
  "statement_sequence",
  "voucher_type",
  "contra_pair_id",
  "paired_transaction_id",
  "is_contra_secondary",
  "review_status",
  "reviewed_by",
  "reviewed_at",
  "exported_at",
].join(", ");

/** Maps a CA transaction row with Tally overrides, document metadata, and clean fallback meaning. */
export function mapCAClientTransaction(t: any, ov: any, doc: any) {
  const raw = t.raw_narration || t.merchant_raw || t.description || "";
  const savedHuman = t.manual_description || t.humanized_description || t.transaction_label;
  const cleanFallback = transactionMeaning({
    merchant_raw: t.merchant_raw || raw,
    description: t.description,
    transaction_label: t.transaction_label,
    manual_description: t.manual_description,
    merchant_name: t.merchant_name || t.counterparty_name,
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
    ...t,
    raw_narration: raw,
    humanized_description: displayDesc,
    ledger_account: ov?.ledger_account ?? null,
    voucher_type: ov?.voucher_type_override ?? t.voucher_type ?? t.ca_voucher_type ?? (t.direction === "credit" ? "Receipt" : "Payment"),
    contra_pair_id: t.contra_pair_id ?? null,
    paired_transaction_id: t.paired_transaction_id ?? null,
    is_contra_secondary: Boolean(t.is_contra_secondary),
    review_status: t.review_status ?? "unreviewed",
    reviewed_by: t.reviewed_by ?? null,
    reviewed_at: t.reviewed_at ?? null,
    exported_at: t.exported_at ?? null,
    suggested_ledger: t.ca_suggested_ledger ?? null,
    tally_primary_group: t.ca_tally_primary_group ?? null,
    compliance_tags: Array.isArray(t.ca_compliance_tags) ? t.ca_compliance_tags : [],
    payment_rail: t.payment_rail ?? null,
    purpose_context: t.purpose_context ?? null,
    source_deleted_at: doc?.source_deleted_at ?? null,
    document_filename: doc?.original_filename ?? "Statement",
  };
}
