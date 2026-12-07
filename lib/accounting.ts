import {sumDecimals} from './decimal-format';
import {transactionMeaning} from './transaction-meaning';
import {validCalendarDate} from './transaction-filters';

export type AccountingRow = {
  id:string; transaction_date:string; amount:string; direction:string; currency:string;
  bank_reference?:string|null; invoice_number?:string|null; invoice_counterparty?:string|null; payment_rail?:string|null; voucher_type_override?:'Payment'|'Receipt'|'Contra'|null; ledger_kind?:'cash'|'bank'|null;
  merchant_raw?:string|null; merchant_name?:string|null; ledger_account?:string|null;
  description?:string|null; manual_description?:string|null; transaction_label?:string|null; semantic_model?:string|null; semantic_counterparty?:string|null; transaction_type?:string|null;
  review_required?:boolean; category_review_required?:boolean; merchant_name_incomplete?:boolean;
  splits?:{label:string;amount:string;ledger_account?:string|null;dr_cr?:'Dr'|'Cr'|null;tally_group?:string|null;bill_ref?:string|null;narration_suffix?:string|null}[];
  bill_allocations?:{invoiceNumber:string;ledger:string;amount:string}[];
  is_contra_secondary?:boolean;
  paired_transaction_id?:string|null;
  exported_at?:string|null;
};

export type SplitPresetKind = 'bank_charges_gst' | 'receipt_tds' | 'loan_emi';

