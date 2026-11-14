type TransactionMeaningInput = {
  transaction_label?: string | null;
  merchant_name?: string | null;
  merchant_raw?: string | null;
  description?: string | null;
  bank_reference?: string | null;
  direction?: string | null;
};

type NarrationEvent = {
  pattern: RegExp;
  credit?: string;
  debit?: string;
};

const events: NarrationEvent[] = [
  {pattern:/^(?:PRINCIPAL (?:AUTO )?(?:REDEEM(?:ED|PTION)?|REPAID)|(?:TERM|FIXED) DEPOSIT PRINCIPAL (?:REPAID|REDEEMED))\b/i,credit:'Principal redeemed'},
  {pattern:/^(?:(?:TERM|FIXED) DEPOSIT (?:MATURITY|REDEMPTION)|(?:BOND|MUTUAL FUND) REDEMPTION)\b/i,credit:'Redemption proceeds received'},
  {pattern:/^(?:LOAN (?:DISBURSEMENT|PROCEEDS)|MORTGAGE ADVANCE)\b/i,credit:'Loan proceeds received'},
  {pattern:/^(?:LOAN REPAYMENT|MORTGAGE PAYMENT)\b/i,debit:'Loan repayment'},
  {pattern:/^TAX RECOVERY\b/i,debit:'Tax recovery'},
  {pattern:/^(?:(?:INCOME )?TAX|GST|VAT) REFUND\b/i,credit:'Tax refund received'},
  {pattern:/^(?:INCOME TAX|GST|VAT|PROPERTY TAX) PAYMENT\b/i,debit:'Tax payment'},
  {pattern:/^(?:INTEREST (?:PAID|CREDIT(?:ED)?|RECEIVED|EARNED)|CREDIT INTEREST)\b/i,credit:'Bank interest credited'},
  {pattern:/^(?:INTEREST (?:CHARGED|DEBIT(?:ED)?)|DEBIT INTEREST)\b/i,debit:'Bank interest charged'},
  {pattern:/^(?:BANK (?:FEES?|CHARGES?)|ACCOUNT MAINTENANCE FEES?|OVERDRAFT FEES?|WIRE FEES?)\b/i,debit:'Bank fee charged'},
  {pattern:/^(?:(?:CARD|POS) REFUND|REFUND (?:RECEIVED|CREDITED))\b/i,credit:'Refund received'},
  {pattern:/^(?:PAYMENT|CARD|ACH|SEPA|DIRECT DEBIT) (?:REVERSAL|REVERSED)\b/i,credit:'Payment reversal credited',debit:'Payment reversal debited'},
  {pattern:/^ACH CREDIT (?:PAYROLL|SALARY|WAGES)\b/i,credit:'Payroll received'},
  {pattern:/^(?:SALARY|PAYROLL|WAGES) CREDIT\b/i,credit:'Payroll received'},
  {pattern:/^(?:SALARY|PAYROLL|WAGES) PAYMENT\b/i,credit:'Payroll received',debit:'Payroll paid'},
  {pattern:/^DIVIDEND REINVESTMENT\b/i,debit:'Dividend reinvestment'},
  {pattern:/^(?:DIVIDEND (?:CREDIT|PAYMENT))\b/i,credit:'Dividend received'},
  {pattern:/^(?:IB[ -]+)?BILL\s*PAY(?:MENT)?(?:[ -]+(?:DR|DEBIT))?\b/i,debit:'Bill payment'},
  {pattern:/^(?:SEPA (?:DIRECT DEBIT|DD)|DIRECT DEBIT|PRE[- ]AUTHORI[ZS]ED DEBIT)\b/i,debit:'Direct debit payment'},
  {pattern:/^(?:POS PURCHASE|(?:DEBIT |CREDIT )?CARD PURCHASE|CONTACTLESS PAYMENT)\b/i,debit:'Card purchase'},
  {pattern:/^(?:ATM|CASH) (?:WITHDRAWAL|WITHDRAWN|WDL)\b/i,debit:'Cash withdrawal'},
  {pattern:/^(?:CASH|CHEQUE|CHECK) DEPOSIT\b/i,credit:'Deposit received'},
  {pattern:/^UPI\s*[/|:]\s*(?:CR|CREDIT)(?=\s*[/|:])/i,credit:'UPI payment received'},
  {pattern:/^UPI\s*[/|:]\s*(?:DR|DEBIT)(?=\s*[/|:])/i,debit:'UPI payment sent'},
  {pattern:/^ZELLE (?:PAYMENT|TRANSFER) FROM\b/i,credit:'Zelle payment received'},
  {pattern:/^ZELLE (?:PAYMENT|TRANSFER) TO\b/i,debit:'Zelle payment sent'},
  {pattern:/^VIREMENT RE[ÇC]U\b/i,credit:'Bank transfer received'},
  {pattern:/^VIREMENT (?:ÉMIS|EMIS|ENVOYÉ|ENVOYE)\b/i,debit:'Bank transfer sent'},
  {pattern:/^CHARGEBACK CREDIT$/i,credit:'Chargeback credited'},
  {pattern:/^CHARGEBACK DEBIT$/i,debit:'Chargeback debited'},
  {pattern:/^CHARGEBACK$/i,credit:'Chargeback credited',debit:'Chargeback debited'},
  {pattern:/^(?:ACH|BACS|WIRE|SEPA(?: CREDIT)?|NEFT|RTGS|IMPS|PIX|SPEI|PAYNOW|INTERAC E[- ]?TRANSFER)\s+TRANSFER\b/i,credit:'Bank transfer received',debit:'Bank transfer sent'},
];

