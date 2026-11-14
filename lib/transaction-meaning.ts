type TransactionMeaningInput = {
  transaction_label?: string | null;
  merchant_name?: string | null;
  merchant_raw?: string | null;
  description?: string | null;
  bank_reference?: string | null;
  direction?: string | null;
  payment_rail?: string | null;
  merchant_name_incomplete?: boolean;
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

const upiPrefix=/^UPI(?=$|[\s/|:_-])/i;
const upiReference=/^\d{10,18}$/;
const upiDirection=/^(CR|CREDIT|DR|DEBIT)$/i;
const failedUpi=/\b(?:REJECTED|CANCELLED|FAILED|PENDING|REQUESTED)\b/i;
const refundField=/^(?:(?:MERCHANT|CUSTOMER|PAYMENT) )?(?:PARTIAL )?REFUND(?:ED)?(?: (CREDIT(?:ED)?|RECEIVED|DEBIT(?:ED)?|SENT|PAID))?(?: (FROM|TO) (.+))?$/i;
const reversalField=/^(?:PAYMENT )?(?:REVERSAL|REVERSED|CRADJ|DRADJ)$/i;
const upiSpecificLabel=/^UPI (?:AutoPay|Lite|settlement)\b|^(?:Cashback (?:received|reversed)|Merchant settlement received)$/i;
const upiGenericLabel=/^(?:UPI (?:payment(?: (?:sent|received))?|refund (?:received|sent)|reversal (?:credited|debited))|Money received by UPI)$/i;

function usableUpiName(value:string){
  return /^[\p{L}\p{M}][\p{L}\p{M}\p{N} .&'’()-]{1,79}$/u.test(value)
    && /\p{L}.*\p{L}/u.test(value)
    && !/\b\d{5,}\b|^[A-Z]{4}0[A-Z0-9]{6}$|^(?:UPI|BHIM|NA|N A|NONE|UNKNOWN|NOT AVAILABLE|NOT IDENTIFIED|XX+|TRANSFER|PAYMENT|TO|FROM|VPA|P2P|P2M|COLLECT|SBI|HDFC|ICICI|AXIS|KOTAK|YESB|\w*(?:BANK|BK))$|^(?:UPI|REF|UTR|RRN|TXN ID|A\/C|SENT USING|PAID USING)\b/i.test(value)
    && !adjustment.test(value) && !failedUpi.test(value)
    && !upiDirection.test(value);
}

function upiMeaning(row:TransactionMeaningInput,source:string,saved:string){
  if(!upiPrefix.test(source)&&row.payment_rail?.toLowerCase()!=='upi')return null;
  if(upiSpecificLabel.test(saved)||/^UPI[ /|:_-]+(?:LITE|AUTO[- ]?PAY|CASHBACK|SETTLEMENT)\b/i.test(source))return null;
  const narration=source.split(/(?:^|[\s/|;])(?:REF(?:ERENCE)?|TRANSACTION ID|TXN ID|UTR|RRN)\s*[:#=]/i,1)[0];
  const fields=narration.replace(/^UPI[\s/|:_-]*/i,'').split(/\s*[/|:]\s*/).filter(Boolean);
  const marker=fields[0]?.match(upiDirection)?.[1];
  const actionFields=marker?fields.slice(1):fields;
  const incoming=row.direction==='credit';
  const outgoing=row.direction==='debit';
  const directionTitle=incoming?'Credit received':outgoing?'Debit posted':'Transaction';
  const conflict=Boolean(marker&&(incoming!==/^CR/i.test(marker)))||
    (actionFields.some(field=>/^CRADJ$/i.test(field))&&!incoming)||
    (actionFields.some(field=>/^DRADJ$/i.test(field))&&!outgoing);
  if(conflict||failedUpi.test(narration)||(!incoming&&!outgoing))return {title:directionTitle,conflict,payee:null};
  const reversal=actionFields.some(field=>reversalField.test(field))||/^UPI reversal (?:credited|debited)$/i.test(saved);
  const refundMatch=actionFields.map(field=>field.match(refundField)).find(Boolean);
  const refund=Boolean(refundMatch)||/^UPI refund (?:received|sent)$/i.test(saved);
  if(!refund&&!reversal&&adjustment.test(narration))return {title:directionTitle,conflict:false,payee:null};
  const explicitPayment=narration.match(/^UPI (?:PAYMENT |TRANSFER )?(?:(?:SENT|RECEIVED) )?(FROM|TO)\s+([^/|:]+)/i);
  const relation=refundMatch?.[2]||explicitPayment?.[1];
  const refundMarker=refundMatch?.[1];
  if((relation&&incoming!==/^FROM$/i.test(relation))||
    (refundMarker&&incoming!==/^(?:CREDIT(?:ED)?|RECEIVED)$/i.test(refundMarker))){
    return {title:directionTitle,conflict:true,payee:null};
  }
  const first=actionFields[0]||'';
  const second=actionFields[1]||'';
  const structuredParty=upiReference.test(first)?second:upiReference.test(second)?first:'';
  const refundParty=refundField.test(first)
    ?upiReference.test(second)?actionFields[2]:upiReference.test(actionFields[2]||'')?second:''
    :'';
  const savedPayee=normalized(row.merchant_name);
  const payee=[row.merchant_name_incomplete?'':savedPayee,refundMatch?.[3]||explicitPayment?.[2],refundParty,structuredParty]
    .map(normalized).find(usableUpiName)||null;
  if(reversal)return {title:incoming?'UPI reversal credited':'UPI reversal debited',conflict:false,payee:null};
  // Keep a specific saved purpose, such as a utility bill paid through UPI.
  if(!refund&&saved&&saved!==source&&!upiGenericLabel.test(saved))return null;
  const title=refund?(incoming?'UPI refund received':'UPI refund sent')
    :(incoming?'UPI payment received':'UPI payment sent');
  return {title:payee?`${title} ${incoming?'from':'to'} ${payee}`:title,conflict:false,payee};
}

/** Presentation only. A narration match never assigns a ledger category. */
export function transactionMeaning(row:TransactionMeaningInput){
  const source=normalized(row.merchant_raw)||normalized(row.description);
  const saved=normalized(row.transaction_label);
  const upi=upiMeaning(row,source,saved);
  const event=events.find(({pattern})=>pattern.test(source));
  const isAdjustment=adjustment.test(source);
  const eventIsAdjustment=event&&[event.credit,event.debit].some(label=>label&&adjustment.test(label));
  const meaning=event&&(!isAdjustment||eventIsAdjustment)
    ?row.direction==='credit'?event.credit:row.direction==='debit'?event.debit:undefined
    :undefined;
  const fallback=(event||isAdjustment?source:normalized(row.merchant_name))||normalized(row.description)||source;
  const title=upi?.title||saved||meaning||fallback||'Description unavailable';
  const payee=normalized(row.merchant_name);
  const reference=normalized(row.bank_reference)||source.match(referenceField)?.[1];
  const maskedIdentifier=meaning==='Bill payment'?source.match(maskedSuffix)?.[1]:undefined;
  const conflict=Boolean(event&&(!isAdjustment||eventIsAdjustment)&&!meaning);
  return {
    title,
    payee:payee&&![title,source,upi?.payee||''].some(value=>value.toLowerCase()===payee.toLowerCase())?payee:null,
    reference:reference&&reference!==title?reference:null,
    maskedIdentifier:maskedIdentifier&&maskedIdentifier!==reference?maskedIdentifier:null,
    conflict:upi?.conflict??conflict,
  };
}
