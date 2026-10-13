import {sumDecimals} from './decimal-format';
import {validCalendarDate} from './transaction-filters';

export type AccountingRow = {
  id:string; transaction_date:string; amount:string; direction:string; currency:string;
  merchant_raw?:string|null; merchant_name?:string|null; ledger_account?:string|null;
  review_required?:boolean; category_review_required?:boolean; merchant_name_incomplete?:boolean;
  splits?:{label:string;amount:string;ledger_account?:string|null}[];
};
export type Voucher = {id:string;date:string;type:'Payment'|'Receipt';narration:string;entries:{ledger:string;amount:string;debit:boolean}[]};

export function xmlText(value:string):string {
  // XML 1.0 forbids C0 controls, lone surrogate code points and Unicode
  // noncharacters, even though JavaScript strings can contain them.
  // Reject invalid input rather than silently changing accounting evidence.
  for(const character of value){
    const cp=character.codePointAt(0)!;
    if((cp<0x20&&cp!==0x09&&cp!==0x0a&&cp!==0x0d)||
      (cp>=0xd800&&cp<=0xdfff)||
      (cp>=0xfdd0&&cp<=0xfdef)||
      (cp&0xffff)===0xfffe||(cp&0xffff)===0xffff)
      throw Error('A ledger name or narration contains unsupported XML characters.');
  }
  return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
}

export function prepareVouchers(rows:AccountingRow[],bankLedger:string):{vouchers:Voucher[];issues:{id:string;message:string}[]} {
  const bank=bankLedger.trim();
  if(!bank||bank.length>160)throw Error('Enter the exact bank ledger name used in Tally (up to 160 characters).');
  xmlText(bank);
  const vouchers:Voucher[]=[],issues:{id:string;message:string}[]=[];
  for(const row of rows){
    let issue='';
    if(row.currency!=='INR')issue='Only INR vouchers are supported in this export.';
    else if(!validCalendarDate(row.transaction_date))issue='Transaction date is missing.';
    else if(!/^\d+(?:\.\d{1,4})?$/.test(row.amount)||!/[1-9]/.test(row.amount))issue='A positive exact amount is required.';
    else if(!['debit','credit'].includes(row.direction))issue='Debit or credit direction is required.';
    else if(row.review_required!==false||row.category_review_required!==false||row.merchant_name_incomplete!==false)issue='Finish reviewing this transaction first.';
    const parts=row.splits?.length?row.splits:[{label:row.merchant_name||'',amount:row.amount,ledger_account:row.ledger_account}];
    if(!issue&&parts.some(p=>!p.ledger_account?.trim()||p.ledger_account.trim()===bank))issue='Map each allocation to a ledger different from the bank ledger.';
    if(!issue&&parts.some(p=>!/^\d+(?:\.\d{1,4})?$/.test(p.amount)||!/[1-9]/.test(p.amount)))issue='Every allocation needs a positive exact amount.';
    if(!issue&&sumDecimals(parts.map(p=>p.amount))!==sumDecimals([row.amount]))issue='Allocations do not add up to the transaction amount.';
    if(issue){issues.push({id:row.id,message:issue});continue;}
    const payment=row.direction==='debit';
    const entries=parts.map(p=>({ledger:p.ledger_account!.trim(),amount:(payment?'-':'')+p.amount,debit:payment}));
    entries.push({ledger:bank,amount:(payment?'':'-')+row.amount,debit:!payment});
    if(sumDecimals(entries.map(e=>e.amount))!=='0')throw Error('Voucher totals do not balance.');
    vouchers.push({id:row.id,date:row.transaction_date.replaceAll('-',''),type:payment?'Payment':'Receipt',narration:row.merchant_raw||row.merchant_name||'',entries});
  }
  return {vouchers,issues};
}

/** Tally's XML format uses negative values for debit ledger entries. */
export function tallyXml(vouchers:Voucher[],company:string):string {
  if(!company.trim()||company.trim().length>160)throw Error('Enter the exact company name used in Tally.');
  const body=vouchers.map(v=>`<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER REMOTEID="bankverto-${xmlText(v.id)}" VCHTYPE="${v.type}" ACTION="Create" OBJVIEW="Accounting Voucher View"><DATE>${v.date}</DATE><VOUCHERTYPENAME>${v.type}</VOUCHERTYPENAME><PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW><ISINVOICE>No</ISINVOICE><NARRATION>${xmlText(v.narration)}</NARRATION>${v.entries.map(e=>`<ALLLEDGERENTRIES.LIST><LEDGERNAME>${xmlText(e.ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${e.debit?'Yes':'No'}</ISDEEMEDPOSITIVE><AMOUNT>${e.amount}</AMOUNT></ALLLEDGERENTRIES.LIST>`).join('')}</VOUCHER></TALLYMESSAGE>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${xmlText(company.trim())}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA>${body}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
}
