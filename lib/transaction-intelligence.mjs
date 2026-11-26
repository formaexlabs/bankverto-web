/**
 * Transaction intelligence evidence helpers.
 * This module never classifies by a payment rail alone and never changes money.
 * Identifiers and person-to-person transfers are excluded from AI inputs.
 */
// Stable protocol IDs: append only; never reorder cached catalogue entries.
export const CANONICAL_CATEGORIES = Object.freeze([
  Object.freeze({id:0,name:'Groceries',kind:'expense'}),
  Object.freeze({id:1,name:'Food & Dining',kind:'expense'}),
  Object.freeze({id:2,name:'Shopping',kind:'expense'}),
  Object.freeze({id:3,name:'Travel',kind:'expense'}),
  Object.freeze({id:4,name:'Transport',kind:'expense'}),
  Object.freeze({id:5,name:'Utilities',kind:'expense'}),
  Object.freeze({id:6,name:'Subscriptions',kind:'expense'}),
  Object.freeze({id:7,name:'Entertainment',kind:'expense'}),
  Object.freeze({id:8,name:'Education',kind:'expense'}),
  Object.freeze({id:9,name:'Healthcare',kind:'expense'}),
  Object.freeze({id:10,name:'Personal Care',kind:'expense'}),
  Object.freeze({id:11,name:'Home & Maintenance',kind:'expense'}),
  Object.freeze({id:12,name:'Housing',kind:'expense'}),
  Object.freeze({id:13,name:'Insurance',kind:'expense'}),
  Object.freeze({id:14,name:'Fees & Charges',kind:'expense'}),
  Object.freeze({id:15,name:'Professional Services',kind:'expense'}),
  Object.freeze({id:16,name:'Taxes & Government',kind:'expense'}),
  Object.freeze({id:17,name:'Cash & ATM',kind:'expense'}),
  Object.freeze({id:18,name:'Software & SaaS',kind:'expense'}),
  Object.freeze({id:19,name:'Income',kind:'income'}),
  Object.freeze({id:20,name:'Salary & Payroll',kind:'income'}),
  Object.freeze({id:21,name:'Interest Income',kind:'income'}),
  Object.freeze({id:22,name:'Dividends & Returns',kind:'income'}),
  Object.freeze({id:23,name:'Business & Client Receipts',kind:'income'}),
  Object.freeze({id:24,name:'Reimbursements',kind:'income'}),
  Object.freeze({id:25,name:'Refunds & Reversals',kind:'transfer'}),
  Object.freeze({id:26,name:'Investments',kind:'transfer'}),
  Object.freeze({id:27,name:'Transfers',kind:'transfer'}),
  Object.freeze({id:28,name:'Loans & EMIs',kind:'transfer'}),
  Object.freeze({id:29,name:'Credit Card Payments',kind:'transfer'}),
  Object.freeze({id:30,name:'Cash Deposits',kind:'transfer'}),
]);
export const AI_CATEGORY_KINDS=Object.freeze(Object.fromEntries(CANONICAL_CATEGORIES.map(c=>[c.name,c.kind])));

