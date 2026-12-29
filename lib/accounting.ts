import {sumDecimals} from './decimal-format';
import {transactionMeaning} from './transaction-meaning';
import {validCalendarDate} from './transaction-filters';
import {isBankOrCashGroup,type TallyLedger} from './tally-ledgers';

export type AccountingRow = {
  id:string; transaction_date:string; value_date?:string|null; statement_sequence?:number|null; amount:string; direction:string; currency:string;
  bank_reference?:string|null; invoice_number?:string|null; invoice_counterparty?:string|null; payment_rail?:string|null; voucher_type_override?:'Payment'|'Receipt'|'Contra'|null; ledger_kind?:'cash'|'bank'|null;
  merchant_raw?:string|null; merchant_name?:string|null; ledger_account?:string|null;
  description?:string|null; manual_description?:string|null; transaction_label?:string|null; semantic_model?:string|null; semantic_counterparty?:string|null; transaction_type?:string|null;
  review_required?:boolean; category_review_required?:boolean; merchant_name_incomplete?:boolean;
  splits?:{label:string;amount:string;ledger_account?:string|null;dr_cr?:'Dr'|'Cr'|null;tally_group?:string|null;bill_ref?:string|null;narration_suffix?:string|null}[];
  bill_allocations?:{invoiceNumber:string;ledger:string;amount:string}[];
  contra_pair_id?:string|null;
  bank_ledger?:string|null;
  paired_bank_ledger?:string|null;
  source_bank_ledger?:string|null;
  destination_bank_ledger?:string|null;
  is_contra_secondary?:boolean;
  paired_transaction_id?:string|null;
  exported_at?:string|null;
  category_kind?:string|null;
  has_refund_link?:boolean;
};

export function roundPaise(n:number):number{
  return Math.round(n*100)/100;
}

function normalizeTallyAmount(raw:string|number):string{
  if(typeof raw==='number'){
    if(!Number.isFinite(raw))throw Error('Voucher contains an invalid numeric amount.');
    return roundPaise(raw).toFixed(2);
  }
  const trimmed=String(raw).trim();
  if(/^-?\d+(?:\.\d{1,4})?$/.test(trimmed)){
    const [whole,frac='']=trimmed.split('.');
    return frac.length<2?`${whole}.${frac.padEnd(2,'0')}`:trimmed;
  }
  const parsed=Number(trimmed);
  if(!Number.isFinite(parsed))throw Error('Voucher contains an invalid amount.');
  return roundPaise(parsed).toFixed(2);
}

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
  const totalPaise = Math.round(num * 100);
  const fmtPaise = (paise: number) => roundPaise(paise / 100).toFixed(2);
  if (preset === 'bank_charges_gst') {
    const basePaise = Math.round(totalPaise / 1.18);
    const cgstPaise = Math.round(basePaise * 0.09);
    const sgstPaise = totalPaise - basePaise - cgstPaise;
    return [
      { label: 'Bank Charges', amount: fmtPaise(basePaise), ledger_account: options?.bankChargesLedger || 'Bank Charges', dr_cr: 'Dr' },
      { label: 'Input CGST @ 9%', amount: fmtPaise(cgstPaise), ledger_account: options?.cgstLedger || 'Input CGST', dr_cr: 'Dr' },
      { label: 'Input SGST @ 9%', amount: fmtPaise(sgstPaise), ledger_account: options?.sgstLedger || 'Input SGST', dr_cr: 'Dr' },
    ];
  }
  if (preset === 'receipt_tds') {
    const rate = options?.tdsPercent ?? 10;
    const grossPaise = Math.round(totalPaise / (1 - rate / 100));
    const tdsPaise = grossPaise - totalPaise;
    return [
      { label: `Customer Receipt (Gross)`, amount: fmtPaise(grossPaise), ledger_account: options?.partyLedger || 'Sundry Debtors', dr_cr: 'Cr' },
      { label: `TDS Receivable (${rate}%)`, amount: fmtPaise(tdsPaise), ledger_account: options?.tdsLedger || 'TDS Receivable', dr_cr: 'Dr' },
    ];
  }
  // loan_emi
  const principalPaise = options?.principalAmount && Number(options.principalAmount) > 0 && Number(options.principalAmount) < num
    ? Math.round(Number(options.principalAmount) * 100)
    : Math.round(totalPaise * 0.84);
  const interestPaise = totalPaise - principalPaise;
  return [
    { label: 'Loan Principal', amount: fmtPaise(principalPaise), ledger_account: options?.loanPrincipalLedger || 'Secured Loans', dr_cr: 'Dr' },
    { label: 'Interest on Loan', amount: fmtPaise(interestPaise), ledger_account: options?.loanInterestLedger || 'Interest on Loan', dr_cr: 'Dr' },
  ];
}
export type VoucherWarning = {id:string;code:'direction_category_mismatch'|'sub_paise_precision';message:string};
export type Voucher = {id:string;date:string;type:'Payment'|'Receipt'|'Contra';narration:string;bankReference?:string;paymentRail?:string;invoiceNumber?:string;suggestedParty?:string;bankPartyName?:string;entries:{ledger:string;amount:string;debit:boolean;billAllocations?:{invoiceNumber:string;amount:string}[]}[]};

