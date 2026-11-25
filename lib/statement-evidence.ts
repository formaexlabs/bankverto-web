const columns:Record<string,string>={date:'date',description:'description',amount:'amount',debit:'debit',credit:'credit',balance:'running balance',serial:'row number'};
export function inferredColumnNames(evidence:unknown):string[]{
 if(!evidence||typeof evidence!=='object')return [];
 const decision=(evidence as Record<string,unknown>).column_resolution;
 if(!decision||typeof decision!=='object')return [];
 const fields=(decision as Record<string,unknown>).inferred_fields;
 return Array.isArray(fields)?[...new Set(fields.filter((field):field is string=>typeof field==='string'&&Object.hasOwn(columns,field)).map(field=>columns[field]))]:[];
}
export type PendingStatementRow={statement_sequence:number;source_page?:number;source_row?:number;description:string;
 merchant_raw?:string;amount:string;currency:string;direction:'debit'|'credit'|null;transaction_date:string|null;
 running_balance?:string|null;extraction_evidence?:{printed_transaction_date?:string};review_pending_fields:string[]};
export function pendingStatementRows(metadata:unknown):PendingStatementRow[]{
 if(!metadata||typeof metadata!=='object')return [];
 const rows=(metadata as Record<string,unknown>).review_pending_rows;
 return Array.isArray(rows)?rows.filter((row):row is PendingStatementRow=>!!row&&typeof row==='object'&&Number.isInteger(row.statement_sequence)&&Array.isArray(row.review_pending_fields)):[];
}
const checkLabels:Record<string,string>={running_balance_chain:'The running balance chain is unavailable or incomplete.',transaction_year:'Some transaction dates have no verified year.',direction:'Some amounts have no verified debit or credit direction.',row_coverage:'Complete source row coverage could not be independently checked.'};
export function missingCheckLabels(metadata:Record<string,any>):string[]{
 const pending=pendingStatementRows(metadata);
 const checks=metadata?.extraction_quality?.missing_checks; 
 return Array.isArray(checks)?checks.filter((item):item is string=>typeof item==='string'&&Object.hasOwn(checkLabels,item)&&(item!=='transaction_year'||pending.some(row=>row.review_pending_fields.includes('transaction_date')))&&(item!=='direction'||pending.some(row=>row.review_pending_fields.includes('direction')))).map(item=>checkLabels[item]):[];
}

/** Older processing versions store reconciled endpoints in a nested record. */
export function statementBalanceEvidence(metadata:Record<string,any>){
 const reconciliation=metadata.balance_reconciliation;
 if(!reconciliation||!['ascending','descending'].includes(reconciliation.printed_order)
   ||![reconciliation.opening,reconciliation.closing].every(value=>typeof value==='string'&&/^-?[0-9]{1,16}(?:[.][0-9]{1,4})?$/.test(value)))return metadata;
 return {
  ...metadata,
  balance_verification_method:reconciliation.method==='statement_totals'?'statement_totals':'running_balance',
  opening_balance:metadata.opening_balance??reconciliation.opening,
  closing_balance:metadata.closing_balance??reconciliation.closing,
  opening_balance_check:metadata.opening_balance_check??(metadata.opening_balance==null?'matched':undefined),
  closing_balance_check:metadata.closing_balance_check??(metadata.closing_balance==null?'matched':undefined),
  net_change_check:metadata.net_change_check??(metadata.opening_balance==null&&metadata.closing_balance==null?'matched':undefined),
 };
}

type BalanceRow={statement_sequence:number|null;transaction_date:string;running_balance:string|null;amount:string;direction:string;currency:string};
function scaledBalance(value:unknown):bigint|null{
 if(typeof value!=='string'||! /^-?\d{1,16}(?:\.\d{1,4})?$/.test(value))return null;
 const [whole,fraction='']=value.replace(/^-/,'').split('.');
 const scaled=BigInt(whole)*BigInt(10000)+BigInt(fraction.padEnd(4,'0'));
 return value.startsWith('-')?-scaled:scaled;
}
function balanceText(value:bigint):string{
 const sign=value<BigInt(0)?'-':'',absolute=value<BigInt(0)?-value:value;
 return sign+(absolute/BigInt(10000)).toString()+'.'+(absolute%BigInt(10000)).toString().padStart(4,'0').replace(/0+$/,'').padEnd(2,'0');
}
/** Advisory arithmetic from the complete stored ledger, never independent source verification. */
export function calculatedStatementBalances(rows:BalanceRow[],expectedCount:number,metadata:Record<string,any>){
 if(rows.length!==expectedCount||rows.length<2||rows.length>10000||pendingStatementRows(metadata).length||Number(metadata.review_pending_count||0)>0)return null;
 const sorted=[...rows].sort((a,b)=>(a.statement_sequence??0)-(b.statement_sequence??0));
 const currency=sorted[0].currency;
 if(!/^[A-Z]{3}$/.test(currency)||currency==='XXX'||(metadata.currency&&metadata.currency!==currency))return null;
 const amounts:bigint[]=[],balances:bigint[]=[];
 for(const [i,row] of sorted.entries()){
  if(row.statement_sequence!==i+1||row.currency!==currency||!['credit','debit'].includes(row.direction)||!/^\d{4}-\d{2}-\d{2}$/.test(row.transaction_date))return null;
  const amount=scaledBalance(row.amount),balance=scaledBalance(row.running_balance);
  if(amount===null||amount<=BigInt(0)||balance===null)return null;
  amounts.push(row.direction==='credit'?amount:-amount);balances.push(balance);
 }
 function endpoints(reverse:boolean){
  const order=sorted.map((_,i)=>reverse?sorted.length-1-i:i);
  for(let i=1;i<order.length;i++){
   const prev=order[i-1],next=order[i];
   if(sorted[prev].transaction_date>sorted[next].transaction_date||balances[prev]+amounts[next]!==balances[next])return null;
  }
  const first=order[0],last=order[order.length-1];
  return {opening:balances[first]-amounts[first],closing:balances[last]};
 }
 const forward=endpoints(false),reverse=endpoints(true);
 if((!forward&&!reverse)||(forward&&reverse&&(forward.opening!==reverse.opening||forward.closing!==reverse.closing)))return null;
 const result=(forward||reverse)!;
 if(metadata.opening_balance!=null&&scaledBalance(String(metadata.opening_balance))!==result.opening)return null;
 if(metadata.closing_balance!=null&&scaledBalance(String(metadata.closing_balance))!==result.closing)return null;
 if(metadata.opening_balance_check==='ambiguous'||metadata.closing_balance_check==='ambiguous'||metadata.net_change_check==='mismatch')return null;
 return {opening:balanceText(result.opening),closing:balanceText(result.closing),currency};
}