// Only explicit contradictory posted-action markers, never secondary TAX/FEE words.
export function hasGenuineDirectionConflict(raw,direction,explicitSourceConflict=false){
  const text=String(raw??'').normalize('NFKC').trim();
  const upi=parseUpiNarration(raw);
  if(upi?.direction&&upi.direction!==direction)return true;
  if(direction==='credit'&&/\b(?:INT(?:EREST)?\s*:|INT\.?\s*PD|INTEREST CREDITED|DIVIDEND RECEIPT|REFUND CREDIT|REVERSAL CREDIT)\b/i.test(text))return false;
  if(direction==='credit')return explicitSourceConflict||/^(?:ATM[ /-]+WDL|CASH WITHDRAWAL|DEBIT CARD FEE|SMS(?: ALERT)? CHARGES?)\b/i.test(text);
  if(direction==='debit')return explicitSourceConflict||/^(?:(?:\d{6,18}[: ]+)?INT\.?\s*PD|INTEREST CREDITED|SALARY CREDIT)\b/i.test(text);
  return false;
}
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
// Source evidence, not an identity lookup. Only narrowly recognized commercial
// aliases may survive VPA masking on an external request; personal handle
// local-parts stay local. Never merge arbitrary OCR-wrapped words.
const UPI_ALIAS = new Map([
 ['zeptoonline','Zepto'],['zepto','Zepto'],['zeptomarketplace','Zepto'],
 ['blinkit','Blinkit'],['bigbasket','BigBasket'],['swiggy','Swiggy'],['swiggyinstamart','Swiggy Instamart'],
 ['zomato','Zomato'],['airtelprepaid','Airtel'],['airtel','Airtel'],['cred.club','CRED'],['credclub','CRED'],['cred','CRED'],
 ['amazon','Amazon'],['amazonpay','Amazon'],['netflix','Netflix'],['spotify','Spotify'],['bookmyshow','BookMyShow'],
]);
const UPI_NOISE=/^(?:upi|bhim|dr|cr|debit|credit|p2p|p2m|merchant|biller|collect|payment|transfer|na|n a|none|null|unknown|sbi|sbin|hdfc|hdfcbank|icic|icici|utib|axis|kkbk|kotak|yesb|ybl|idfb|indb|fdrl|cnrb|barb|punb|uboi|paytm|phonepe|gpay|google pay|airp|jio|kvbl|sib|ok|thanks|misc|payment from phonepe|sent using paytm|paid via cred|[a-z]{4}0[a-z0-9]{6})$/i;
const UPI_VPA=/^[a-z0-9][a-z0-9._-]{0,79}@[a-z0-9.-]{0,40}$/i;
const UPI_PURPOSE=/\b(?:rent|(?:school|college|tuition|semester|admission|university|exam|education)\s+(?:\d{1,2}\s+)?fees?|(?:electricity|water|gas|broadband|internet|utility|mobile)\s+(?:bill|recharge)|(?:credit card|loan)\s+(?:bill|payment|repayment)|insurance premium|groceries|grocery purchase|online shopping|ecommerce shopping|food delivery|medical bill|hospital bill|subscription renewal|salary|reimbursement|EMI|SIP)\b/i;
export function parseUpiNarration(raw){
  const text=String(raw??'').normalize('NFKC').replace(/^(\s*)U\s+PI\b/i,'$1UPI').replace(/\s+/g,' ').trim().slice(0,1500);
  if(!/^(?:(?:TO|BY) TRANSFER[- :]+)?(?:UPI|BHIM)(?=$|[ /|:-])/i.test(text)||FAILED.test(text))return null;
  const body=text.replace(/^(?:(?:TO|BY) TRANSFER[- :]+)?(?:UPI|BHIM)[ /|:-]*/i,'');
  // Slash and pipe are actual record separators; a timestamp isn't three fields.
  const fields=body.includes('/')||body.includes('|')?body.split(/[ /]*[/|][ /]*/):
    /^\d{10,18}-/.test(body)?body.split(/-(?=(?:DR|CR|P2P|P2M|[A-Za-z][A-Za-z ]{2,})(?:-|$))/i):[body];
  const tokens=fields.map(compact).filter(Boolean);
  const markers=new Set(tokens.filter(t=>/^(?:DR|CR|DEBIT|CREDIT)$/i.test(t)).map(t=>/^D/i.test(t)?'debit':'credit'));
  const direction=markers.size===1?[...markers][0]:null;
  if(markers.size>1)return null;
  const actionable=tokens.filter(t=>!UPI_NOISE.test(t)&&!/^\d{2}:\d{2}(?::\d{2})?$/.test(t)&&!/^\d+$/.test(t));
  const handles=actionable.filter(t=>UPI_VPA.test(t));
  if(handles.length>1)return null;
  const handle=handles[0]??null;
  const alternate=!handle&&tokens.some(t=>/^UPI$/i.test(t))?actionable.find(t=>/^jpsl\.[a-z]{0,12}\d{6,18}$/i.test(t)):null;
  const local=handle?.split('@')[0].toLowerCase()??null;
  const brand=local&&UPI_ALIAS.get(local)||null;
  const handleHint=local?.replace(/\.(?:paytm|okaxis|okicici|okhdfcbank|oksbi|ybl|ibl|axl|upi)\d*$/i,'')
    .replace(/\d+$/,'').replace(/[._-]+/g,' ').trim()??(alternate?'jpsl':null);
  const hint=handleHint&&/^[a-z][a-z ]{1,60}$/i.test(handleHint)&&!UPI_NOISE.test(handleHint)?handleHint:null;
  const handleIndex=handle?tokens.indexOf(handle):-1;
  const purposeTokens=handleIndex>=0?tokens.slice(handleIndex+1):actionable;
  const purpose=purposeTokens.map(t=>t.match(UPI_PURPOSE)?.[0]).find(Boolean)||null;
  const parties=actionable.filter(t=>t!==handle&&t!==alternate&&(!purpose||!UPI_PURPOSE.test(t))&&
    (handleIndex<0||tokens.indexOf(t)<handleIndex)&&/^[\p{L}\p{M}][\p{L}\p{M} .&'’()-]{1,79}$/u.test(t)&&!UPI_NOISE.test(t));
  const payee=parties.length===1?parties[0]:null;
  const explicitMerchant=Boolean(payee&&(tokens.some(t=>/^(?:P2M|MERCHANT|BILLER)$/i.test(t))||MCH.test(payee)));
  return {brand,payee,purpose,explicitMerchant,hint,direction,handleKey:handle&&local&&!/^\d+$/.test(local)&&handle.split('@')[1]?handle.toLowerCase():null};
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
  const upi=parseUpiNarration(raw);
  if(upi?.purpose&&!/\d/.test(upi.purpose))return {merchant:upi.purpose,rail:'bank_event'};
  if(upi?.brand)return {merchant:upi.brand,rail:'commercial_transfer'};
  if(upi?.explicitMerchant&&upi.payee){const merchant=cleanMerchant(upi.payee);if(merchant)return {merchant,rail:'commercial_transfer'};}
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
  if(!kind||!['debit','credit'].includes(row.direction)||hasGenuineDirectionConflict(row.original,row.direction))return false;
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