export function truncateNarration(value:string,maxLength=500):string{
 const cleaned=value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,' ').replace(/\s+/g,' ').trim();
 if(cleaned.length<=maxLength)return cleaned;
 const slice=cleaned.slice(0,maxLength-1);
 const lastSpace=slice.lastIndexOf(' ');
 const cut=lastSpace>Math.floor(maxLength*0.6)?slice.slice(0,lastSpace):slice;
 return cut.trimEnd()+'…';
}

function normalizeInstrumentNumber(value?:string|null,maxLength=50):string|undefined{
 if(!value)return undefined;
 const cleaned=value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,' ').replace(/\s+/g,' ').trim();
 if(!cleaned)return undefined;
 return cleaned.length>maxLength?cleaned.slice(0,maxLength).trimEnd():cleaned;
}

function tallyTransactionType(paymentRail?:string|null):'Cheque'|'Others'|'e-Fund Transfer'{
 const rail=(paymentRail??'').trim().toLowerCase();
 if(rail==='cheque')return 'Cheque';
 if(rail==='card'||rail==='atm')return 'Others';
 return 'e-Fund Transfer';
}

function tallyTransferMode(paymentRail?:string|null):string|null{
 const rail=(paymentRail??'').trim().toLowerCase();
 const map:Record<string,string>={
  upi:'UPI',
  imps:'IMPS',
  neft:'NEFT',
  rtgs:'RTGS',
  nach:'NACH',
  bbps:'BBPS',
  card:'Card',
  atm:'ATM',
  internet_banking:'Internet Banking',
 };
 return map[rail]??null;
}

function hasSubPaisePrecision(amount:string):boolean{
 const frac=amount.replace(/^-/,'').split('.')[1]??'';
 return frac.length>2&&/[1-9]/.test(frac.slice(2));
}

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
export function indianFinancialYearForDate(isoDate:string):string|null{
  if(!validCalendarDate(isoDate))return null;
  const year=Number(isoDate.slice(0,4)),month=Number(isoDate.slice(5,7));
  const startYear=month>=4?year:year-1;
  return `FY ${startYear}-${String((startYear+1)%100).padStart(2,'0')}`;
}

export function defaultIndianFyIst(now:Date=new Date()):string{
  const iso=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  return indianFinancialYearForDate(iso)??`FY ${now.getUTCFullYear()}-${String((now.getUTCFullYear()+1)%100).padStart(2,'0')}`;
}

export function indianFyOptionsIst(now:Date=new Date()):string[]{
  const current=defaultIndianFyIst(now);
  const m=/^FY (\d{4})-/.exec(current);
  const base=m?Number(m[1]):now.getUTCFullYear();
  return [base-2,base-1,base,base+1].map(y=>`FY ${y}-${String((y+1)%100).padStart(2,'0')}`);
}

export function indianFinancialYearBounds(fy:string):{start:string;end:string}|null{
  const m=/^FY (\d{4})-(\d{2})$/.exec((fy||'').trim());
  if(!m)return null;
  const startYear=Number(m[1]),endTwo=Number(m[2]);
  if((startYear+1)%100!==endTwo)return null;
  return {start:`${startYear}-04-01`,end:`${startYear+1}-03-31`};
}

