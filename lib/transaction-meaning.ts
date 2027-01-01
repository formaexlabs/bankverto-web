// Presentation and user-confirmed meaning helpers; not a source-field extractor. Never use labels to infer amounts, dates or directions.
import {hasGenuineDirectionConflict,parseUpiNarration,upiReviewIdentity} from './transaction-intelligence.mjs';
import {matchKnownMerchant,parseUniversalNarration,type WorkspaceLens} from './universal-narration-parser.ts';
type TransactionMeaningInput = {
  transaction_label?: string | null;
  merchant_name?: string | null;
  merchant_name_source?: string | null;
  category_source?: string | null;
  transaction_type?: string | null;
  semantic_model?: string | null;
  semantic_counterparty?: string | null;
  merchant_raw?: string | null;
  description?: string | null;
  manual_description?: string | null;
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

const explicitNarrationEvents: NarrationEvent[] = [
  // Display descriptions only; never alter Gemma's financial fields.
  {pattern:/^(?:\d{6,18}\s*:\s*)?INT\.?\s*PD\b/i,credit:'Savings interest credited'},
  {pattern:/^(?:\d{6,18}\s*:\s*)?INT\.?\s*COLL\b/i,debit:'Bank interest collected'},
  {pattern:/^SMS(?: ALERT)? (?:CHRG|CHARGES?)\b/i,debit:'SMS alert charges'},
  {pattern:/^(?:DCARD[ -]?FEES?|DEBIT CARD (?:ANNUAL )?FEES?)\b/i,debit:'Debit card fee'},
  {pattern:/^(?:MIN[ -]?BAL[ -]?(?:CHRG|CHGS?|CHARGES?))\b/i,debit:'Minimum balance charge'},
  {pattern:/^CHQ[ -]?(?:RTN|RET)[ -]?(?:CHRG|CHGS?|FEES?|CHARGES?)\b/i,debit:'Cheque return charge'},
  {pattern:/^AMC[ -]?FEES?(?=\d{4}\b|\b)/i,debit:'Maintenance fee'},
  {pattern:/^(?:FOREX[ -]?(?:MRKUP|MARKUP))\b/i,debit:'Foreign exchange markup'},
  {pattern:/^IMPS (?:CHRG|CHARGE)\b/i,debit:'Bank service charge'},
  {pattern:/^CRA[ /:-]+\d{8,18}(?=[ /:-]|$)/i,credit:'Possible bank adjustment',debit:'Possible bank adjustment'},
  {pattern:/^(?:\d{6,18}\s*:?\s*)?INT\s*:\s*\d+(?:\.\d+)?\s+AND\s+TAX\s*:/i,credit:'Deposit interest credited'},
  {pattern:/^(?:REV[- /]+UPI|REV[- /]+POS)\b/i,credit:'Payment reversal credited'},
  {pattern:/^(?:ATM[- /]+WDL|NFS\/CASH WDL)\b/i,debit:'ATM cash withdrawal'},
  {pattern:/^ACH[ /:-]+(?:CR|CREDIT)[ /:-]+(?:PAYROLL|SALARY|WAGES)\b/i,credit:'Payroll received'},
  {pattern:/^(?:(?:RUPAY )?NCMC (?:AUTO[- ]?)?(?:RECHARGE|TOP[ -]?UP|REPLENISHMENT))\b/i,debit:'NCMC balance top-up'},
  {pattern:/^(?:(?:RUPAY )?NCMC (?:BALANCE )?REFUND)\b/i,credit:'NCMC balance refunded'},
  {pattern:/^(?:AEPS (?:CASH )?(?:DEP|DEPOSIT))\b/i,credit:'AePS cash deposit'},
  {pattern:/^(?:AEPS (?:FUND )?TRANSFER (?:CR|CREDIT|RECEIVED))\b/i,credit:'AePS transfer received'},
  {pattern:/^(?:AEPS (?:FUND )?TRANSFER (?:DR|DEBIT|SENT))\b/i,debit:'AePS transfer sent'},
  {pattern:/^(?:UPI CREDIT LINE (?:DISBURSEMENT|PROCEEDS (?:CREDIT|RECEIVED)))\b/i,credit:'UPI credit line proceeds received'},
  {pattern:/^(?:UPI CREDIT LINE (?:REPAYMENT|PAYMENT))\b/i,debit:'UPI credit line repayment'},
  {pattern:/^(?:(?:DBT|DIRECT BENEFIT TRANSFER) (?:CR|CREDIT|RECEIVED))\b/i,credit:'Direct Benefit Transfer received'},
  {pattern:/^(?:(?:CDM|CASH DEPOSIT MACHINE|MICRO[ -]?ATM) CASH (?:DEP|DEPOSIT))\b/i,credit:'Cash deposited at a terminal'},
  {pattern:/^(?:DELAYED (?:PAYMENT )?REVERSAL COMPENSATION (?:CREDIT|RECEIVED))\b/i,credit:'Compensation for delayed reversal received'},
  {pattern:/^(?:GST (?:CHALLAN )?PMT[ -]?0?6(?: (?:CHALLAN|DEPOSIT|PAYMENT))?)\b/i,debit:'GST cash ledger deposit'},
  {pattern:/^(?:GST (?:TDS|TCS) (?:REMITTANCE|PAYMENT|CHALLAN))\b/i,debit:'GST withholding remittance'},
  {pattern:/^(?:(?:INCOME TAX )?ITNS[ -]?280N? (?:PAYMENT|CHALLAN))\b/i,debit:'Income tax challan payment'},
  {pattern:/^(?:(?:INCOME TAX )?ITNS[ -]?281N? (?:PAYMENT|CHALLAN))\b/i,debit:'Income tax withholding challan paid'},
  {pattern:/^(?:GST APPEAL (?:PRE[ -]?DEPOSIT|DEPOSIT))\b/i,debit:'GST appeal deposit paid'},
  {pattern:/^(?:CTS (?:CHEQUE |CHQ )?(?:DEPOSIT|LODGEMENT))\b/i,credit:'Cheque deposited through CTS'},
  {pattern:/^(?:BY (?:CLG|CLEARING) (?:INST|CHQ|CHEQUE)\b)\b/i,credit:'Cheque clearing credit'},
  {pattern:/^(?:TO (?:CLG|CLEARING) (?:INST|CHQ|CHEQUE)\b)\b/i,debit:'Cheque clearing debit'},
  {pattern:/^(?:(?:PENNY[ -]?DROP|ACCOUNT VERIFICATION) (?:CR|CREDIT))\b/i,credit:'Account verification credit'},
  {pattern:/^(?:(?:NRE|NRO|FCNR) (?:ACCOUNT )?TRANSFER (?:CR|CREDIT|RECEIVED))\b/i,credit:'Non-resident account transfer received'},
  {pattern:/^(?:(?:NRE|NRO|FCNR) (?:ACCOUNT )?TRANSFER (?:DR|DEBIT|SENT))\b/i,debit:'Non-resident account transfer sent'},
  {pattern:/^(?:(?:POS|ECOM) [0-9][0-9X*]{5,}(?=\s|$))\b/i,debit:'Card purchase'},
  {pattern:/^(?:QUARTERLY|MONTHLY|HALF[- ]YEARLY|SEMI[- ]ANNUAL|ANNUAL) (?:INT\.?|INTEREST) (?:CR|CREDIT(?:ED)?|PAID)\b/i,credit:'Bank interest credited'},
  {pattern:/^(?:CLOSED (?:CC|CREDIT CARD) EXCESS|(?:CC|CREDIT CARD) (?:EXCESS PAYMENT|OVERPAYMENT|EXCESS BALANCE)) REFUND\b/i,credit:'Credit card excess balance refunded'},
  {pattern:/^(?:FD|FIXED DEPOSIT|TERM DEPOSIT) (?:THROUGH|VIA) (?:NET(?:[ -]?BANKING)?|ONLINE)(?=[ -:#/]+\d{6,}\b)/i,debit:'Fixed deposit opened online'},
  {pattern:/^(?:PRIN\.?|PRINCIPAL) (?:AND|&) (?:INT\.?|INTEREST) AUTO[ _-]+(?:REDEEM(?:ED)?|REDEMPTION)\b/i,credit:'Deposit principal and interest redeemed'},
  {pattern:/^(?:INT\.?|INTEREST) AUTO[ _-]+(?:REDEEM(?:ED)?|REDEMPTION)\b/i,credit:'Deposit interest credited on redemption'},
];

const events: NarrationEvent[] = [
  {pattern:/^(NEFT|RTGS)[ /:-]+(?:PAYMENT |TRANSFER )?RETURN(?:ED)?\b(?![ /:-]+(?:FEE|CHARGE)S?\b)/i,credit:'Bank transfer returned'},
  {pattern:/^(?:IMPS[ /:-]+(?:RETURN(?:ED)?|REVERSAL)\b(?![ /:-]+(?:FEE|CHARGE)S?\b)|REV(?:ERSAL)?[ /:-]+IMPS(?=[ /:-]+\d{10,18}\b))/i,credit:'IMPS transfer reversed'},
  {pattern:/^(?:NACH|ECS|ACH)[ /:-]+(?:DR|DEBIT|D(?=[ /:-]))\b/i,debit:'Automated debit'},
  {pattern:/^(?:NACH|ECS|ACH)[ /:-]+(?:CR|CREDIT|C(?=[ /:-]))\b/i,credit:'Automated credit'},
  {pattern:/^(?:LOAN EMI|EMI (?:LOAN|REPAYMENT)|EMI \d{5,} (?:CHQ|CHEQUE))\b/i,debit:'Loan EMI payment'},
  {pattern:/^UPI AUTO[- ]?PAY (?:DEBIT|PAYMENT)\b/i,debit:'UPI AutoPay debit'},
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
  {pattern:/^(?:ELECTRICITY|WATER|GAS|BROADBAND|INTERNET|UTILITY) BILL (?:PAYMENT|PAID)\b/i,debit:'Utility bill paid'},
  {pattern:/^(?:RENT PAYMENT|RENT PAID)\b/i,debit:'Rent paid'},
  {pattern:/^(?:GROCERY PURCHASE|GROCERIES PAYMENT)\b/i,debit:'Grocery purchase'},
  {pattern:/^RESTAURANT PAYMENT\b/i,debit:'Restaurant payment'},
  {pattern:/^FOOD DELIVERY PAYMENT\b/i,debit:'Food delivery payment'},
  {pattern:/^PHARMACY PURCHASE\b/i,debit:'Pharmacy purchase'},
  {pattern:/^(?:TUITION|SCHOOL) FEES? (?:PAYMENT|PAID)\b/i,debit:'Education fees paid'},
  {pattern:/^INSURANCE PREMIUM (?:PAYMENT|PAID)\b/i,debit:'Insurance premium paid'},
  {pattern:/^FUEL PURCHASE\b/i,debit:'Fuel purchase'},
  {pattern:/^SUBSCRIPTION (?:(?:FEE|RENEWAL) (?:PAYMENT|PAID)|PAYMENT)\b/i,debit:'Subscription payment'},
  {pattern:/^(?:IB[ -]+)?BILL\s*PAY(?:MENT)?(?:[ -]+(?:DR|DEBIT))?\b/i,debit:'Bill payment'},
  {pattern:/^(?:SEPA (?:DIRECT DEBIT|DD)|DIRECT DEBIT|PRE[- ]AUTHORI[ZS]ED DEBIT)\b/i,debit:'Direct debit payment'},
  {pattern:/^(?:POS PURCHASE|(?:DEBIT |CREDIT )?CARD PURCHASE|CONTACTLESS PAYMENT)\b/i,debit:'Card purchase'},
  {pattern:/^(?:ATM|CASH) (?:WITHDRAWAL|WITHDRAWN|WDL)\b/i,debit:'Cash withdrawal'},
  {pattern:/^(?:CASH DEP(?:OSIT)?|(?:CHEQUE|CHECK) DEPOSIT)\b/i,credit:'Deposit received'},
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
const adjustment= /\b(?:REFUND(?:ED)?|REVERS(?:AL|ED)|CHARGEBACK|RETURN(?:ED)?|REJECTED|CANCELLED|FAILED)\b/i;

function normalized(value?: string|null){
  return value?.trim().replace(/\s+/g,' ')||'';
}

const preferredCase = new Map([
  'ACH','AePS','ATM','BACS','BBPS','CA','CTS','DBT','ECS','EMI','GST','HDFC','ICICI','IFSC','IMPS',
  'KYC','LLC','LLP','NACH','NCMC','NEFT','PAN','POS','RTGS','SBI','SEPA','TDS','UPI','USA','VAT',
  'AMC','CAMS','CRED','FD','GSTN','HMRC','IRS','JPSL','SIP','SWIFT','UTR','RRN','RBI','USD','EUR',
  'BookMyShow','JioPay','PayPal','RuPay','YouTube','LinkedIn','iTunes','iCloud','eBay','SaaS',
].map(word=>[word.toLowerCase(),word]));

export function transactionDisplayName(value:string){
  return value.replace(/[@\w.+-]+@[\w.-]+|[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}]+)*/gu,word=>{
    if(/[\d@]/.test(word))return word;
    return preferredCase.get(word.toLowerCase()) ?? (word[0].toUpperCase()+word.slice(1).toLowerCase());
  });
}

// Model titles already contain meaningful proper-name spelling. Keep
// conventional camel-case brand spellings without trusting arbitrary mixed case.
function formatModelTitle(value:string){
  return value.replace(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}]+)*/gu,word=>{
    const canonical=preferredCase.get(word.toLowerCase());
    if(canonical)return canonical;
    if(/^(?:[A-Z][a-z]{2,}(?:[A-Z][a-z]{2,})+|[A-Z][a-z]{2,}[A-Z]{2,4}|Mc[A-Z][a-z]{2,}|[a-z][A-Z][a-z]{2,})$/.test(word))return word;
    return transactionDisplayName(word);
  });
}

