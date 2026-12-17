const columns:Record<string,string>={date:'date',description:'description',amount:'amount',debit:'debit',credit:'credit',balance:'running balance',serial:'row number'};
export function inferredColumnNames(evidence:unknown):string[]{
 if(!evidence||typeof evidence!=='object')return [];
 const decision=(evidence as Record<string,unknown>).column_resolution;
 if(!decision||typeof decision!=='object')return [];
 const fields=(decision as Record<string,unknown>).inferred_fields;
 return Array.isArray(fields)?[...new Set(fields.filter((field):field is string=>typeof field==='string'&&Object.hasOwn(columns,field)).map(field=>columns[field]))]:[];
}
export type PendingStatementRow={statement_sequence:number;source_page?:number;source_row?:number;description:string|null;
 merchant_raw?:string|null;amount:string|null;currency:string;direction:'debit'|'credit'|null;transaction_date:string|null;
 running_balance?:string|null;extraction_evidence?:{printed_transaction_date?:string};review_pending_fields:string[]};
export function pendingStatementRows(metadata:unknown):PendingStatementRow[]{
 if(!metadata||typeof metadata!=='object')return [];
 const record=metadata as Record<string,unknown>;
 if(record.suppress_review_items===true||record.mathematically_complete===true)return [];
 const rows=record.review_pending_rows;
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
 // Historical native/OCR metadata used shorter check names. Never label a
 // computed advisory as source-verified.
 metadata={...metadata,opening_balance_check:metadata.opening_balance_check??metadata.opening_check,closing_balance_check:metadata.closing_balance_check??metadata.closing_check};
 // Never revive historical calculated endpoints for an AI-read statement.
 if(metadata.verification==='model_extracted')return metadata;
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
 if(metadata.verification==='model_extracted')return null;
 if(rows.length!==expectedCount||rows.length<1||rows.length>10000||pendingStatementRows(metadata).length||Number(metadata.review_pending_count||0)>0)return null;
 const sorted=[...rows].sort((a,b)=>(a.statement_sequence??0)-(b.statement_sequence??0));
 const currency=sorted[0].currency;
 if(!/^[A-Z]{3}$/.test(currency)||currency==='XXX'||(metadata.currency&&metadata.currency!==currency))return null;
 const amounts:bigint[]=[],balances:(bigint|null)[]=[];
 if(['ambiguous','mismatch'].includes(metadata.opening_balance_check)||['ambiguous','mismatch'].includes(metadata.closing_balance_check)||metadata.net_change_check==='mismatch')return null;
 const explicitOpening=metadata.opening_balance==null?null:scaledBalance(String(metadata.opening_balance));
 const explicitClosing=metadata.closing_balance==null?null:scaledBalance(String(metadata.closing_balance));
 if((metadata.opening_balance!=null&&explicitOpening===null)||(metadata.closing_balance!=null&&explicitClosing===null))return null;
 for(const [i,row] of sorted.entries()){
  if(row.statement_sequence!==i+1||row.currency!==currency||!['credit','debit'].includes(row.direction)||!/^\d{4}-\d{2}-\d{2}$/.test(row.transaction_date))return null;
  const date=new Date(row.transaction_date+'T00:00:00Z');
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==row.transaction_date)return null;
  const amount=scaledBalance(row.amount),balance=scaledBalance(row.running_balance);
  if(amount===null||amount<BigInt(0)||(row.running_balance!=null&&balance===null))return null;
  amounts.push(row.direction==='credit'?amount:-amount);balances.push(balance);
 }
 const total=amounts.reduce((sum,amount)=>sum+amount,BigInt(0));
 const anchorCount=balances.filter(value=>value!==null).length;
 if(!anchorCount&&explicitOpening===null&&explicitClosing===null)return null;
 // Every running balance constrains the same opening value: posted balance
 // minus cumulative signed transactions. Missing running balances don't
 // invent new anchors; two inconsistent candidates invalidate that order.
 function endpoints(reverse:boolean){
  const order=sorted.map((_,i)=>reverse?sorted.length-1-i:i);
  let opening=explicitOpening??(explicitClosing===null?null:explicitClosing-total);
  let delta=BigInt(0);
  for(let i=0;i<order.length;i++){
   const next=order[i];
   if(anchorCount&&i>0&&sorted[order[i-1]].transaction_date>sorted[next].transaction_date)return null;
   delta+=amounts[next];
   const balance=balances[next];
   if(balance!==null){
    const candidate=balance-delta;
    if(opening!==null&&opening!==candidate)return null;
    opening=candidate;
   }
  }
  if(opening===null||explicitClosing!==null&&opening+total!==explicitClosing)return null;
  return {opening,closing:opening+total};
 }
 const forward=endpoints(false),reverse=endpoints(true);
 if((!forward&&!reverse)||(forward&&reverse&&(forward.opening!==reverse.opening||forward.closing!==reverse.closing)))return null;
 const result=(forward||reverse)!;
 // Don't display a computed balance beyond the supported monetary precision.
 if([result.opening,result.closing].some(value=>value<=-BigInt("100000000000000000000")||value>=BigInt("100000000000000000000")))return null;
 const basis=anchorCount===rows.length&&rows.length>1?'full_running_balance':anchorCount>1?'partial_running_balance':anchorCount===1?'single_running_balance':'statement_endpoint';
 return {opening:balanceText(result.opening),closing:balanceText(result.closing),currency,basis} as const;
}

export type RowSuggestion={amount:string;direction:'debit'|'credit'};
/**
 * Amount and direction implied by the printed running balances of a pending row and the row
 * before it. Offered to the reviewer to check against the original; never saved on its own.
 */
export function balanceSuggestions(rows:PendingStatementRow[],balanceBySequence:Map<number,string>,order:unknown):Record<number,RowSuggestion>{
 const result:Record<number,RowSuggestion>={};
 if(order!=='asc'&&order!=='desc')return result;
 const known=new Map(balanceBySequence);
 for(const row of rows)if(row.running_balance)known.set(row.statement_sequence,row.running_balance);
 for(const row of rows){
  if(!row.review_pending_fields.includes('amount'))continue;
  const current=scaledBalance(row.running_balance),previous=scaledBalance(known.get(row.statement_sequence+(order==='asc'?-1:1)));
  if(current===null||previous===null||current===previous)continue;
  const direction=current>previous?'credit' as const:'debit' as const;
  if(row.direction&&row.direction!==direction)continue;
  result[row.statement_sequence]={amount:balanceText(current>previous?current-previous:previous-current),direction};
 }
 return result;
}
