import writeExcelFile from 'write-excel-file/node';

const NUMERIC_HEADERS = new Set(['Statement row','Amount','Debit','Credit','Balance','Ledger Amount','Bill Amount']);
/** Excel supports only 15 significant decimal digits. Preserve larger exact
 * source values as strings rather than silently rounding financial evidence. */
export function workbookCell(header:string,value:unknown) {
  const text=String(value??'');
  if(NUMERIC_HEADERS.has(header)&&/^-?\d+(?:\.\d+)?$/.test(text)){
    const digits=text.replace(/^-/, '').replace('.', '').replace(/^0+/, '').replace(/0+$/, '');
    const number=Number(text);
    if(digits.length<=15&&Number.isFinite(number)){
      return {value:number,type:Number,format:header==='Statement row'?'0':'#,##0.00##'};
    }
  }
  // Explicit String cells cannot execute spreadsheet formulas.
  return {value:text,type:String};
}
export async function transactionWorkbook(headers: readonly string[], rows: unknown[][]) {
  const data = [headers.map(value => ({value, type: String, fontWeight: 'bold' as const})),
    ...rows.map(row => row.map((value,index) => workbookCell(headers[index],value)))];
  return writeExcelFile(data, {sheet: 'Transactions', stickyRowsCount: 1,
    columns: headers.map(header => ({width: Math.min(40, Math.max(16, header.length + 3))}))}).toBuffer();
}
