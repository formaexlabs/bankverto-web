/**
 * Transaction intelligence evidence helpers.
 * This module never classifies by a payment rail alone and never changes money.
 * Identifiers and person-to-person transfers are excluded from AI inputs.
 */
export const AI_CATEGORY_KINDS = Object.freeze({
  'Groceries':'expense', 'Food & Dining':'expense', 'Shopping':'expense',
  'Travel':'expense', 'Transport':'expense', 'Utilities':'expense',
  'Subscriptions':'expense', 'Entertainment':'expense', 'Education':'expense',
  'Healthcare':'expense', 'Personal Care':'expense', 'Home & Maintenance':'expense',
  'Housing':'expense', 'Insurance':'expense', 'Fees & Charges':'expense',
  'Professional Services':'expense', 'Taxes & Government':'expense',
  'Cash & ATM':'expense', 'Income':'income', 'Refunds & Reversals':'transfer',
  'Investments':'transfer', 'Transfers':'transfer',
  'Salary & Payroll':'income',
  'Interest Income':'income',
  'Dividends & Returns':'income',
  'Business & Client Receipts':'income',
  'Reimbursements':'income',
  'Software & SaaS':'expense',
  'Loans & EMIs':'transfer',
  'Credit Card Payments':'transfer',
  'Cash Deposits':'transfer',
});
const GENERIC=/^(?:payment|merchant|store|shop|debit|credit|upi|pos|card|neft|rtgs|imps|transaction|purchase|transfer|cash|received|sent|refund|return|bank|unknown|person|customer|account|reference|ref)$/i;
const FAILED=/\b(?:failed|pending|declined|cancelled|canceled|reversed|reversal|refund|refunded|chargeback|returned|requested)\b/i;
const RAILS=/^(?:PRCR|POS|ECOM|E-COM|CARD(?: PURCHASE)?|PURCHASE|PCD|UPI|BHIM|NEFT|IMPS|RTGS|ACH|WIRE|SWIFT|CHAPS|FEDWIRE|SEPA|BACS|PIX|SPEI|PAYNOW|INTERAC|FAST|FASTER PAYMENTS|DIRECT DEBIT|ZELLE)$/i;
const MCH=/\b(?:marketplace|supermarket|stores?|shops?|restaurant|pharmacy|retail|services|technologies|limited|ltd|llp|inc|corp|gmbh|pty|sarl|online|digital|merchant|p2m|clinic|hospital|medical|diagnostic|laboratory|university|college|school|hotel|airline|insurance|telecom|bookstore|dental|fitness|gym)\b/i;
const REFERENCES=/^(?:\d{5,}|(?:rrn|utr|ref|txn)[-:=# ]*[a-z0-9]{5,}|[a-z0-9]*\d[a-z0-9]{7,})$/i;
function compact(value){return String(value||'').normalize('NFKC').replace(/\s+/g,' ').trim();}
function cleanMerchant(value){
  const original=compact(value).replace(/^(?:PAY|RZP|RAZORPAY|PYU|PAYU|CASHFREE|BPPY|BILLDESK)\*/i,'').replace(/\s+[A-Z]$/,'').trim();
  if (!original||original.length>100||/[@\\]/.test(original)||FAILED.test(original))return null;
  const candidate=original.replace(/(?:\s+(?:terminal|tid|rrn|ref)\s*[:#-]?\s*\d+)+$/i,'').trim();
  if(candidate.length<3||GENERIC.test(candidate)||REFERENCES.test(candidate)||/\b\d{5,}\b/.test(candidate)||
      !/[\p{L}]{3,}/u.test(candidate)||/[/|:]/.test(candidate))return null;
  return candidate;
}
/**
 * Minimize a *merchant* (never a named P2P counterparty) before model transfer.
 * Accept supported structured purchase fields, or a printed commercial UPI payee.
 * Does not send account numbers, UPI handles, amounts or the original narration.
 */
export function merchantEvidenceForAi(raw){
  const source=compact(raw).slice(0,400);
  if(!source||/\b(?:failed|pending|declined|cancelled|canceled|requested)\b/i.test(source))return null;
  // Only matched banking vocabulary leaves Bankverto for non-merchant events.
  // This is a privacy boundary, not an extraction or category decision.
  // Supply complete, explicit purpose phrases rather than isolated keywords.
  // Only the matched phrase is sent, never the surrounding reference or name.
  const explicitPurpose=source.match(/^(?:RENT (?:PAYMENT|PAID|RECEIVED)|(?:ELECTRICITY|WATER|GAS|BROADBAND|INTERNET|UTILITY) BILL (?:PAYMENT|PAID)|(?:SCHOOL|TUITION|COLLEGE) FEES? (?:PAYMENT|PAID)|(?:GROCERY PURCHASE|GROCERIES PAYMENT|RESTAURANT PAYMENT|FOOD DELIVERY PAYMENT|PHARMACY PURCHASE|FUEL PURCHASE)|(?:SUBSCRIPTION|SOFTWARE SUBSCRIPTION) (?:PAYMENT|RENEWAL)|(?:INSURANCE PREMIUM) (?:PAYMENT|PAID)|(?:HOSPITAL|MEDICAL|DENTAL) (?:BILL|FEES?) (?:PAYMENT|PAID)|(?:CREDIT CARD|LOAN) (?:PAYMENT|REPAYMENT)|(?:ATM|CASH) (?:WITHDRAWAL|DEPOSIT)|(?:INTERNAL|SELF) TRANSFER)\b/i)?.[0];
  const event=explicitPurpose||source.match(/\b(?:INT\.?\s*PD|INT\.?\s*COLL|CREDIT INTEREST|INTEREST (?:CREDITED|PAID|CHARGED)|SALARY|PAYROLL|WAGES|DIVIDEND(?:S)?|CLIENT RECEIPT|BUSINESS RECEIPT|REIMBURSEMENT|MUTUAL FUND|FIXED DEPOSIT|SIP|CREDIT CARD (?:PAYMENT|SETTLEMENT)|LOAN (?:EMI|REPAYMENT|PROCEEDS|DISBURSEMENT)|EMI|GST(?:N)?|TDS|INCOME TAX|CHALLAN\s*280|BANK (?:FEES?|CHARGES?)|SMS (?:ALERT )?CHRG|ATM WDL|CASH (?:WITHDRAWAL|DEPOSIT)|REFUND(?:ED)?|REVERSAL|CHARGEBACK|SELF[- ]TRANSFER|OWN ACCOUNT|INSURANCE PREMIUM|SOFTWARE SUBSCRIPTION)\b/i)?.[0];
  // Keep legacy commercial-only behavior for ambiguous purchase refunds.
  if(event&&!/^(?:PRCR|POS|ECOM|CARD)[/:|]/i.test(source)&&
     (!/^refund(?:ed)?$/i.test(event)||/^(?:refund(?:ed)?(?:\s|$)|(?:payment|merchant|tax|card) refund\b)/i.test(source)))
    return {merchant:event,rail:'bank_event'};
  if(FAILED.test(source))return null;
  const fields=source.split(/\s*[/|:]\s*/).map(compact);
  if(fields.length<2||!RAILS.test(fields[0]))return null;
  const rail=fields[0].toUpperCase();
  const purchase=/^(?:PRCR|POS|ECOM|E-COM|CARD(?: PURCHASE)?|PURCHASE|PCD)$/.test(rail);
  if(purchase){
    const merchant=cleanMerchant(fields[1]);
    return merchant?{merchant,rail:'card'}:null;
  }
  const commercialRail=/^(?:UPI|BHIM|NEFT|IMPS|RTGS|WIRE|SWIFT|CHAPS|FEDWIRE|PIX|SPEI|PAYNOW|INTERAC|FAST|FASTER PAYMENTS|ACH|SEPA|BACS|DIRECT DEBIT|ZELLE)$/.test(rail);
  if(!commercialRail)return null;
  let start=1;
  if(/^\d{10,18}$/.test(fields[start]||''))start++;
  if(/^(?:DR|CR|DEBIT|CREDIT)$/i.test(fields[start]||''))start++;
  const p2m=/^(?:P2M|MERCHANT|BILLER)$/i.test(fields[start]||'');
  if(p2m)start++;
  const merchant=cleanMerchant(fields[start]);
  // International transfer rails must explicitly identify a commercial
  // recipient; don't treat an arbitrary ACH/PIX/PAYNOW payee as a retailer.
  if(!merchant||(!p2m&&!(rail==='UPI'||rail==='BHIM'))||
      (!p2m&&(rail==='UPI'||rail==='BHIM')&&!MCH.test(merchant)))return null;
  return {merchant,rail:'commercial_transfer'};
}
export function validCategoryProposal(candidate, row){
  if(!candidate||!row||!Number.isInteger(candidate.index)||candidate.index<0)return false;
  const kind=Object.hasOwn(AI_CATEGORY_KINDS,candidate.category)?AI_CATEGORY_KINDS[candidate.category]:null;
  if(!kind||!['debit','credit'].includes(row.direction))return false;
  if((kind==='expense'&&row.direction!=='debit')||(kind==='income'&&row.direction!=='credit'))return false;
  if(typeof candidate.evidence!=='string'||candidate.evidence.length<3||candidate.evidence.length>100)return false;
  const evidence=compact(candidate.evidence);
  const merchant=compact(row.merchant);
  if((GENERIC.test(evidence)&&!(row.rail==='bank_event'&&/^refund$/i.test(evidence)))||REFERENCES.test(evidence)||evidence.length<3)return false;
  if(!merchant.toLowerCase().includes(evidence.toLowerCase())||!row.original.toLowerCase().includes(evidence.toLowerCase()))return false;
  // Stronger evidence is required for economic event labels than for broad merchant spending.
  if(['Income','Transfers','Investments','Refunds & Reversals','Cash & ATM','Insurance','Taxes & Government','Salary & Payroll','Interest Income','Dividends & Returns','Business & Client Receipts','Reimbursements','Loans & EMIs','Credit Card Payments','Cash Deposits'].includes(candidate.category)){
    const indicators={
      Income:/\b(?:salary|payroll|wages|dividend|interest|commission|professional receipts|INT\.?\s*PD)\b/i,
      'Salary & Payroll':/\b(?:salary|payroll|wages)\b/i,
      'Interest Income':/\b(?:interest|INT\.?\s*PD)\b/i,
      'Dividends & Returns':/\bdividends?\b/i,
      'Business & Client Receipts':/\b(?:business receipt|client receipt)\b/i,
      Reimbursements:/\breimbursement\b/i,
      'Loans & EMIs':/\b(?:loan|emi)\b/i,
      'Credit Card Payments':/\bcredit card (?:payment|settlement)\b/i,
      'Cash Deposits':/\bcash deposit\b/i,
      Transfers:/\b(?:self[- ]transfer|own account|internal transfer)\b/i,
      Investments:/\b(?:mutual fund|sip|broker|equity|investment|fixed deposit|ppf)\b/i,
      'Refunds & Reversals':/\b(?:refund|reversal|return|chargeback)\b/i,
      'Cash & ATM':/\b(?:atm|cash withdrawal|cash deposit)\b/i,
      Insurance:/\b(?:insurance|premium|policy)\b/i,
      'Taxes & Government':/\b(?:gst|gstn|tds|tax|government|municipal|challan\s*280)\b/i,
    };
    if(!indicators[candidate.category].test(row.original))return false;
  }
  return true;
}

/** Free-form AI display text is optional and never a financial field. Permit only
 * words supplied by the minimized source or ordinary accounting vocabulary. */
export function safeAiTitle(value, evidence){
  if(typeof value!=='string'||value.length<3||value.length>80||/[\d@<>/\\:|\x00-\x1f]/.test(value))return null;
  const title=compact(value);
  const words=title.toLowerCase().match(/[\p{L}\p{M}]+/gu)||[];
  const supplied=new Set((compact(evidence).toLowerCase().match(/[\p{L}\p{M}]+/gu)||[]));
  const vocabulary=new Set('payment paid received sent credited credit debited debit bank savings interest income salary payroll wages dividend dividends returns refund refunded reversal reversed loan repayment emi proceeds disbursement investment investments mutual fund sip card settlement cash deposit withdrawal atm tax gst tds statutory government fee fees charge charges service subscription software purchase order groceries grocery dining food transport travel utility utilities insurance premium business client receipt reimbursement transfer account self rent housing electricity water gas broadband internet bill school tuition college education restaurant delivery pharmacy fuel renewal hospital medical dental healthcare internal grocery groceries dining to from on and of for'.split(' '));
  if(words.length<1||words.length>10||!words.every(word=>supplied.has(word)||vocabulary.has(word)))return null;
  return title;
}
