import {transactionMeaning} from '../transaction-meaning.ts';

export const exportHeaders = [
  'Statement row',
  'Transaction date',
  'Value / Time',
  'Transaction meaning',
  'Counterparty / Merchant',
  'Category',
  'Payment rail',
  'Debit (Dr)',
  'Credit (Cr)',
  'Running balance',
  'Reference / UTR',
  'Original bank narration',
];

export function transactionExportRow(row: Record<string, unknown>, lens: 'personal' | 'ca' = 'personal'): unknown[] {
  const meaning = transactionMeaning(row as Parameters<typeof transactionMeaning>[0], lens);
  const amount = row.amount ?? '';
  return [
    row.statement_sequence,
    row.transaction_date,
    row.transaction_time ?? '',
    meaning.title,
    meaning.counterparty ?? '',
    row.transaction_type || meaning.inferredCategory || 'Uncategorized',
    meaning.railLabel ?? '',
    row.direction === 'debit' ? amount : '',
    row.direction === 'credit' ? amount : '',
    row.balance ?? '',
    meaning.reference ?? '',
    row.merchant_raw ?? '',
  ];
}

export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[\s\u0000-\u001f]*[=+\-@]/u.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