export function buildSplitPreset(
  preset: SplitPresetKind,
  amountStr: string,
  options?: {
    bankChargesLedger?: string;
    cgstLedger?: string;
    sgstLedger?: string;
    tdsLedger?: string;
    partyLedger?: string;
    tdsPercent?: number;
    loanPrincipalLedger?: string;
    loanInterestLedger?: string;
    principalAmount?: string;
  },
): { label: string; amount: string; ledger_account: string; dr_cr: 'Dr' | 'Cr' }[] {
  const num = Number(amountStr);
  if (!Number.isFinite(num) || num <= 0) return [];
  const fmt = (n: number) => n.toFixed(2);
  if (preset === 'bank_charges_gst') {
    const base = Math.round((num / 1.18) * 100) / 100;
    const cgst = Math.round((base * 0.09) * 100) / 100;
    const sgst = Math.round((num - base - cgst) * 100) / 100;
    return [
      { label: 'Bank Charges', amount: fmt(base), ledger_account: options?.bankChargesLedger || 'Bank Charges', dr_cr: 'Dr' },
      { label: 'Input CGST @ 9%', amount: fmt(cgst), ledger_account: options?.cgstLedger || 'Input CGST', dr_cr: 'Dr' },
      { label: 'Input SGST @ 9%', amount: fmt(sgst), ledger_account: options?.sgstLedger || 'Input SGST', dr_cr: 'Dr' },
    ];
  }
  if (preset === 'receipt_tds') {
    const rate = options?.tdsPercent ?? 10;
    const gross = Math.round((num / (1 - rate / 100)) * 100) / 100;
    const tds = Math.round((gross - num) * 100) / 100;
    return [
      { label: `Customer Receipt (Gross)`, amount: fmt(gross), ledger_account: options?.partyLedger || 'Sundry Debtors', dr_cr: 'Cr' },
      { label: `TDS Receivable (${rate}%)`, amount: fmt(tds), ledger_account: options?.tdsLedger || 'TDS Receivable', dr_cr: 'Dr' },
    ];
  }
  // loan_emi
  const principal = options?.principalAmount && Number(options.principalAmount) > 0 && Number(options.principalAmount) < num
    ? Math.round(Number(options.principalAmount) * 100) / 100
    : Math.round(num * 0.84 * 100) / 100;
  const interest = Math.round((num - principal) * 100) / 100;
  return [
    { label: 'Loan Principal', amount: fmt(principal), ledger_account: options?.loanPrincipalLedger || 'Secured Loans', dr_cr: 'Dr' },
    { label: 'Interest on Loan', amount: fmt(interest), ledger_account: options?.loanInterestLedger || 'Interest on Loan', dr_cr: 'Dr' },
  ];
}
export type Voucher = {id:string;date:string;type:'Payment'|'Receipt'|'Contra';narration:string;bankReference?:string;paymentRail?:string;invoiceNumber?:string;suggestedParty?:string;entries:{ledger:string;amount:string;debit:boolean;billAllocations?:{invoiceNumber:string;amount:string}[]}[]};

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
export function prepareVouchers(rows:AccountingRow[],bankLedger:string,options:{suspenseLedger?:string;allowUnreviewed?:boolean;includeExported?:boolean}={}):{vouchers:Voucher[];issues:{id:string;message:string}[]} {
  const bank=bankLedger.trim();
  if(!bank||bank.length>160)throw Error('Enter the exact bank ledger name used in Tally (up to 160 characters).');
  xmlName(bank);
  const suspense=(options.suspenseLedger??'Suspense A/c').trim();
  if(!suspense||suspense.length>160||suspense===bank)throw Error('Choose a suspense ledger different from the bank ledger.');
  xmlName(suspense);
  const vouchers:Voucher[]=[],issues:{id:string;message:string}[]=[];
  for(const row of rows){
    if(row.is_contra_secondary)continue;
    if(!options.includeExported&&row.exported_at)continue;
    let issue='';
    if(row.currency!=='INR')issue='Only INR vouchers are supported in this export.';
    else if(!validCalendarDate(row.transaction_date))issue='Transaction date is missing.';
    else if(!/^\d+(?:\.\d{1,4})?$/.test(row.amount)||!/[1-9]/.test(row.amount))issue='A positive exact amount is required.';
    else if(!['debit','credit'].includes(row.direction))issue='Debit or credit direction is required.';
    else if((row.voucher_type_override==='Payment'&&row.direction!=='debit')||(row.voucher_type_override==='Receipt'&&row.direction!=='credit'))issue='The voucher override conflicts with the transaction direction.';
    else if(!options.allowUnreviewed&&(row.review_required!==false||row.category_review_required!==false||row.merchant_name_incomplete!==false))issue='Finish reviewing this transaction first.';
    type Part={label:string;amount:string;ledger_account:string;dr_cr?:'Dr'|'Cr'|null;billAllocations?:{invoiceNumber:string;amount:string}[]};
    const validAmount=(amount:string)=>/^\d+(?:\.\d{1,4})?$/.test(amount)&&/[1-9]/.test(amount);
    const billRows=row.bill_allocations??[];
    let parts:Part[]=(row.splits?.length?row.splits:[{label:row.merchant_name||'',amount:row.amount,ledger_account:row.ledger_account||row.invoice_counterparty,dr_cr:null}]).map(p=>({...p,ledger_account:p.ledger_account?.trim()||suspense}));
    if(!issue&&billRows.length){
      if(billRows.some(b=>!validAmount(b.amount)||!b.invoiceNumber?.trim()||!b.ledger?.trim()))issue='Each linked bill requires an exact amount, invoice reference and party ledger.';
      else if(sumDecimals([row.amount,...billRows.map(b=>'-'+b.amount)]).startsWith('-'))issue='Bill allocations exceed the statement payment.';
      else {
        // Accounting-only allocation: preserve confirmed invoice references and
        // explicit split-ledger totals; never alter the extracted bank amount.
        const available=new Map<string,string>();
        if(row.splits?.length){
          if(parts.some(p=>!validAmount(p.amount))||sumDecimals(parts.map(p=>p.amount))!==sumDecimals([row.amount]))issue='Allocations do not add up to the transaction amount.';
          else for(const p of parts)available.set(p.ledger_account,sumDecimals([available.get(p.ledger_account)??'0',p.amount]));
        }else{
          for(const bill of billRows){const ledger=bill.ledger.trim();available.set(ledger,sumDecimals([available.get(ledger)??'0',bill.amount]));}
          const remainder=sumDecimals([row.amount,...billRows.map(b=>'-'+b.amount)]);
          if(remainder!=='0'){
            const ledger=row.ledger_account?.trim()||suspense;
            available.set(ledger,sumDecimals([available.get(ledger)??'0',remainder]));
          }
        }
        const byLedger=new Map<string,{invoiceNumber:string;amount:string}[]>();
        if(!issue)for(const bill of billRows){
          const ledger=bill.ledger.trim();
          const remaining=sumDecimals([available.get(ledger)??'0','-'+bill.amount]);
          if(remaining.startsWith('-')){issue='The confirmed bill allocations do not match the selected split ledgers.';break;}
          available.set(ledger,remaining);
          byLedger.set(ledger,[...(byLedger.get(ledger)??[]),{invoiceNumber:bill.invoiceNumber,amount:bill.amount}]);
        }
        if(!issue){
          parts=[];
          for(const [ledger,bills] of byLedger)parts.push({label:'Invoice allocation',ledger_account:ledger,amount:sumDecimals(bills.map(b=>b.amount)),billAllocations:bills});
          for(const [ledger,remainder] of available)if(remainder!=='0')parts.push({label:'Unallocated payment',ledger_account:ledger,amount:remainder});
        }
      }
    }
    const payment=row.direction==='debit';
    const hasExplicitSides=parts.some(p=>p.dr_cr==='Dr'||p.dr_cr==='Cr');
    if(!issue&&parts.some(p=>!p.ledger_account?.trim()||p.ledger_account.trim()===bank))issue='Map each allocation to a ledger different from the bank ledger.';
    if(!issue&&parts.some(p=>!validAmount(p.amount)))issue='Every allocation needs a positive exact amount.';
    if(!issue&&!hasExplicitSides&&sumDecimals(parts.map(p=>p.amount))!==sumDecimals([row.amount]))issue='Allocations do not add up to the transaction amount.';
    if(!issue&&hasExplicitSides){
      const signedParts=parts.map(p=>((p.dr_cr?p.dr_cr==='Dr':payment)?'-':'')+p.amount);
      const bankSigned=(payment?'':'-')+row.amount;
      if(sumDecimals([...signedParts,bankSigned])!=='0')issue='Split Dr/Cr lines and bank amount do not balance to zero.';
    }
    if(!issue&&billRows.length&&row.voucher_type_override==='Contra')issue='Invoice payments cannot be exported as Contra vouchers.';
    const caMeaning=transactionMeaning(row,'ca');
    const baseNarration=(caMeaning.title||row.merchant_raw||row.merchant_name||'').trim();
    const narration=row.bank_reference&&baseNarration&&!baseNarration.includes(row.bank_reference)
      ?`${baseNarration} (Ref: ${row.bank_reference})`
      :baseNarration;
    const suggestedParty=options.allowUnreviewed&&!row.ledger_account&&!row.invoice_counterparty&&caMeaning.counterparty
      ?caMeaning.counterparty
      :undefined;
    if(!issue)try{
      xmlText(row.merchant_raw||row.merchant_name||'');
      if(narration)xmlText(narration);
      if(row.bank_reference)xmlText(row.bank_reference);
      if(row.invoice_number)xmlText(row.invoice_number);
      for(const part of parts){xmlName(part.ledger_account);for(const bill of part.billAllocations??[])xmlText(bill.invoiceNumber);}
    }catch{issue='A ledger name, reference or narration contains unsupported export characters.';}
    if(issue){issues.push({id:row.id,message:issue});continue;}
    const entries:Voucher['entries']=parts.map(p=>{
      const isDebit=p.dr_cr?p.dr_cr==='Dr':payment;
      return {ledger:p.ledger_account.trim(),amount:(isDebit?'-':'')+p.amount,debit:isDebit,...(p.billAllocations?{billAllocations:p.billAllocations.map(b=>({...b,amount:(isDebit?'-':'')+b.amount}))}:{})};
    });
    entries.push({ledger:bank,amount:(payment?'':'-')+row.amount,debit:!payment});
    if(sumDecimals(entries.map(e=>e.amount))!=='0')throw Error('Voucher totals do not balance.');
    const contra=!billRows.length&&(row.voucher_type_override==='Contra'||row.ledger_kind==='cash'||row.ledger_kind==='bank'||(parts.length===1&&parts[0].ledger_account.toLowerCase()==='cash'));
    vouchers.push({id:row.id,date:row.transaction_date.replaceAll('-',''),type:row.voucher_type_override||(contra?'Contra':payment?'Payment':'Receipt'),narration,bankReference:row.bank_reference||undefined,paymentRail:row.payment_rail||undefined,invoiceNumber:!billRows.length&&parts.length===1&&parts[0].ledger_account===row.invoice_counterparty?row.invoice_number||undefined:undefined,...(suggestedParty?{suggestedParty}:{}),entries});
  }
  return {vouchers,issues};
}

