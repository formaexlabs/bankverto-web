import writeExcelFile from 'write-excel-file/node';
import {sanitizeSpreadsheetText} from './rows.ts';

const NUMERIC_HEADERS = new Set(['Statement row','Amount','Debit','Credit','Debit (Dr)','Credit (Cr)','Balance','Running balance','Ledger Amount','Bill Amount','Money in','Money out','Net movement','Rows','Voucher count','Unknown direction','Unusable amount','Spending','Available','Spent','Remaining','Closing balance','Estimated commitments','Discretionary remaining','Unknown periods','Credits','Debits']);
/** Excel supports only 15 significant decimal digits. Preserve larger exact
 * source values as strings rather than silently rounding financial evidence. */
export function workbookCell(header:string,value:unknown) {
  const text=String(value??'');
  if(NUMERIC_HEADERS.has(header)&&/^-?\d+(?:\.\d+)?$/.test(text)){
    const digits=text.replace(/^-/, '').replace('.', '').replace(/^0+/, '').replace(/0+$/, '');
    const number=Number(text);
    if(digits.length<=15&&Number.isFinite(number)){
      return {value:number,type:Number,format:['Statement row','Rows','Voucher count','Unknown direction','Unusable amount','Unknown periods','Credits','Debits'].includes(header)?'0':'#,##0.00##'};
    }
  }
  // Explicit String cells cannot execute spreadsheet formulas; prefix formula
  // triggers so untrusted bank narrations stay literal in every spreadsheet app.
  return {value:sanitizeSpreadsheetText(text),type:String};
}
type Sheet={name:string;headers:readonly string[];rows:unknown[][]};
const sheet=(name:string,headers:readonly string[],rows:unknown[][])=>({
  sheet:name, stickyRowsCount:1,
  columns:headers.map(header=>({width:Math.min(40,Math.max(16,header.length+3))})),
  data:[headers.map(value=>({value:sanitizeSpreadsheetText(value),type:String,fontWeight:'bold' as const})),
    ...rows.map(row=>row.map((value,index)=>workbookCell(headers[index],value)))],
});
/** Currency-separated, exact post-extraction totals. An incomplete source amount
 * or direction is counted, never guessed. This does not verify bank balances. */
export function exportSummary(snapshot:readonly Record<string,unknown>[]):Sheet {
  const totals=new Map<string,{rows:number;credit:bigint;debit:bigint;unknown:number;invalid:number}>();
  for(const row of snapshot){
    const currency=typeof row.currency==='string'&&/^[A-Z]{3}$/.test(row.currency)?row.currency:'XXX';
    const t=totals.get(currency)??{rows:0,credit:BigInt(0),debit:BigInt(0),unknown:0,invalid:0};
    totals.set(currency,t);t.rows++;
    const m=typeof row.amount==='string'&&/^(\d{1,16})(?:\.(\d{1,4}))?$/.exec(row.amount);
    if(!m){t.invalid++;continue;}
    const amount=BigInt(m[1])*BigInt(10000)+BigInt((m[2]??'').padEnd(4,'0'));
    if(row.direction==='credit')t.credit+=amount;
    else if(row.direction==='debit')t.debit+=amount;
    else t.unknown++;
  }
  const exact=(n:bigint)=>{const a=n<BigInt(0)?-n:n;return (n<BigInt(0)?'-':'')+String(a/BigInt(10000))+'.'+String(a%BigInt(10000)).padStart(4,'0');};
  return {name:'Summary',headers:['Currency','Rows','Money in','Money out','Net movement','Unknown direction','Unusable amount'],
    rows:[...totals.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([currency,t])=>[
      currency,t.rows,exact(t.credit),exact(t.debit),exact(t.credit-t.debit),t.unknown,t.invalid,
    ])};
}
export async function transactionWorkbook(headers: readonly string[], rows: unknown[][], extras:Sheet[]=[]){
  const first=sheet('Transactions',headers,rows);
  if(!extras.length)return writeExcelFile(first.data,{sheet:first.sheet,stickyRowsCount:first.stickyRowsCount,columns:first.columns}).toBuffer();
  return writeExcelFile([first,...extras.map(s=>sheet(s.name,s.headers,s.rows))]).toBuffer();
}

/** Report sheets carry an explicit scope and availability row, even when empty. */
export async function personalReportWorkbook(sections:readonly {name:string;note:string;headers:string[];rows:unknown[][];status:string}[]){
  return writeExcelFile(sections.map(s=>{
    const base=sheet(s.name,s.headers,s.rows);
    return {...base,stickyRowsCount:3,data:[
      [{value:sanitizeSpreadsheetText(s.note),type:String}], [{value:sanitizeSpreadsheetText('Status: '+s.status),type:String}],
      ...base.data
    ]};
  })).toBuffer();
}
