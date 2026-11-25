export const exportHeaders = ['Statement row', 'Transaction date', 'Time', 'Transaction meaning', 'Original bank narration', 'Amount', 'Transaction type'];

export function transactionExportRow(row: Record<string, unknown>): unknown[] {
  return [row.statement_sequence, row.transaction_date, row.transaction_time,
    typeof row.description==='string'&&row.description.trim()&&typeof row.merchant_raw==='string'&&row.description.trim()!==row.merchant_raw.trim()?row.description:row.transaction_label, row.merchant_raw, row.amount, row.transaction_type];
}

export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[\s\u0000-\u001f]*[=+\-@]/u.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