/** Tally's XML format uses negative values for debit ledger entries. */
export function tallyXml(
 vouchers:Voucher[],
 company?:string|null,
 options?:{enforceCompanyName?:boolean;inlineMasterLedgers?:{name:string;group:string|null}[]},
):string {
 const trimmedCompany=(company??'').trim();
 if(trimmedCompany.length>160)throw Error('Company name cannot exceed 160 characters.');
 if(trimmedCompany)xmlName(trimmedCompany);
 else if(company&&/[\x00-\x1f]/.test(company))xmlName(company);
 const includeCompany=Boolean(trimmedCompany)&&options?.enforceCompanyName!==false;
 const masterMessages=(options?.inlineMasterLedgers??[])
  .filter(l=>l.name?.trim())
  .map(l=>`<TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER NAME="${xmlText(l.name.trim())}" RESERVEDNAME="" ACTION="Create"><NAME>${xmlText(l.name.trim())}</NAME><PARENT>${xmlText((l.group||'Indirect Expenses').trim())}</PARENT></LEDGER></TALLYMESSAGE>`)
  .join('');
 const body=vouchers.map(v=>{
  const guid='bv-'+v.id;
  const bank=v.entries[v.entries.length-1];
  return `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER REMOTEID="${xmlText(guid)}" VCHTYPE="${v.type}" ACTION="Create" OBJVIEW="Accounting Voucher View"><GUID>${xmlText(guid)}</GUID><DATE>${v.date}</DATE><EFFECTIVEDATE>${v.date}</EFFECTIVEDATE><VOUCHERTYPENAME>${v.type}</VOUCHERTYPENAME><PARTYLEDGERNAME>${xmlName(v.entries[0].ledger)}</PARTYLEDGERNAME><PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW><ISINVOICE>No</ISINVOICE><NARRATION>${xmlText(v.narration)}</NARRATION>${v.entries.map((e,i)=>`<ALLLEDGERENTRIES.LIST><LEDGERNAME>${xmlName(e.ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${e.debit?'Yes':'No'}</ISDEEMEDPOSITIVE><ISPARTYLEDGER>${e===bank||v.type==='Contra'?'No':'Yes'}</ISPARTYLEDGER><AMOUNT>${e.amount}</AMOUNT>${e===bank?`<BANKALLOCATIONS.LIST><DATE>${v.date}</DATE><INSTRUMENTDATE>${v.date}</INSTRUMENTDATE><NAME>${xmlText(guid)}</NAME><TRANSACTIONTYPE>${v.paymentRail?.toLowerCase()==='cheque'?'Cheque':'e-Fund Transfer'}</TRANSACTIONTYPE>${v.bankReference?`<INSTRUMENTNUMBER>${xmlText(v.bankReference)}</INSTRUMENTNUMBER>`:''}<PAYMENTFAVOURING>${xmlName(v.entries[0].ledger)}</PAYMENTFAVOURING><AMOUNT>${e.amount}</AMOUNT></BANKALLOCATIONS.LIST>`:e.billAllocations?.length?e.billAllocations.map(b=>`<BILLALLOCATIONS.LIST><NAME>${xmlText(b.invoiceNumber)}</NAME><BILLTYPE>Agst Ref</BILLTYPE><AMOUNT>${b.amount}</AMOUNT></BILLALLOCATIONS.LIST>`).join(''):i===0&&v.invoiceNumber?`<BILLALLOCATIONS.LIST><NAME>${xmlText(v.invoiceNumber)}</NAME><BILLTYPE>Agst Ref</BILLTYPE><AMOUNT>${e.amount}</AMOUNT></BILLALLOCATIONS.LIST>`:''}</ALLLEDGERENTRIES.LIST>`).join('')}</VOUCHER></TALLYMESSAGE>`;
 }).join('');
 const staticVars=includeCompany?`<STATICVARIABLES><SVCURRENTCOMPANY>${xmlName(trimmedCompany)}</SVCURRENTCOMPANY></STATICVARIABLES>`:'';
 return `<?xml version="1.0" encoding="UTF-8"?><ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME>${staticVars}</REQUESTDESC><REQUESTDATA>${masterMessages}${body}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
}