function effectiveAccountingDate(row:AccountingRow,dateBasis:'posting'|'value'='posting'):string{
  if(dateBasis==='value'&&row.value_date&&validCalendarDate(row.value_date))return row.value_date;
  return row.transaction_date;
}

export function applyFinancialYearGuard(
  rows:AccountingRow[],
  financialYear:string,
  options?:{action?:'warn'|'filter'|'clamp';dateBasis?:'posting'|'value'},
):{rows:AccountingRow[];outOfFyCount:number;outOfFyDates:string[];bounds:{start:string;end:string}}{
  const bounds=indianFinancialYearBounds(financialYear);
  if(!bounds)throw Error('Choose a valid Indian Financial Year (e.g. FY 2025-26).');
  const dateBasis=options?.dateBasis??'posting';
  const action=options?.action??'warn';
  const outDates=new Set<string>();
  let outOfFyCount=0;
  const nextRows:AccountingRow[]=[];
  for(const row of rows){
    const d=effectiveAccountingDate(row,dateBasis);
    const outside=validCalendarDate(d)&&(d<bounds.start||d>bounds.end);
    if(outside){
      if(!row.is_contra_secondary)outOfFyCount++;
      if(outDates.size<10)outDates.add(d);
      if(action==='filter')continue;
      if(action==='clamp'){
        const clamped=d<bounds.start?bounds.start:bounds.end;
        nextRows.push({
          ...row,
          transaction_date:clamped,
          ...(dateBasis==='value'?{value_date:clamped}:{}),
        });
        continue;
      }
    }
    nextRows.push(row);
  }
  return {rows:nextRows,outOfFyCount,outOfFyDates:[...outDates].sort(),bounds};
}