function cleanSavedLabel(value:string){
  const lower=value.replace(/[\p{L}\p{M}]+/gu,word=>preferredCase.get(word.toLowerCase())??word.toLowerCase());
  const first=lower.match(/^[\p{L}\p{M}]+/u)?.[0];
  return first&&preferredCase.has(first.toLowerCase())?lower:lower.charAt(0).toUpperCase()+lower.slice(1);
}

function evidenceKey(value:string){
  return value.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
}

const upiPrefix=/^(?:(?:TO|BY) TRANSFER[- :]+)?UPI(?:AB|AR)?(?=$|[\s/|:_-])/i;
const upiReference=/^\d{10,18}$/;
const upiDirection=/^(CR|CREDIT|DR|DEBIT)$/i;
const failedUpi=/\b(?:REJECTED|CANCELLED|FAILED|PENDING|REQUESTED)\b/i;
const refundField=/^(?:(?:MERCHANT|CUSTOMER|PAYMENT) )?(?:PARTIAL )?REFUND(?:ED)?(?: (CREDIT(?:ED)?|RECEIVED|DEBIT(?:ED)?|SENT|PAID))?(?: (FROM|TO) (.+))?$/i;
const reversalField=/^(?:PAYMENT )?(?:REVERSAL|REVERSED|CRADJ|DRADJ)$/i;
const upiSpecificLabel=/^UPI (?:AutoPay|Lite|settlement)\b|^(?:Cashback (?:received|reversed)|Merchant settlement received)$/i;
const upiGenericLabel=/^(?:UPI (?:payment(?: (?:sent|received))?|refund (?:received|sent)|reversal (?:credited|debited))|Money received by UPI|(?:Bank )?transfer (?:sent|received)|Payment (?:sent|received))$/i;

