import writeExcelFile from 'write-excel-file/node';

export async function transactionWorkbook(headers: readonly string[], rows: unknown[][]) {
  // Explicit strings preserve database decimal precision and never become formulas.
  const data = [headers.map(value => ({value, type: String, fontWeight: 'bold' as const})),
    ...rows.map(row => row.map(value => ({value: String(value ?? ''), type: String})))];
  return writeExcelFile(data, {sheet: 'Transactions', stickyRowsCount: 1,
    columns: headers.map(header => ({width: Math.min(40, Math.max(16, header.length + 3))}))}).toBuffer();
}
