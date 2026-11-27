import {sumDecimals} from './decimal-format';
import {validCalendarDate} from './transaction-filters';

export type AccountingRow = {
  id:string; transaction_date:string; amount:string; direction:string; currency:string;
  bank_reference?:string|null; invoice_number?:string|null; invoice_counterparty?:string|null; payment_rail?:string|null; voucher_type_override?:'Payment'|'Receipt'|'Contra'|null; ledger_kind?:'cash'|'bank'|null;
  merchant_raw?:string|null; merchant_name?:string|null; ledger_account?:string|null;
  review_required?:boolean; category_review_required?:boolean; merchant_name_incomplete?:boolean;
  splits?:{label:string;amount:string;ledger_account?:string|null}[];
};
export type Voucher = {id:string;date:string;type:'Payment'|'Receipt'|'Contra';narration:string;bankReference?:string;paymentRail?:string;invoiceNumber?:string;entries:{ledger:string;amount:string;debit:boolean}[]};

export function xmlText(value:string):string {
  value=value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,' ');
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

function xmlName(value:string):string{
 if(/[\x00-\x1f]/.test(value))throw Error('Ledger and company names cannot contain control characters.');
 return xmlText(value);
}
export function prepareVouchers(rows:AccountingRow[],bankLedger:string,options:{suspenseLedger?:string;allowUnreviewed?:boolean}={}):{vouchers:Voucher[];issues:{id:string;message:string}[]} {
  const bank=bankLedger.trim();
  if(!bank||bank.length>160)throw Error('Enter the exact bank ledger name used in Tally (up to 160 characters).');
  xmlName(bank);
  const suspense=(options.suspenseLedger??'Suspense A/c').trim();
  if(!suspense||suspense.length>160||suspense===bank)throw Error('Choose a suspense ledger different from the bank ledger.');
  xmlName(suspense);
  const vouchers:Voucher[]=[],issues:{id:string;message:string}[]=[];
  for(const row of rows){
    let issue='';
    if(row.currency!=='INR')issue='Only INR vouchers are supported in this export.';
    else if(!validCalendarDate(row.transaction_date))issue='Transaction date is missing.';
    else if(!/^\d+(?:\.\d{1,4})?$/.test(row.amount)||!/[1-9]/.test(row.amount))issue='A positive exact amount is required.';
    else if(!['debit','credit'].includes(row.direction))issue='Debit or credit direction is required.';
    else if((row.voucher_type_override==='Payment'&&row.direction!=='debit')||(row.voucher_type_override==='Receipt'&&row.direction!=='credit'))issue='The voucher override conflicts with the transaction direction.';
    else if(!options.allowUnreviewed&&(row.review_required!==false||row.category_review_required!==false||row.merchant_name_incomplete!==false))issue='Finish reviewing this transaction first.';
    const parts=(row.splits?.length?row.splits:[{label:row.merchant_name||'',amount:row.amount,ledger_account:row.ledger_account||row.invoice_counterparty}]).map(p=>({...p,ledger_account:p.ledger_account?.trim()||suspense}));
    if(!issue&&parts.some(p=>!p.ledger_account?.trim()||p.ledger_account.trim()===bank))issue='Map each allocation to a ledger different from the bank ledger.';
    if(!issue&&parts.some(p=>!/^\d+(?:\.\d{1,4})?$/.test(p.amount)||!/[1-9]/.test(p.amount)))issue='Every allocation needs a positive exact amount.';
    if(!issue&&sumDecimals(parts.map(p=>p.amount))!==sumDecimals([row.amount]))issue='Allocations do not add up to the transaction amount.';
    if(issue){issues.push({id:row.id,message:issue});continue;}
    const payment=row.direction==='debit';
    const entries=parts.map(p=>({ledger:p.ledger_account!.trim(),amount:(payment?'-':'')+p.amount,debit:payment}));
    entries.push({ledger:bank,amount:(payment?'':'-')+row.amount,debit:!payment});
    if(sumDecimals(entries.map(e=>e.amount))!=='0')throw Error('Voucher totals do not balance.');
    const contra=row.voucher_type_override==='Contra'||row.ledger_kind==='cash'||row.ledger_kind==='bank'||(parts.length===1&&parts[0].ledger_account.toLowerCase()==='cash');
    vouchers.push({id:row.id,date:row.transaction_date.replaceAll('-',''),type:row.voucher_type_override||(contra?'Contra':payment?'Payment':'Receipt'),narration:row.merchant_raw||row.merchant_name||'',bankReference:row.bank_reference||undefined,paymentRail:row.payment_rail||undefined,invoiceNumber:parts.length===1&&parts[0].ledger_account===row.invoice_counterparty?row.invoice_number||undefined:undefined,entries});
  }
  return {vouchers,issues};
}

/** Tally's XML format uses negative values for debit ledger entries. */
export function tallyXml(vouchers:Voucher[],company:string):string {
  if(!company.trim()||company.trim().length>160)throw Error('Enter the exact company name used in Tally.');
  const body=vouchers.map(v=>{
    const guid='bv-'+v.id;
    const bank=v.entries[v.entries.length-1];
    return `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER REMOTEID="${xmlText(guid)}" VCHTYPE="${v.type}" ACTION="Create" OBJVIEW="Accounting Voucher View"><GUID>${xmlText(guid)}</GUID><DATE>${v.date}</DATE><EFFECTIVEDATE>${v.date}</EFFECTIVEDATE><VOUCHERTYPENAME>${v.type}</VOUCHERTYPENAME><PARTYLEDGERNAME>${xmlName(v.entries[0].ledger)}</PARTYLEDGERNAME><PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW><ISINVOICE>No</ISINVOICE><NARRATION>${xmlText(v.narration)}</NARRATION>${v.entries.map((e,i)=>`<ALLLEDGERENTRIES.LIST><LEDGERNAME>${xmlName(e.ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${e.debit?'Yes':'No'}</ISDEEMEDPOSITIVE><ISPARTYLEDGER>${e===bank||v.type==='Contra'?'No':'Yes'}</ISPARTYLEDGER><AMOUNT>${e.amount}</AMOUNT>${e===bank?`<BANKALLOCATIONS.LIST><DATE>${v.date}</DATE><INSTRUMENTDATE>${v.date}</INSTRUMENTDATE><NAME>${xmlText(guid)}</NAME><TRANSACTIONTYPE>${v.paymentRail?.toLowerCase()==='cheque'?'Cheque':'e-Fund Transfer'}</TRANSACTIONTYPE>${v.bankReference?`<INSTRUMENTNUMBER>${xmlText(v.bankReference)}</INSTRUMENTNUMBER>`:''}<PAYMENTFAVOURING>${xmlName(v.entries[0].ledger)}</PAYMENTFAVOURING><AMOUNT>${e.amount}</AMOUNT></BANKALLOCATIONS.LIST>`:i===0&&v.invoiceNumber?`<BILLALLOCATIONS.LIST><NAME>${xmlText(v.invoiceNumber)}</NAME><BILLTYPE>Agst Ref</BILLTYPE><AMOUNT>${e.amount}</AMOUNT></BILLALLOCATIONS.LIST>`:''}</ALLLEDGERENTRIES.LIST>`).join('')}</VOUCHER></TALLYMESSAGE>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${xmlName(company.trim())}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA>${body}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
}
