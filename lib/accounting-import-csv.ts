import {csvCell} from './exports';

/** Offline bank-feed CSV mapping for manual import, not QuickBooks/Xero API synchronization.
 * Values remain exact numeric strings; don't coerce amounts via JS Number.
 */
export type AccountingImportTarget='quickbooks'|'xero';
const MONEY=/^(?:0|[1-9][0-9]{0,16})(?:\.[0-9]{1,4})?$/;
const DATE=/^\d{4}-\d{2}-\d{2}$/;
function plain(value:unknown):string{return typeof value==='string'?value:String(value??'')}
function safeDescription(input:unknown,max=250):string{
 const str=plain(input).replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
 return str.slice(0,max);
}
export function accountingImportCsv(rows:Record<string,unknown>[],target:AccountingImportTarget){
 if(target!=='quickbooks'&&target!=='xero')throw Error('unsupported_accounting_target');
 if(!Array.isArray(rows)||rows.length===0)throw Error('no_statement_transactions');
 if(rows.length>1000)throw Error('statement_import_row_limit');
 const firstCurrency=plain(rows[0].currency);
 if(!/^[A-Z]{3}$/.test(firstCurrency))throw Error('invalid_bank_currency');
 const headers=target==='quickbooks'?['Date','Description','Amount']:['Date','Amount','Payee','Description','Reference'];
 const data:unknown[][]=[headers];
 for(const r of rows){
  const amount=plain(r.amount),date=plain(r.transaction_date);
  if(!DATE.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||
   new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw Error('invalid_statement_date');
  if(!MONEY.test(amount)||!/\d*[1-9]/.test(amount))throw Error('invalid_statement_amount');
  if(r.currency!==firstCurrency)throw Error('mixed_currency_bank_statement');
  if(r.direction!=='credit'&&r.direction!=='debit')throw Error('invalid_transaction_direction');
  const signed=(r.direction==='debit'?'-':'')+amount;
  const formattedDate=date.slice(8,10)+'/'+date.slice(5,7)+'/'+date.slice(0,4);
  const name=safeDescription(r.merchant_name||r.merchant_raw||r.description);
  if(target==='quickbooks')data.push([formattedDate,name||'Statement transaction',signed]);
  else data.push([formattedDate,signed,name||'Unidentified payee',
    safeDescription(r.merchant_raw||r.description||r.transaction_label),safeDescription(r.bank_reference,255)]);
 }
 const payload='\ufeff'+data.map(line=>line.map(csvCell).join(',')).join('\r\n')+'\r\n';
 if(target==='quickbooks'&&Buffer.byteLength(payload,'utf8')>350*1024)throw Error('quickbooks_csv_350kb_limit');
 return {csv:payload,rows:rows.length,currency:firstCurrency};
}
