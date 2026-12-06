import {transactionMeaning} from '../transaction-meaning.ts';

export const exportHeaders = ['Statement row', 'Transaction date', 'Time', 'Transaction meaning', 'Original bank narration', 'Amount', 'Transaction type'];

export function transactionExportRow(row: Record<string, unknown>): unknown[] {
  const meaning =
    typeof row.manual_description === 'string' && row.manual_description.trim()
      ? row.manual_description.trim()
      : transactionMeaning(row as Parameters<typeof transactionMeaning>[0]).title;
  return [row.statement_sequence, row.transaction_date, row.transaction_time,
    meaning, row.merchant_raw, row.amount, row.transaction_type];
}

export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[\s\u0000-\u001f]*[=+\-@]/u.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