function usableUpiName(value:string){
  return /^[\p{L}\p{M}][\p{L}\p{M}\p{N} .&'’()-]{1,79}$/u.test(value)
    && /\p{L}.*\p{L}/u.test(value)
    && !/\d{4,}|^[A-Z]{4}0[A-Z0-9]{6}$|^(?:UPI|BHIM|NA|N A|NONE|UNKNOWN|NOT AVAILABLE|NOT IDENTIFIED|XX+|TRANSFER|PAYMENT|TO|FROM|VPA|P2P|P2M|COLLECT|SBI|HDFC|ICICI|AXIS|KOTAK|YESB|\w*(?:BANK|BK))$|^(?:UPI|REF|UTR|RRN|TXN ID|A\/C|SENT USING|PAID USING)\b/i.test(value)
    && !adjustment.test(value) && !failedUpi.test(value)
    && !upiDirection.test(value);
}

function upiMeaning(row:TransactionMeaningInput,source:string,saved:string){
  const parsed=parseUpiNarration(source);
  if(!parsed&&!upiPrefix.test(source)&&row.payment_rail?.toLowerCase()!=='upi')return null;
  if(upiSpecificLabel.test(saved)||/^UPI[ /|:_-]+(?:LITE|AUTO[- ]?PAY|CASHBACK|SETTLEMENT|CREDIT LINE)\b/i.test(source))return null;
  const narration=source.split(/(?:^|[\s/|;])(?:REF(?:ERENCE)?|TRANSACTION ID|TXN ID|UTR|RRN)\s*[:#=]/i,1)[0];
  const body=narration.replace(upiPrefix,'').replace(/^[\s/|:_-]+/,'');
  const hyphenated=/^\d{10,18}-/.test(body)&&!/[\/|:]/.test(body);
  // A hyphen-only format can split a VPA or a name. Use it for status, without extracting a name.
  const fields=body.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g,'').split(hyphenated?/-/:/\s*[/|:]\s*/).map(normalized).filter(Boolean);
  const marker=fields[0]?.match(upiDirection)?.[1] ||
    (upiReference.test(fields[0]||'')?fields[1]?.match(upiDirection)?.[1]:undefined);
  const actionFields=marker?fields.filter((_,index)=>index!==(upiReference.test(fields[0]||'')?1:0)):fields;
  const incoming=row.direction==='credit';
  const outgoing=row.direction==='debit';
  const directionTitle='UPI payment needs review';
  const conflict=hasGenuineDirectionConflict(source,row.direction)||Boolean(marker&&(incoming!==/^CR/i.test(marker)))||
    (actionFields.some(field=>/^CRADJ$/i.test(field))&&!incoming)||
    (actionFields.some(field=>/^DRADJ$/i.test(field))&&!outgoing);
  if(conflict||failedUpi.test(narration)||(!incoming&&!outgoing))return {title:directionTitle,conflict,payee:null};
  if(/^UPI(?:AB|AR)?[/|: -]+CREDIT\s+ADJUSTMENT\b/i.test(source)){
    if(/^UPI Credit Adjustment From \S+/i.test(saved) && !/\b(?:Adjustment|Reversal|Refund|Counterparty)\b$/i.test(saved)){
      return {title:saved,conflict:false,payee:null};
    }
    return {title:'UPI Credit Adjustment',conflict:false,payee:null};
  }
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
  const paymentFields=actionFields.filter((field,index)=>index>1||!/^P2[AMP]$/i.test(field));
  const first=paymentFields[0]||'';
  const second=paymentFields[1]||'';
  const structuredParty=hyphenated?'':upiReference.test(first)
    ?second.includes('@')?paymentFields[2]:second
    :upiReference.test(second)?first:'';
  const refundParty=!hyphenated&&refundField.test(first)
    ?upiReference.test(second)?actionFields[2]:upiReference.test(actionFields[2]||'')?second:''
    :'';
  const savedPayee=normalized(row.merchant_name);
  const payee=[row.merchant_name_incomplete?'':savedPayee,refundMatch?.[3]||explicitPayment?.[2],refundParty,parsed?.payee||'',parsed?.hasHandle||parsed?.purpose?'':structuredParty]
    .map(normalized).find(usableUpiName)||null;
  if(reversal){
    // Preserve an already-aligned specific refund / credit-adjustment label (e.g. from pairStatementReversals).
    if(/^UPI (?:Refund|Credit Adjustment) From \S+/i.test(saved) && !/\b(?:Adjustment|Reversal|Refund|Counterparty)\b$/i.test(saved)){
      return {title:saved,conflict:false,payee:null};
    }
    if(/^UPI(?:AB|AR)?[/|: -]+CREDIT\s+ADJUSTMENT\b/i.test(source)){
      return {title:'UPI Credit Adjustment',conflict:false,payee:null};
    }
    return {title:incoming?'UPI reversal credited':'UPI reversal debited',conflict:false,payee:null};
  }
  // Keep a specific saved purpose, such as a utility bill paid through UPI.
  if(!refund&&saved&&saved!==source&&!upiGenericLabel.test(saved))return null;
  const title=refund?(incoming?'UPI refund received':'UPI refund sent')
    :(incoming?'UPI payment received':'UPI payment sent');
  // A truncated handle is a display hint, not a verified legal counterparty.
  const truncated=narration.match(/(?:^|\/)([a-z][a-z0-9._-]{2,79})@$/i)?.[1];
  // A bank may truncate the final VPA before '@'. Only take a source-backed
  // alphabetic prefix after an explicit repeated UPI field and opaque suffix;
  // don't infer the legal merchant or expose the numeric handle.
  const noAtHint=narration.match(/\/UPI\/([a-z]{3,30})\.[a-z]{0,12}\d{6,18}$/i)?.[1];
  const handle=truncated?.replace(/\.(?:paytm|ok(?:axis|icici|hdfcbank|sbi)|ybl|ibl|axl)\d*$/i,'')
    .replace(/\d+$/,'').replace(/[._-]+/g,' ').trim();
  const safeHint=parsed?.handleHint||handle||noAtHint;
  const hint=safeHint&&usableUpiName(safeHint)?transactionDisplayName(safeHint):null;
  return {title:payee?title+' '+(incoming?'from':'to')+' '+transactionDisplayName(payee)
    :hint&&!refund?title+' ('+hint+')' :title,conflict:false,payee};
}


/** A payment network/ledger flag is not a merchant. Accept a payee only when the
 * source has an actual merchant field, or the previously extracted name is usable. */
const genericAccountingLabel=/^(?:transaction needs review|needs review|unknown|uncategorized|other|n\/a|none|debit (?:posted|out|entry|transaction)|credit (?:posted|in|entry|transaction|received)|transaction(?: posted)?|payment (?:posted|processed)|(?:money )?(?:inflow|outflow))$/i;
const gatewayPrefix=/\b(?:PAY|RZP|RAZORPAY|PYU|PAYU|CASHFREE|BPPY|BILLDESK|STRIPE|SQ|TST|PP|PAYPAL|SP|ADYEN|CRV|CKO|WPY)\s*\*\s*/gi;
const unsafeSavedLabel=/(?:@[\w.-]*|\d{4,}|\b\d{1,2}:\d{2}(?::\d{2})?\b|\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s-]?\d{2,4}\b|[\p{Cc}\p{Cf}])/iu;
const purchaseFieldPrefix=/^(?:PRCR|POS|ECOM|E-COM|CARD(?: PURCHASE)?|DEBIT CARD(?: PURCHASE)?|PURCHASE)[/|:]/i;
const genericMerchantField=/^(?:PAYMENT|TRANSFER|UPI|NEFT|RTGS|IMPS|ACH|SEPA|PIX|SPEI|FAST|PAYNOW|REF|REFERENCE|RRN|UTR|UNKNOWN|NA|N A|NONE|CREDIT|DEBIT|DR|CR|CARD|ATM|REVERSAL|REFUND|P2M|P2P)$/i;
function safeMerchant(value:string,raw:string){
  const cleaned=normalized(value);
  if(!cleaned || genericAccountingLabel.test(cleaned)||genericMerchantField.test(cleaned)||
      /[/|:@]/.test(cleaned)||/\d{4,}/.test(cleaned)||
      !/[\p{L}].*[\p{L}]/u.test(cleaned)||
      evidenceKey(cleaned)===evidenceKey(raw)&&/[/|:]/.test(raw))return null;
  return transactionDisplayName(cleaned);
}
function purchaseMerchant(raw:string){
  if(!purchaseFieldPrefix.test(raw))return null;
  const fields=raw.split(/[/|:]/);
  if(fields.length<2)return null;
  return safeMerchant(fields[1].replace(gatewayPrefix,'').replace(/\s+[A-Z]$/,'').trim(),raw);
}

const transferPrefix=/^(NEFT|RTGS|IMPS|ACH|BACS|WIRE|SEPA|PIX|SPEI|PAYNOW|INTERAC)[/|:]/i;
const referenceOnly=/^(?:[0-9]{8,24}|(?:RRN|UTR|REF|TXN)[ :=#-]*[A-Z0-9]{8,30}|(?:DR|CR|DEBIT|CREDIT))$/i;
function transferMerchant(raw:string){
  if(!transferPrefix.test(raw))return null;
  const fields=raw.split(/[/|:]/).slice(1).map(normalized).filter(Boolean);
  const candidates=fields.filter(value=>!referenceOnly.test(value));
  return candidates.length===1?safeMerchant(candidates[0],raw):null;
}
const railNames:Record<string,string>={
  ach:'ACH transfer',wire:'Wire transfer',sepa:'SEPA transfer',bacs:'BACS transfer',
  faster_payments:'Faster Payments transfer',standing_order:'Standing order payment',
  direct_debit:'Direct debit payment',nach:'NACH transfer',imps:'IMPS transfer',
  neft:'NEFT transfer',upi:'UPI payment',bbps:'Bill pay',internet_banking:'Internal transfer',
};
function railFallback(rail:string|undefined|null,direction:string|undefined|null){
  const r=(rail||'').toLowerCase();
  if(r==='nach'&&direction==='credit')return 'NACH credit received';
  if(r==='nach'&&direction==='debit')return 'NACH auto-debit';
  const prefix=railNames[r];
  if(!prefix)return null;
  if(direction==='credit')return prefix+' received';
  if(direction==='debit')return prefix+' sent';
  return null;
}

/** Presentation only. A narration match never assigns a ledger category. */
export function transactionMeaning(row:TransactionMeaningInput, lens: WorkspaceLens = 'personal'){
  const narration=normalized(row.merchant_raw);
  const description=normalized(row.description);
  const source=narration||description;
  const universal=parseUniversalNarration(source, row.direction, lens);
  const sourceKeys=[evidenceKey(narration),evidenceKey(description)];
  const label=normalized(row.transaction_label).replace(/;\s*handle(?=\s*\))/gi,'');
  const saved=sourceKeys.includes(evidenceKey(label))||genericAccountingLabel.test(label)||unsafeSavedLabel.test(label)?'':label.replace(gatewayPrefix,'').trim();
  const upi=upiMeaning(row,source,saved);
  const evidence=source.split(/(?:\s|[/|;])+(?:REF(?:ERENCE)?|TRANSACTION ID|TXN ID|UTR|RRN)\s*[:#=]/i,1)[0];
  const specific=explicitNarrationEvents.find(({pattern})=>pattern.test(evidence));
  const event=specific||events.find(({pattern})=>pattern.test(evidence));
  const isAdjustment=adjustment.test(evidence);
  const eventIsAdjustment=event&&[event.credit,event.debit].some(label=>label&&adjustment.test(label));
  const cancelled=/\b(?:REJECTED|CANCELLED|FAILED|PENDING|REQUESTED)\b/i.test(evidence);
  const eligibleEvent=event&&!cancelled&&(!isAdjustment||eventIsAdjustment);
  const meaning=eligibleEvent
    ?row.direction==='credit'?event.credit:row.direction==='debit'?event.debit:undefined
    :undefined;
  const directionTitle=row.direction==='credit'?'Bank credit':row.direction==='debit'?'Bank debit':'Bank transaction';
  // Never expose long identifiers in a primary title. Keep original narration separately.
  const snippet=source.replace(gatewayPrefix,'')
    .replace(/[\p{L}\p{N}._+-]+@[\p{L}\p{N}._-]*/gu,' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g,' ')
    .replace(/\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\b/g,' ')
    .replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s-]?\d{2,4}\b/gi,' ')
    .replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/gi,' ')
    .replace(/[\p{L}\p{N}._-]*\d{4,}[\p{L}\p{N}._-]*/gu,' ')
    .replace(/\b\d+(?:[.,]\d+)*\b/g,' ')
    .replace(/^(?:REF\/)?(?:UPI|IMPS|NEFT|RTGS|BLKIFT|FIN[_\s-]*IFT|IFT|BILLPAY|POS(?:[- ]VISA)?|PRCR)[ /:-]+/i,'')
    .replace(/[/|:]+/g,' ').replace(/\bto\s*$/i,'').replace(/\s+/g,' ').trim();
  const fallback=snippet.length>=3&&!genericAccountingLabel.test(snippet)&&!/^(?:unknown|na|none|not available)$/i.test(snippet)
    && /\p{L}/u.test(snippet)?cleanSavedLabel(snippet.slice(0,64)):directionTitle;
  const transferRail=evidence.match(/^(?:(?:TO|BY) TRANSFER[- :]+)?(NEFT|RTGS|IMPS|ACH|BACS|WIRE|SEPA|PIX|SPEI|PAYNOW|INTERAC)(?=[ /:|-])/i)?.[1].toUpperCase();
  const transferMeaning=transferRail&&!isAdjustment&&!cancelled
    ?row.direction==='credit'?`${transferRail} transfer received`:row.direction==='debit'?`${transferRail} transfer sent`:undefined
    :(!isAdjustment&&!cancelled?railFallback(row.payment_rail,row.direction):null);
  const conflict=hasGenuineDirectionConflict(evidence,row.direction,Boolean(eligibleEvent&&!meaning));
  const sourceMerchant=purchaseMerchant(source);
  const transferParty=transferMerchant(source);
  const savedMerchant=safeMerchant(row.merchant_name||'',source);
  const preferSaved=['manual','merchant_memory','workspace_rule'].includes(row.merchant_name_source||'');
  const merchant=preferSaved?(savedMerchant||transferParty||sourceMerchant):(transferParty||sourceMerchant||savedMerchant);
  const merchantMeaning=merchant?sourceMerchant&&row.direction==='debit'
    ?'Spent on '+merchant
    :row.direction==='debit'?'Payment to '+merchant
    :row.direction==='credit'?'Payment received from '+merchant:undefined:undefined;
  const genericEvent=meaning&&[
    'Card purchase','Direct debit payment','Bill payment',
    'Bank transfer received','Bank transfer sent','Automated debit','Automated credit',
  ].includes(meaning);
  const genericSaved=/^(?:UPI payment(?: (?:sent|received))?|(?:Bank )?transfer (?:sent|received)|Card purchase|Direct debit payment|Automated (?:debit|credit)|Transaction|Payment (?:sent|received))$/i.test(saved);
  const structuredDirectional=/^(?:(?:UPI|Card) Payment (?:To|From)|(?:UPI|Card) Refund From|(?:NEFT|IMPS|RTGS) Transfer (?:To|From)|Auto-Debit To|NACH (?:Dividend )?Credit From|Cheque (?:Paid To|Received From)|ATM Cash Withdrawal|Cash Deposit|Self Transfer (?:To|From)|Internal Bank Transfer (?:To|From)|Bill Payment (?:To|For)|Term Deposit Sweep (?:To|From) FD|Bank Charges — |Interest Credited|Tax \/ Statutory Payment — )/i.test(saved);
  const specificSaved=!cancelled&&!conflict&&saved&&!genericSaved?
    ((row.category_source==='ai'||structuredDirectional)?formatModelTitle(saved):cleanSavedLabel(saved)):null;
  const customDescription=row.manual_description?.trim()||null;
  // A saved AI enrichment label can lead the display when there is no source
  // conflict, adjustment, or user-curated merchant. Manual descriptions win.
  // Keep explicit UPI counterparty/reversal descriptions and source event labels.
  // A persisted unified model title wins over presentation-only regexes.
  // Manual descriptions and confirmed merchant edits remain authoritative.
  const unifiedTitle=!preferSaved&&label&&!genericAccountingLabel.test(label)&&!unsafeSavedLabel.test(label)&&Boolean(row.semantic_model)
    ?formatModelTitle(label):null;
  const aiDisplay=!preferSaved&&!cancelled&&!conflict&&!isAdjustment&&!upi?.conflict
    && row.category_source==='ai' && (!meaning||genericEvent)
    ?specificSaved:null;
  const isKotakSpecific = /^(?:ATL|ATW|PCD|BLKIFT|FIN[_\s-]*IFT|IFT)\//i.test(source)
    || /^(?:I\.?B\.?\s*TRF\s*TO\s*CARD|SentIMPS|Recd:IMPS|IB:|O\/W\s*RTN:|(?:BY|TO)\s+CLG\s+INST|CHQ\s+PAID|NACH(?:-\d+-(?:CR|DR)-|[/|: ])|UPI[_/-]?(?:CRADJ|DRADJ))/i.test(source)
    || /^(?:NEFT\s+[A-Z0-9]{10,22}\s+[A-Z .]{3,50}\s+[A-Z]{4}0)/i.test(source)
    || /\b(?:ORIG\s+CO\s+NAME:|CO\s+ENTRY\s+DESCR:|SVWZ\+|\/ORDP\/|\/BENM\/|\/REMI\/)/i.test(source)
    || /^(?:ZELLE\s+(?:PAYMENT\s+|TRANSFER\s+)?(?:FROM|TO)|FEDNOW|RTP|FEDWIRE|FASTER\s+PAYMENTS?|DIRECT\s+DEBIT|STANDING\s+ORDER|CHAPS|BACS|SEPA\s+|LASTSCHRIFT|ÜBERWEISUNG|UEBERWEISUNG|VIREMENT(?:\s+SEPA)?|PR[ÉE]L[ÈE]VEMENT|ADEUDO\s+DIRECTO|BONIFICO|INTERAC\s+E-TRANSFER|OSKO\s+PAYMENT|BPAY\s+PAYMENT|PAYNOW|DUITNOW|PIX|SPEI|UAEFTS|WPS|SADAD|CHECKCARD\s+\d{4})/i.test(source);
  const knownAlias = matchKnownMerchant(source);
  const preferUniversal = Boolean(
    universal && (
      isKotakSpecific ||
      (upi && (upi.title === 'UPI payment needs review' || Boolean(knownAlias.category))) ||
      (!upi && !specific && !meaning && !sourceMerchant && !transferParty && !savedMerchant && !specificSaved)
    )
  );
  let title=customDescription||unifiedTitle||aiDisplay||
    (preferUniversal && universal ? universal.title : null)||
    upi?.title||(specific&&(meaning||fallback))||
    (!genericEvent&&meaning)||specificSaved||
    (transferMeaning&&merchant?`${transferMeaning} ${row.direction==='debit'?'to':'from'} ${merchant}`:transferMeaning)||
    (!cancelled&&!conflict&&genericEvent&&merchantMeaning)||
    meaning||(!cancelled&&!conflict&&merchantMeaning)||
    (!cancelled&&!conflict&&saved&&cleanSavedLabel(saved))||
    universal?.title||fallback;
  // Rail-vs-label guard on the rendered title: never show "Card Payment To" on UPI rail.
  const effectiveRail=(row.payment_rail||universal?.rail||'').toLowerCase();
  if((effectiveRail==='upi'||upiPrefix.test(source)) && /^Card Payment To\b/i.test(title)){
    title=title.replace(/^Card Payment To\b/i,'UPI Payment To');
  } else if((effectiveRail==='upi'||upiPrefix.test(source)) && /^Card Refund From\b/i.test(title)){
    title=title.replace(/^Card Refund From\b/i,'UPI Refund From');
  }
  if(/\bIrctc\b/.test(title)){
    title=title.replace(/\bIrctc\b/g,'IRCTC');
  }
  // Preserve who the UPI payment was to/from alongside a specific AI purpose.
  // A handle-derived hint is deliberately parenthesized, not asserted as a legal name.
  const party=parseUpiNarration(source);
  if(!unifiedTitle&&!customDescription&&!preferSaved&&!conflict&&!upi?.conflict&&party&&!party.blocked&&(party.hasHandle||party.purpose)&&specificSaved){
    const identity=party.payee||party.handleHint;
    if(identity&&usableUpiName(identity)&&!evidenceKey(title).includes(evidenceKey(identity)))title+=' ('+transactionDisplayName(identity)+')';
  }
  const suggested=unifiedTitle&&!preferSaved&&row.semantic_counterparty&&!unsafeSavedLabel.test(row.semantic_counterparty)?normalized(row.semantic_counterparty):'';
  const payee=normalized(row.merchant_name)||upi?.payee||'';
  const suggestedCounterparty=suggested&&!evidenceKey(title).includes(evidenceKey(suggested))&&!evidenceKey(payee).includes(evidenceKey(suggested))?formatModelTitle(suggested):null;
  const reference=normalized(row.bank_reference)||source.match(referenceField)?.[1]||universal?.reference;
  const maskedIdentifier=meaning==='Bill payment'?source.match(maskedSuffix)?.[1]:undefined;
  return {
    title,
    counterparty: row.semantic_counterparty || row.merchant_name || universal?.counterparty || null,
    rail: row.payment_rail || universal?.rail || null,
    railLabel: universal?.railLabel || null,
    gateway: universal?.gateway || null,
    inferredCategory: row.transaction_type || universal?.category || knownAlias.category || null,
    purposeUnconfirmed:!unifiedTitle&&!upi&&!meaning&&!transferMeaning&&(!saved||Boolean(specific))&&(universal?.needsReview??true),
    payee:payee&&![title,narration,description,upi?.payee||''].some(value=>evidenceKey(value)===evidenceKey(payee)||value.toLowerCase().includes(payee.toLowerCase()))?transactionDisplayName(payee):null,
    suggestedCounterparty,
    reference:reference&&reference!==title?reference:null,
    maskedIdentifier:maskedIdentifier&&maskedIdentifier!==reference?maskedIdentifier:null,
    conflict:unifiedTitle?false:(upi?.conflict??conflict),
  };
}

// Current statement only. Matching VPA never implies a common economic purpose.
// A same-category action remains an explicit correction and a recurring
// pattern is just a review hint, not an automatic rent/EMI classification.
type UpiReviewRow=TransactionMeaningInput&{id:string;transaction_date:string;amount:string|number;currency:string;category_id:string|null;category_source:string|null;category_review_required:boolean};
type UpiReviewHint={otherIds:string[];recurring:boolean};
export function upiReviewHints(rows:ReadonlyArray<UpiReviewRow>){
  const groups=new Map<string,UpiReviewRow[]>();
  for(const row of rows){
    if(!['credit','debit'].includes(row.direction||'')||!row.currency||row.currency==='XXX')continue;
    const raw=row.merchant_raw||row.description;
    const key=upiReviewIdentity(raw,row.direction);
    if(!key)continue;
    const purpose=parseUpiNarration(raw)?.purpose?.input.toLowerCase()||'';
    const signature=JSON.stringify([key,row.direction,row.currency,purpose]);
    const group=groups.get(signature)||[];
    group.push(row);groups.set(signature,group);
  }
  const output=new Map<string,UpiReviewHint>();
  for(const group of groups.values()){
    if(group.length<2)continue;
    const monthly=new Map<string,UpiReviewRow[]>();
    for(const row of group){
      if(row.direction!=='debit'||row.currency!=='INR'||!/^\d{4}-\d{2}-\d{2}$/.test(row.transaction_date))continue;
      const amount=String(row.amount);
      if(!/^\d{1,16}(?:\.\d{1,4})?$/.test(amount))continue;
      const [whole,fraction='']=amount.split('.');
      const scaled=BigInt(whole)*BigInt(10000)+BigInt(fraction.padEnd(4,'0'));
      if(scaled<BigInt(20000000))continue;
      const key=scaled.toString(),items=monthly.get(key)||[];items.push(row);monthly.set(key,items);
    }
    const recurrent=new Set<string>();
    for(const list of monthly.values()){
      const ordered=[...list].sort((a,b)=>a.transaction_date.localeCompare(b.transaction_date));
      for(let i=1;i<ordered.length;i++){
        const a=ordered[i-1],b=ordered[i];
        const left=new Date(a.transaction_date+'T00:00:00Z'),right=new Date(b.transaction_date+'T00:00:00Z');
        if(!Number.isFinite(left.valueOf())||!Number.isFinite(right.valueOf()))continue;
        const months=(right.getUTCFullYear()-left.getUTCFullYear())*12+right.getUTCMonth()-left.getUTCMonth();
        if(months===1&&Math.abs(right.getUTCDate()-left.getUTCDate())<=7){recurrent.add(a.id);recurrent.add(b.id);}
      }
    }
    for(const row of group)output.set(row.id,{
      otherIds:group.filter(other=>other.id!==row.id&&other.category_id===null&&other.category_source===null&&other.category_review_required).slice(0,50).map(other=>other.id),
      recurring:recurrent.has(row.id)
    });
  }
  return output;
}
