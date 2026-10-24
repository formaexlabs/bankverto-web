export const exportHeaders = ['Statement row', 'Transaction date', 'Time', 'Transaction meaning', 'Original bank narration', 'Amount', 'Transaction type'];

export function transactionExportRow(row: Record<string, unknown>): unknown[] {
  return [row.statement_sequence, row.transaction_date, row.transaction_time,
    row.transaction_label, row.merchant_raw, row.amount, row.transaction_type];
}