export function prepareVouchers(rows:AccountingRow[],bankLedger:string,options:{suspenseLedger?:string;allowUnreviewed?:boolean;includeExported?:boolean;ledgers?:TallyLedger[];dateBasis?:'posting'|'value'}={}):{vouchers:Voucher[];issues:{id:string;message:string}[];warnings:VoucherWarning[]} {
  const bank=bankLedger.trim();
  if(!bank||bank.length>160)throw Error('Enter the exact bank ledger name used in Tally (up to 160 characters).');
  xmlName(bank);
  const suspense=(options.suspenseLedger??'Suspense A/c').trim();
  if(!suspense||suspense.length>160||suspense===bank)throw Error('Choose a suspense ledger different from the bank ledger.');
  xmlName(suspense);
  const ledgerGroupByName=new Map<string,string|null>();
  for(const l of options.ledgers??[]){
    if(l?.name?.trim())ledgerGroupByName.set(l.name.trim().toLowerCase(),l.group??null);
  }
  const hasBankCashGroup=(name:string):boolean=>{
    const key=name.trim().toLowerCase();
    if(key==='cash')return true;
    const group=ledgerGroupByName.get(key);
    if(group===undefined)return ledgerGroupByName.size===0;
    return isBankOrCashGroup(group);
  };

  const dateBasis=options.dateBasis??'posting';
  const sortedRows=[...rows].map((row,index)=>({row,index,date:effectiveAccountingDate(row,dateBasis)}));
  const validDates=sortedRows.map(x=>x.date).filter(d=>validCalendarDate(d));
  const wasDescending=validDates.length>=2&&validDates[0]>validDates[validDates.length-1];
  sortedRows.sort((a,b)=>{
    if(a.date!==b.date){
      if(!a.date)return 1;
      if(!b.date)return -1;
      return a.date.localeCompare(b.date);
    }
    const aSeq=a.row.statement_sequence,bSeq=b.row.statement_sequence;
    if(aSeq!==null&&aSeq!==undefined&&bSeq!==null&&bSeq!==undefined&&Number.isFinite(aSeq)&&Number.isFinite(bSeq)){
      const diff=aSeq-bSeq;
      if(diff!==0)return diff;
    }
    return wasDescending?b.index-a.index:a.index-b.index;
  });

  const contraRowsByPair=new Map<string,AccountingRow[]>();
  for(const {row:r} of sortedRows){
    if(!r.contra_pair_id)continue;
    const list=contraRowsByPair.get(r.contra_pair_id)??[];
    list.push(r);
    contraRowsByPair.set(r.contra_pair_id,list);
  }
  const seenContraPairs=new Set<string>();

  const vouchers:Voucher[]=[],issues:{id:string;message:string}[]=[],warnings:VoucherWarning[]=[];
  for(const {row,date:voucherIsoDate} of sortedRows){
    if(row.contra_pair_id){
      if(seenContraPairs.has(row.contra_pair_id))continue;
      const group=contraRowsByPair.get(row.contra_pair_id)??[row];
      const debitLeg=group.find(r=>r.direction==='debit');
      const creditLeg=group.find(r=>r.direction==='credit');
      if(debitLeg&&creditLeg&&row.id!==debitLeg.id)continue;
      if(!debitLeg&&row.is_contra_secondary)continue;
      seenContraPairs.add(row.contra_pair_id);
      if(!options.includeExported&&(row.exported_at||(creditLeg&&creditLeg.exported_at&&debitLeg&&debitLeg.exported_at)))continue;

      let issue='';
      const rawAmt=normalizeTallyAmount(row.amount);
      const absAmt=rawAmt.replace(/^-/,'');
      if(row.currency!=='INR')issue='Only INR vouchers are supported in this export.';
      else if(!validCalendarDate(voucherIsoDate))issue='Transaction date is missing.';
      else if(!/^\d+(?:\.\d{1,4})?$/.test(absAmt)||!/[1-9]/.test(absAmt))issue='A positive exact amount is required.';
      else if(!['debit','credit'].includes(row.direction))issue='Debit or credit direction is required.';
      else if(!options.allowUnreviewed&&(row.review_required!==false||row.category_review_required!==false||row.merchant_name_incomplete!==false))issue='Finish reviewing this transaction first.';
      else if((row.bill_allocations?.length??0)>0)issue='Contra vouchers cannot include invoice bill allocations.';

      const sourceLedger=(row.direction==='debit'
        ?(row.source_bank_ledger||row.bank_ledger||bank)
        :(row.source_bank_ledger||debitLeg?.bank_ledger||row.paired_bank_ledger||row.ledger_account||'')).trim();
      const destLedger=(row.direction==='debit'
        ?(row.destination_bank_ledger||creditLeg?.bank_ledger||row.paired_bank_ledger||row.ledger_account||'')
        :(row.destination_bank_ledger||row.bank_ledger||bank)).trim();

      if(!issue&&(!sourceLedger||!destLedger||sourceLedger.toLowerCase()===destLedger.toLowerCase())){
        issue='Contra pair requires two distinct Bank or Cash ledgers.';
      }
      if(!issue&&ledgerGroupByName.size>0&&(!hasBankCashGroup(sourceLedger)||!hasBankCashGroup(destLedger))){
        issue='Contra vouchers may only use Bank Accounts, Bank OD A/c, or Cash-in-Hand ledgers.';
      }
      const caMeaning=transactionMeaning(row,'ca');
      const baseNarration=(row.manual_description||row.description||row.merchant_raw||caMeaning.title||row.merchant_name||'Contra transfer').trim();
      const rawNarration=row.bank_reference&&baseNarration&&!baseNarration.includes(row.bank_reference)
        ?`${baseNarration} (Ref: ${row.bank_reference})`
        :baseNarration;
      const narration=truncateNarration(rawNarration);
      if(!issue)try{
        xmlName(sourceLedger);xmlName(destLedger);
        if(narration)xmlText(narration);
        if(row.bank_reference)xmlText(row.bank_reference);
      }catch{issue='A ledger name, reference or narration contains unsupported export characters.';}

      if(issue){issues.push({id:row.id,message:issue});continue;}
      if(hasSubPaisePrecision(absAmt)){
        warnings.push({id:row.id,code:'sub_paise_precision',message:'Amount has more than 2 decimal places; TallyPrime defaults to 2 decimals.'});
      }
      const entries:Voucher['entries']=[
        {ledger:destLedger,amount:'-'+absAmt,debit:true},
        {ledger:sourceLedger,amount:absAmt,debit:false},
      ];
      if(sumDecimals(entries.map(e=>e.amount))!=='0')throw Error('Voucher totals do not balance.');
      vouchers.push({
        id:row.id,
        date:voucherIsoDate.replaceAll('-',''),
        type:'Contra',
        narration,
        bankReference:row.bank_reference||undefined,
        paymentRail:row.payment_rail||undefined,
        bankPartyName:destLedger,
        entries,
      });
      continue;
    }

    if(row.is_contra_secondary)continue;
    if(!options.includeExported&&row.exported_at)continue;
    const rowAmt=normalizeTallyAmount(row.amount);
    let issue='';
    if(row.currency!=='INR')issue='Only INR vouchers are supported in this export.';
    else if(!validCalendarDate(voucherIsoDate))issue='Transaction date is missing.';
    else if(!/^\d+(?:\.\d{1,4})?$/.test(rowAmt)||!/[1-9]/.test(rowAmt))issue='A positive exact amount is required.';
    else if(!['debit','credit'].includes(row.direction))issue='Debit or credit direction is required.';
    else if((row.voucher_type_override==='Payment'&&row.direction!=='debit')||(row.voucher_type_override==='Receipt'&&row.direction!=='credit'))issue='The voucher override conflicts with the transaction direction.';
    else if(!options.allowUnreviewed&&(row.review_required!==false||row.category_review_required!==false||row.merchant_name_incomplete!==false))issue='Finish reviewing this transaction first.';
    type Part={label:string;amount:string;ledger_account:string;dr_cr?:'Dr'|'Cr'|null;billAllocations?:{invoiceNumber:string;amount:string}[]};
    const validAmount=(amount:string)=>/^\d+(?:\.\d{1,4})?$/.test(amount)&&/[1-9]/.test(amount);
    const billRows=row.bill_allocations??[];
    let parts:Part[]=(row.splits?.length?row.splits:[{label:row.merchant_name||'',amount:rowAmt,ledger_account:row.ledger_account||row.invoice_counterparty,dr_cr:null}]).map(p=>({...p,amount:normalizeTallyAmount(p.amount),ledger_account:p.ledger_account?.trim()||suspense}));
    if(!issue&&billRows.length){
      if(billRows.some(b=>!validAmount(b.amount)||!b.invoiceNumber?.trim()||!b.ledger?.trim()))issue='Each linked bill requires an exact amount, invoice reference and party ledger.';
      else if(sumDecimals([rowAmt,...billRows.map(b=>'-'+b.amount)]).startsWith('-'))issue='Bill allocations exceed the statement payment.';
      else {
        // Accounting-only allocation: preserve confirmed invoice references and
        // explicit split-ledger totals; never alter the extracted bank amount.
        const available=new Map<string,string>();
        if(row.splits?.length){
          if(parts.some(p=>!validAmount(p.amount))||sumDecimals(parts.map(p=>p.amount))!==sumDecimals([rowAmt]))issue='Allocations do not add up to the transaction amount.';
          else for(const p of parts)available.set(p.ledger_account,sumDecimals([available.get(p.ledger_account)??'0',p.amount]));
        }else{
          for(const bill of billRows){const ledger=bill.ledger.trim();available.set(ledger,sumDecimals([available.get(ledger)??'0',bill.amount]));}
          const remainder=sumDecimals([rowAmt,...billRows.map(b=>'-'+b.amount)]);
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
    if(!issue&&!hasExplicitSides&&sumDecimals(parts.map(p=>p.amount))!==sumDecimals([rowAmt]))issue='Allocations do not add up to the transaction amount.';
    if(!issue&&hasExplicitSides){
      const signedParts=parts.map(p=>((p.dr_cr?p.dr_cr==='Dr':payment)?'-':'')+p.amount);
      const bankSigned=(payment?'':'-')+rowAmt;
      if(sumDecimals([...signedParts,bankSigned])!=='0')issue='Split Dr/Cr lines and bank amount do not balance to zero.';
    }
    if(!issue&&billRows.length&&row.voucher_type_override==='Contra')issue='Invoice payments cannot be exported as Contra vouchers.';
    const contra=!billRows.length&&(row.voucher_type_override==='Contra'||row.ledger_kind==='cash'||row.ledger_kind==='bank'||(parts.length===1&&parts[0].ledger_account.toLowerCase()==='cash'));
    if(!issue&&contra&&ledgerGroupByName.size>0){
      const anyKnownNonBank=parts.some(p=>{
        const grp=ledgerGroupByName.get(p.ledger_account.trim().toLowerCase());
        return grp!==undefined&&!isBankOrCashGroup(grp);
      });
      if(anyKnownNonBank)issue='Contra vouchers may only use Bank Accounts, Bank OD A/c, or Cash-in-Hand ledgers.';
    }
    const caMeaning=transactionMeaning(row,'ca');
    const baseNarration=(row.manual_description||row.description||row.merchant_raw||caMeaning.title||row.merchant_name||'').trim();
    const rawNarration=row.bank_reference&&baseNarration&&!baseNarration.includes(row.bank_reference)
      ?`${baseNarration} (Ref: ${row.bank_reference})`
      :baseNarration;
    const narration=truncateNarration(rawNarration);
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
    const isIntentionalRefund=row.has_refund_link===true||/refund|reversal/i.test(row.transaction_type??'');
    const catKind=(row.category_kind??'').trim().toLowerCase();
    if(!isIntentionalRefund&&!contra&&((row.direction==='credit'&&catKind==='expense')||(row.direction==='debit'&&catKind==='income'))){
      warnings.push({
        id:row.id,
        code:'direction_category_mismatch',
        message:row.direction==='credit'
          ?'Credit entry is mapped to an expense category (confirm if this is a refund/reversal).'
          :'Debit entry is mapped to an income category (confirm if this is a reversal).',
      });
    }
    const entries:Voucher['entries']=parts.map(p=>{
      const isDebit=p.dr_cr?p.dr_cr==='Dr':payment;
      return {ledger:p.ledger_account.trim(),amount:(isDebit?'-':'')+p.amount,debit:isDebit,...(p.billAllocations?{billAllocations:p.billAllocations.map(b=>({...b,amount:(isDebit?'-':'')+b.amount}))}:{})};
    });
    entries.push({ledger:bank,amount:(payment?'':'-')+rowAmt,debit:!payment});
    if(entries.some(e=>hasSubPaisePrecision(e.amount))||entries.some(e=>e.billAllocations?.some(b=>hasSubPaisePrecision(b.amount)))){
      warnings.push({id:row.id,code:'sub_paise_precision',message:'Amount has more than 2 decimal places; TallyPrime defaults to 2 decimals.'});
    }
    if(sumDecimals(entries.map(e=>e.amount))!=='0')throw Error('Voucher totals do not balance.');
    const bankPartyName=parts.length>1
      ?((row.invoice_counterparty||row.merchant_name||row.semantic_counterparty||caMeaning.counterparty||entries[0].ledger).trim())
      :entries[0].ledger;
    try{xmlName(bankPartyName);}catch{/* fallback handled below */}
    vouchers.push({id:row.id,date:voucherIsoDate.replaceAll('-',''),type:row.voucher_type_override||(contra?'Contra':payment?'Payment':'Receipt'),narration,bankReference:row.bank_reference||undefined,paymentRail:row.payment_rail||undefined,invoiceNumber:!billRows.length&&parts.length===1&&parts[0].ledger_account===row.invoice_counterparty?row.invoice_number||undefined:undefined,...(suggestedParty?{suggestedParty}:{}),bankPartyName:bankPartyName||entries[0].ledger,entries});
  }
  return {vouchers,issues,warnings};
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
  .map(l=>`<TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER NAME="${xmlText(l.name.trim())}" RESERVEDNAME="" ACTION="Create"><NAME>${xmlText(l.name.trim())}</NAME><PARENT>${xmlText((l.group||'Suspense A/c').trim())}</PARENT></LEDGER></TALLYMESSAGE>`)
  .join('');
 const body=vouchers.map(v=>{
  const guid='bv-'+v.id;
  const safeNarration=truncateNarration(v.narration??'');
  const normalizedEntries=v.entries.map(e=>({
   ...e,
   amount:normalizeTallyAmount(e.amount),
   ...(e.billAllocations?{billAllocations:e.billAllocations.map(b=>({...b,amount:normalizeTallyAmount(b.amount)}))}:{}),
  }));
  if(normalizedEntries.length<2)throw Error(`Voucher ${v.id} must have at least two ledger entries.`);
  if(sumDecimals(normalizedEntries.map(e=>e.amount))!=='0')throw Error(`Voucher ${v.id} entries do not balance to zero.`);
  if(normalizedEntries.every(e=>/^-?\d+(?:\.\d{1,2})?$/.test(e.amount)&&Math.abs(Number(e.amount))<1e12)){
   const paiseSum=normalizedEntries.reduce((acc,e)=>acc+Math.round(Number(e.amount)*100),0);
   if(paiseSum!==0)throw Error(`Voucher ${v.id} entries do not balance in paise.`);
  }
  const bank=normalizedEntries[normalizedEntries.length-1];
  const rawParty=v.bankPartyName?.trim()||'';
  const matchedPartyEntry=rawParty
   ?normalizedEntries.find(e=>e.ledger.trim().toLocaleLowerCase('en')===rawParty.toLocaleLowerCase('en'))
   :undefined;
  const partyLedgerName=matchedPartyEntry?matchedPartyEntry.ledger:normalizedEntries[0].ledger;
  const bankPartyLabel=rawParty||partyLedgerName;
  const instrumentNo=normalizeInstrumentNumber(v.bankReference);
  const txType=tallyTransactionType(v.paymentRail);
  const transferMode=tallyTransferMode(v.paymentRail);
  return `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER REMOTEID="${xmlText(guid)}" VCHTYPE="${v.type}" ACTION="Create" OBJVIEW="Accounting Voucher View"><GUID>${xmlText(guid)}</GUID><DATE>${v.date}</DATE><EFFECTIVEDATE>${v.date}</EFFECTIVEDATE><VOUCHERTYPENAME>${v.type}</VOUCHERTYPENAME><PARTYLEDGERNAME>${xmlName(partyLedgerName)}</PARTYLEDGERNAME><PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW><ISINVOICE>No</ISINVOICE><NARRATION>${xmlText(safeNarration)}</NARRATION>${normalizedEntries.map((e,i)=>{const isParty=e!==bank&&v.type!=='Contra'&&(e.ledger===partyLedgerName||Boolean(e.billAllocations?.length)||(i===0&&Boolean(v.invoiceNumber)));return `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${xmlName(e.ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${e.debit?'Yes':'No'}</ISDEEMEDPOSITIVE><ISPARTYLEDGER>${isParty?'Yes':'No'}</ISPARTYLEDGER><AMOUNT>${e.amount}</AMOUNT>${e===bank?`<BANKALLOCATIONS.LIST><DATE>${v.date}</DATE><INSTRUMENTDATE>${v.date}</INSTRUMENTDATE><NAME>${xmlText(guid)}</NAME><TRANSACTIONTYPE>${txType}</TRANSACTIONTYPE>${transferMode?`<TRANSFERMODE>${xmlText(transferMode)}</TRANSFERMODE>`:''}${instrumentNo?`<INSTRUMENTNUMBER>${xmlText(instrumentNo)}</INSTRUMENTNUMBER>`:''}<PAYMENTFAVOURING>${xmlName(bankPartyLabel)}</PAYMENTFAVOURING><BANKPARTYNAME>${xmlName(bankPartyLabel)}</BANKPARTYNAME><AMOUNT>${e.amount}</AMOUNT></BANKALLOCATIONS.LIST>`:e.billAllocations?.length?e.billAllocations.map(b=>`<BILLALLOCATIONS.LIST><NAME>${xmlText(b.invoiceNumber)}</NAME><BILLTYPE>Agst Ref</BILLTYPE><AMOUNT>${b.amount}</AMOUNT></BILLALLOCATIONS.LIST>`).join(''):i===0&&v.invoiceNumber?`<BILLALLOCATIONS.LIST><NAME>${xmlText(v.invoiceNumber)}</NAME><BILLTYPE>Agst Ref</BILLTYPE><AMOUNT>${e.amount}</AMOUNT></BILLALLOCATIONS.LIST>`:''}</ALLLEDGERENTRIES.LIST>`;}).join('')}</VOUCHER></TALLYMESSAGE>`;
 }).join('');
 const staticVars=includeCompany?`<STATICVARIABLES><SVCURRENTCOMPANY>${xmlName(trimmedCompany)}</SVCURRENTCOMPANY></STATICVARIABLES>`:'';
 return `<?xml version="1.0" encoding="UTF-8"?><ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME>${staticVars}</REQUESTDESC><REQUESTDATA>${masterMessages}${body}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
}