const referenceField=/\b(?:REF(?:ERENCE)?|TRANSACTION ID|TXN ID|UTR)\s*[:#=]\s*([\p{L}\p{N}*×•-]{4,40})(?=$|[\s/|;,])/iu;
const maskedSuffix=/(?:^|[\s-])(?=[0-9xX*×•-]*\d)([0-9xX*×•-]*[xX*×•]{2,}[0-9xX*×•-]*)$/;
const adjustment= /\b(?:REFUND|REVERS(?:AL|ED)|CHARGEBACK|RETURNED|REJECTED|CANCELLED|FAILED)\b/i;

function normalized(value?: string|null){
  return value?.trim().replace(/\s+/g,' ')||'';
}

/** Presentation only. A narration match never assigns a ledger category. */
export function transactionMeaning(row:TransactionMeaningInput){
  const narration=normalized(row.merchant_raw);
  const description=normalized(row.description);
  const source=narration||description;
  const saved=normalized(row.transaction_label);
  const payee=normalized(row.merchant_name);
  const normalizeForComparison=(value:string)=>value.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const sourceKey=normalizeForComparison(source);
  const savedMeaning=saved&&normalizeForComparison(saved)!==sourceKey?saved:null;
  const distinctDescription=narration&&description&&normalizeForComparison(description)!==sourceKey?description:null;
  const event=events.find(({pattern})=>pattern.test(source));
  const isAdjustment=adjustment.test(source);
  const eventIsAdjustment=event&&[event.credit,event.debit].some(label=>label&&adjustment.test(label));
  const meaning=event&&(!isAdjustment||eventIsAdjustment)
    ?row.direction==='credit'?event.credit:row.direction==='debit'?event.debit:undefined
    :undefined;
  const directionTitle=row.direction==='credit'?'Credit received':row.direction==='debit'?'Debit posted':'Transaction';
  const title=savedMeaning||meaning||distinctDescription||directionTitle;
  const reference=normalized(row.bank_reference)||source.match(referenceField)?.[1];
  const maskedIdentifier=meaning==='Bill payment'?source.match(maskedSuffix)?.[1]:undefined;
  const conflict=Boolean(event&&(!isAdjustment||eventIsAdjustment)&&!meaning);
  return {
    title,
    purposeUnconfirmed:!savedMeaning&&!meaning&&!distinctDescription,
    payee:payee&&![title,source].some(value=>normalizeForComparison(value)===normalizeForComparison(payee))?payee:null,
    reference:reference&&reference!==title?reference:null,
    maskedIdentifier:maskedIdentifier&&maskedIdentifier!==reference?maskedIdentifier:null,
    conflict,
  };
}
