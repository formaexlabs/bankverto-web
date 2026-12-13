// Privacy-minimized legacy semantic cues for narrow-consent processing. Expanded-consent AI classification is owned by semantic-enrichment.mjs; no financial field extraction here.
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
  Object.freeze({id:31,name:'Business Purchases',kind:'expense'}),
  Object.freeze({id:32,name:'Office & Packaging Supplies',kind:'expense'}),
  Object.freeze({id:33,name:'Personal Transfer',kind:'transfer'}),
  Object.freeze({id:34,name:'Suspense / Party Ledger',kind:'transfer'}),
]);
export const AI_CATEGORY_KINDS=Object.freeze(Object.fromEntries(CANONICAL_CATEGORIES.map(c=>[c.name,c.kind])));

// Only explicit contradictory posted-action markers, never secondary TAX/FEE words.
export function hasGenuineDirectionConflict(raw,direction,explicitSourceConflict=false){
  const text=String(raw??'').normalize('NFKC').trim();
  const upi=parseUpiNarration(text);
  if(upi?.directionConflict||upi?.direction&&['credit','debit'].includes(direction)&&upi.direction!==direction)return true;
  if(direction==='credit'&&/\b(?:INT(?:EREST)?\s*:|INT\.?\s*PD|INTEREST CREDITED|DIVIDEND RECEIPT|REFUND CREDIT|REVERSAL CREDIT)\b/i.test(text))return false;
  if(direction==='credit')return explicitSourceConflict||/^(?:ATM[ /-]+WDL|CASH WITHDRAWAL|DEBIT CARD FEE|SMS(?: ALERT)? CHARGES?)\b/i.test(text);
  if(direction==='debit')return explicitSourceConflict||/^(?:(?:\d{6,18}[: ]+)?INT\.?\s*PD|INTEREST CREDITED|SALARY CREDIT)\b/i.test(text);
  return false;
}
// UPI structure only: no financial inference, and no VPA, RRN or phone
// number leaves this parser. A handle-derived display hint is not a legal name.
const upiStart=/^(?:(?:TO|BY) TRANSFER[- :]+)?(?:UPI(?:AB|AR)?|BHIM)(?=[\s/|:_-])/i;
const upiNoise=/^(?:upi|bhim|dr|cr|debit|credit|p2p|p2m|merchant|biller|collect|payment|transfer|sent|received|na|n a|none|self|unknown|not available|ok|thanks|misc|other|payment from phonepe|sent using paytm|paid via cred|google pay|gpay|paytm|phonepe|hdfc|icic|icici|sbin|sbi|utib|axis|kkbk|kotak|yesb|ybl|idfb|indb|fdrl|cnrb|barb|punb|uboi|airp|jio|kvbl|sib|[a-z]{4}0[a-z0-9]{6})$/i;
const publicAliases=[
  [/^(zepto(?:online|marketplace)?)$/i,'Zepto'],[/^(swiggy(?:instamart)?)$/i,null],
  [/^zomato(?:onlineord(?:er)?\d*)?$/i,'Zomato'],[/^zerodhabroking(?:signu(?:p)?)?\d*$/i,'Zerodha Broking'],[/^(airtel(?:prepaid|postpaid|payments)?)$/i,'Airtel'],
  [/^(cred(?:[.]club)?)$/i,'CRED'],[/^(amazon(?:pay|india)?)$/i,'Amazon'],
  [/^(flipkart)$/i,'Flipkart'],[/^(netflix)$/i,'Netflix'],[/^(bookmyshow)$/i,'BookMyShow'],
  [/^(uber)$/i,'Uber'],[/^(blinkit)$/i,'Blinkit'],[/^(bigbasket)$/i,'BigBasket'],
  [/^(jio(?:recharge|fiber)?)$/i,'Jio'],[/^(bsnl)$/i,'BSNL'],
];
// Only explicit, bounded economic-purpose phrases are forwarded, never the
// free-form memo itself. The returned evidence must occur in the raw source.
const purposePatterns=[
  [/^(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monthly)\s+)?(rent)(?:\s+(?:payment|paid))?$/i,'Rent'],
  [/^(?:(?:school|college|tuition|university|education|semester(?:\s+\d{1,2})?)\s+)(fees?)(?:\s+(?:payment|paid))?$/i,'Education fees'],
  [/^(?:(?:electricity|water|gas|internet|broadband|utility|mobile)\s+)(bill|recharge)(?:\s+(?:payment|paid))?$/i,'Utility bill'],
  [/^(grocery|groceries)(?:\s+(?:purchase|payment))?$/i,'Groceries'],
  [/^(?:online\s+)?(shopping)(?:\s+payment)?$/i,'Shopping'],
  [/^(?:loan\s+)?(emi|loan repayment)$/i,'Loan EMI'],
  [/^(insurance premium)(?:\s+payment)?$/i,'Insurance premium'],
  [/^(?:software\s+)?(subscription)(?:\s+(?:payment|renewal))?$/i,'Subscription'],
  [/^(medical bill|hospital bill|doctor fees|pharmacy purchase)$/i,'Healthcare'],
  [/^(salary|payroll|reimbursement|refund)(?:\s+(?:payment|received))?$/i,null],
];
function sourceName(value){
  return /^[\p{L}\p{M}][\p{L}\p{M} .&'’()-]{1,79}$/u.test(value)&&
    !upiNoise.test(value)&&!/\b(?:failed|pending|declined|cancelled|requested|refund|reversal)\b/i.test(value)?value:null;
}
export function parseUpiNarration(raw){
  const text=String(raw??'').normalize('NFKC').replace(/\bU\s*\r?\n\s*PI\b/gi,'UPI').replace(/\s+/g,' ').trim();
  if(!upiStart.test(text))return null;
  const body=text.replace(upiStart,'').replace(/^[\s/|:_-]+/,'');
  // Strip complete clock times before splitting colon-delimited bank records.
  // Do not split VPA local parts on '-'.
  const stripped=body.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g,'');
  const fields=/[/|:]/.test(stripped)?stripped.split(/[/|:]/):stripped.split(/\s*-\s*(?=(?:DR|CR|\d{10,18})\b)|(?<=\b(?:DR|CR|\d{10,18}))\s*-\s*/i);
  const tokens=fields.map(x=>x.trim()).filter(Boolean);
  const directions=new Set(tokens.filter(x=>/^(?:dr|cr|debit|credit)$/i.test(x)).map(x=>/^(?:cr|credit)$/i.test(x)?'credit':'debit'));
  const directionConflict=directions.size>1;
  const direction=directions.size===1?[...directions][0]:null;
  const blocked=/(?:^|[/|\s])(?:failed|pending|declined|cancelled|canceled|requested|refund(?:ed)?|reversal|reversed|cradj|dradj|cashback|lite|auto[- ]?pay|settlement|credit line)(?=$|[/|\s])/i.test(body);
  const handleIndex=tokens.findIndex(x=>/^[\p{L}\p{N}._+-]+@[\p{L}\p{N}.-]*$/u.test(x));
  const handle=handleIndex<0?null:tokens[handleIndex];
  const local=handle?.split('@')[0]??null;
  const cleanedLocal=local?.replace(/\.(?:paytm|ok(?:axis|icici|hdfcbank|sbi)|ybl|ibl|axl|upi|icici|hdfc|sbi|jio|fbl|kotak|pingpay)\d*$/i,'')??null;
  const publicAlias=cleanedLocal&&publicAliases.find(([pattern])=>pattern.test(cleanedLocal));
  const commercial=publicAlias?(publicAlias[1]??(/^swiggyinstamart$/i.test(cleanedLocal)?'Swiggy Instamart':'Swiggy')):null;
  // Use only a canonical public merchant name in AI input, never the local
  // part as an identity. Unknown handles remain local, including number VPAs.
  const merchantEvidence=commercial?cleanedLocal:null;
  const candidateHint=cleanedLocal?.replace(/\d+$/,'').replace(/[._-]+/g,' ').trim();
  const handleHint=candidateHint&&/[\p{L}]/u.test(candidateHint)&&sourceName(candidateHint)?candidateHint:null;
  const candidates=tokens.flatMap((token,index)=>{
    if(index===handleIndex||upiNoise.test(token)||/^\d{1,2}:\d{2}(?::\d{2})?$/.test(token)||/^\d+$/.test(token)||token.includes('@'))return [];
    if(/^[a-z]{4}0[a-z0-9]{6}$/i.test(token))return [];
    return [{token,index}];
  });
  const last=candidates.at(-1);
  const purposes=[];
  for(const {token,index} of candidates){
    for(const [pattern,meaning] of purposePatterns){
      const match=token.match(pattern);
      if(match){purposes.push({index,input:meaning??match[1],evidence:match[1]});break;}
    }
  }
  if(!purposes.length&&last&&handleIndex>=0&&last.index>handleIndex&&sourceName(last.token)&&/\s/.test(last.token))
    purposes.push({index:last.index,input:last.token,evidence:last.token});
  const ambiguousPurpose=new Set(purposes.map(p=>p.input.toLowerCase())).size>1;
  const purpose=ambiguousPurpose?null:purposes[0]??null;
  const candidateNames=candidates.filter(({token,index})=>
    !purposes.some(p=>p.index===index)&&(handleIndex<0||index<handleIndex)&&sourceName(token));
  const name=candidateNames[0]?.token??null;
  // Multiple unexplained fields could encode another purpose. Do not reuse
  // categories automatically across these layouts, even with the same VPA.
  const reuseAmbiguous=ambiguousPurpose||candidateNames.length>1||
    candidates.some(({index})=>handleIndex>=0&&index>handleIndex&&!purposes.some(p=>p.index===index));
  const explicitCommercial=Boolean(name&&(tokens.some(token=>/^(?:p2m|merchant|biller)$/i.test(token))||/\b(?:marketplace|supermarket|stores?|shop|restaurant|pharmacy|limited|ltd|llp|inc|corp|services|college|school|hospital|utility|telecom)\b/i.test(name)));
  const possibleBusinessHint=!commercial&&!name&&handleHint&&cleanedLocal&&!/\d/.test(cleanedLocal)&&
    (tokens.some(token=>/^(?:p2m|merchant|biller)$/i.test(token))||/^(?:[\p{L}]{3,})(?:online|marketplace|supermarket|store|stores|shop|restaurant|pharmacy|services|telecom|college|school|hospital|recharge)$/iu.test(cleanedLocal))?handleHint:null;
  return {direction,directionConflict,blocked,reuseAmbiguous,payee:commercial||name,handleHint:commercial||name?null:handleHint,
    commercial:commercial||(explicitCommercial?name:null)||possibleBusinessHint,
    merchantEvidence:merchantEvidence||(explicitCommercial?name:null)||(possibleBusinessHint?cleanedLocal:null),
    publicMerchant:Boolean(publicAlias),commercialUnverified:Boolean(possibleBusinessHint),purpose,hasHandle:handle!==null,
    // Preserve source-printed post-handle context for the consented contextual
    // model. This is not a purpose classifier, and never returns the handle.
    memoContext:handleIndex>=0?candidates.filter(({index})=>index>handleIndex).map(({token})=>token).join(' / ')||null:null};
}

// Only a complete unique VPA can identify matching review rows. This is a
// local UI key, not model input, a legal name, or a cross-workspace rule.
export function upiReviewIdentity(raw,direction){
  const parsed=parseUpiNarration(raw);
  if(!parsed||parsed.blocked||parsed.reuseAmbiguous||hasGenuineDirectionConflict(raw,direction))return null;
  const tokens=String(raw??'').normalize('NFKC').replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g,'').split(/[/|:]/).map(v=>v.trim());
  const handles=tokens.filter(v=>/^[\p{L}\p{N}._+-]{2,80}@[\p{L}\p{N}.-]{2,40}$/u.test(v));
  if(handles.length!==1)return null;
  return handles[0].toLowerCase();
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
  const upi=parseUpiNarration(source);
  if(upi?.directionConflict)return null;
  if(upi?.publicMerchant&&!upi.blocked)return {merchant:upi.commercial,rail:'commercial_transfer'};
  const fields=source.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g,'').split(/\s*[/|:]\s*/).map(compact).filter(Boolean);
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
  if(!candidate||!row||!Number.isInteger(candidate.index)||candidate.index<0||hasGenuineDirectionConflict(row.original,row.direction))return false;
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
