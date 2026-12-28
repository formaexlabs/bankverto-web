// Gemma/GLM semantic orchestration for descriptions, categories and contextual hints. Source amounts, directions, balances, and dates remain immutable.
import {AI_CATEGORY_KINDS,CANONICAL_CATEGORIES,parseUpiNarration,hasGenuineDirectionConflict} from './transaction-intelligence.mjs';

export const TRANSACTION_KINDS=Object.freeze(['merchant_purchase','bank_event','financial_obligation','investment','tax_or_govt','income','refund_or_reversal','cash','transfer','p2p_transfer','unknown']);
const generic=/^(?:transaction|payment|debit|credit|unknown|other|uncategorized|needs review|transaction needs review|n\/a|none|null|undefined)$/i;
const compact=value=>String(value??'').normalize('NFKC').replace(/\s+/g,' ').trim();

export const categorySlug=name=>String(name??'').normalize('NFKC').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const compactCategoryKey=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'');
const compactCategoryKeyNoAnd=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/&/g,'').replace(/\band\b/g,'').replace(/[^a-z0-9]+/g,'');
const CATEGORY_ALIASES=new Map([
  ['fooddining','Food & Dining'],
  ['dining','Food & Dining'],
  ['restaurants','Food & Dining'],
  ['grocery','Groceries'],
  ['softwaresaas','Software & SaaS'],
  ['saas','Software & SaaS'],
  ['software','Software & SaaS'],
  ['taxesgovt','Taxes & Government'],
  ['taxgovernment','Taxes & Government'],
  ['taxes','Taxes & Government'],
  ['tax','Taxes & Government'],
  ['salarypayroll','Salary & Payroll'],
  ['salary','Salary & Payroll'],
  ['payroll','Salary & Payroll'],
  ['transfer','Transfers'],
  ['p2p','Transfers'],
  ['p2ptransfer','Transfers'],
  ['loanemi','Loans & EMIs'],
  ['loans','Loans & EMIs'],
  ['emi','Loans & EMIs'],
  ['feescharges','Fees & Charges'],
  ['bankfees','Fees & Charges'],
  ['bankcharges','Fees & Charges'],
  ['refundsreversals','Refunds & Reversals'],
  ['refund','Refunds & Reversals'],
  ['reversal','Refunds & Reversals'],
  ['atmcash','Cash & ATM'],
  ['atm','Cash & ATM'],
  ['cashwithdrawal','Cash & ATM'],
  ['creditcardpayment','Credit Card Payments'],
  ['creditcard','Credit Card Payments'],
  ['investment','Investments'],
  ['brokerage','Investments'],
  ['homemaintenance','Home & Maintenance'],
  ['businessclientreceipts','Business & Client Receipts'],
  ['dividendsreturns','Dividends & Returns'],
]);

export function categoryNameFromSlug(slug,catalogue=CANONICAL_CATEGORIES){
  if(typeof slug!=='string'||!slug.trim())return null;
  const raw=slug.trim().toLowerCase();
  const exact=catalogue.find(category=>categorySlug(category.name)===raw||category.name.toLowerCase()===raw);
  if(exact)return exact.name;
  const key=compactCategoryKey(raw);
  const keyNoAnd=compactCategoryKeyNoAnd(raw);
  const aliased=CATEGORY_ALIASES.get(key)??CATEGORY_ALIASES.get(keyNoAnd);
  if(aliased){
    const match=catalogue.find(category=>category.name===aliased);
    if(match)return match.name;
  }
  return catalogue.find(category=>compactCategoryKey(category.name)===key||compactCategoryKeyNoAnd(category.name)===keyNoAnd)?.name??null;
}

// Identifier minimization is not anonymization: plain-text names and addresses
// can still occur in arbitrary narrations. Do not enable the new external
// request path until its consent and privacy contract has been reviewed.
export function minimizeNarrationForAi(raw){
  if(typeof raw!=='string')return null;
  const text=compact(raw).slice(0,1500)
    .replace(/\b[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]*/gu,' [HANDLE] ')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi,' ')
    .replace(/\b(?:RZP|RAZORPAY)\s*\*\s*/gi,' [GATEWAY:Razorpay] ')
    .replace(/\b(?:PYU|PAYU)\s*\*\s*/gi,' [GATEWAY:PayU] ')
    .replace(/\b(?:CASHFREE)\s*\*\s*/gi,' [GATEWAY:Cashfree] ')
    .replace(/\b(?:BPPY|BILLDESK)\s*\*\s*/gi,' [GATEWAY:BillDesk] ')
    .replace(/\b(?:STRIPE)\s*\*\s*/gi,' [GATEWAY:Stripe] ')
    .replace(/\b(?:SQ)\s*\*\s*/gi,' [GATEWAY:Square] ')
    .replace(/\b(?:TST)\s*\*\s*/gi,' [GATEWAY:Toast] ')
    .replace(/\b(?:PP|PAYPAL)\s*\*\s*/gi,' [GATEWAY:PayPal] ')
    .replace(/\b(?:ADYEN|CKO|WPY|SP|PAY)\s*\*\s*/gi,' [GATEWAY] ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g,' ')
    .replace(/\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\b/g,' ')
    .replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s\-/]?\d{2,4}\b/gi,' ')
    .replace(/\b(?:[A-Z]{4}0[A-Z0-9]{6}|[A-Z]{2}\d{2}[A-Z0-9]{10,30})\b/gi,' ')
    .replace(/\bCARD\s*(?:NO\.?\s*)?[0-9X*]{4,14}(\d{4})\b/gi,'CARD ••••$1')
    .replace(/\b(?:UTR|RRN|REF(?:ERENCE)?|TXN(?: ID)?|ACCOUNT(?: NO)?|CARD NO|ACCT)\s*[:=#-]\s*[A-Z0-9-]+/gi,' ')
    .replace(/\b([A-Z]{2,12}(?:FEE|CHG|CHRG|CHARGES?|EMI|INT|CR|DR))\d{2,4}\b/g,'$1 ')
    .replace(/\b(CARD ••••\d{4})\b|\d{4,}/g,(_,kept)=>kept||' ')
    .replace(/(?:\d[\s-]*){6,}/g,' ')
    .replace(/\b(CARD ••••\d{4})\b|\d+(?:[.,]\d+)*/g,(_,kept)=>kept||' ')
    .replace(/[*]{2,}[A-Z0-9-]*/gi,' ')
    .replace(/\/(ORDP|BENM|REMI)\//gi,' $1: ')
    .replace(/[/|]+/g,' / ');
  const clean=compact(text).replace(/(?:\s*\/\s*){2,}/g,' / ').replace(/^\/\s*|\s*\/$/g,'').trim().slice(0,240);
  return /\p{L}/u.test(clean)?clean:null;
}

const ACRONYMS=new Set(['UPI','IMPS','NEFT','RTGS','NACH','BBPS','POS','ATM','HDFC','ICICI','SBI','AXIS','KOTAK','IDFC','AWS','GST','TDS','TCS','ITNS','LIC','EMI','SIP','PAN','TAN','DIN','LLP','PVT','LTD','INC','CORP','SAAS','API','AI','USD','INR','EUR','GBP','P2P']);
const LEGAL_SUFFIX_RE=/(?:\s*,?\s*\b(?:private\s+limited|pvt\.?\s*ltd\.?|limited|ltd\.?|llp|inc\.?|corp\.?))+$/i;

function toSmartTitleCase(text){
  return text.replace(/\b([A-Za-z][A-Za-z'’-]*)\b/g,(word)=>{
    const upper=word.toUpperCase();
    if(ACRONYMS.has(upper))return upper;
    return word[0].toUpperCase()+word.slice(1).toLowerCase();
  });
}

function normalizeDisplayCase(text){
  const letters=text.replace(/[^A-Za-z]/g,'');
  if(letters.length>=4&&letters===letters.toUpperCase()){
    return toSmartTitleCase(text);
  }
  return text;
}

export function safeSemanticTitle(value,maxLength=72){
  if(typeof value!=='string'||/[\p{Cc}\p{Cf}@<>\\|]/u.test(value))return null;
  const normalized=value.replace(/\s*\/\s*/g,' · ');
  const title=normalizeDisplayCase(compact(normalized));
  if(title.length<2||title.length>maxLength||/\d{4,}|(?:\d[ -]*){6,}/.test(title)||generic.test(title))return null;
  if(!/\p{L}/u.test(title))return null;
  return title;
}

function normalizeCounterpartyName(value){
  const base=safeSemanticTitle(value);
  if(!base)return null;
  const stripped=compact(base.replace(LEGAL_SUFFIX_RE,''));
  return stripped.length>=2?stripped:base;
}

const BARE_GATEWAY_RE=/^(?:razorpay(?:\s+software\s+pvt\.?\s*ltd\.?)?|payu(?:\s+payments)?|cashfree(?:\s+payments)?|billdesk|ccavenue|paytm\s+payment\s+gateway)$/i;
const CASHFLOW_TYPES=new Set(['income','expense','investment_saving','debt_repayment','transfer_neutral']);
const CA_VOUCHER_TYPES=new Set(['Payment','Receipt','Contra']);

function safeDualLensText(value,maxLength=80,{rejectLongDigits=true}={}){
  if(typeof value!=='string'||/[\p{Cc}\p{Cf}@<>\\|]/u.test(value))return null;
  const text=compact(value);
  if(text.length<2||text.length>maxLength||generic.test(text))return null;
  if(rejectLongDigits&&/\d{6,}/.test(text))return null;
  return /\p{L}/u.test(text)?text:null;
}

const CANONICAL_RAILS=new Map([
  ['upi','upi'],['imps','imps'],['neft','neft'],['rtgs','rtgs'],['nach','nach'],
  ['nach / autopay','nach'],['bbps','bbps'],['card','card'],['card pos','card'],
  ['card online','card'],['atm','atm'],['atm / cash','atm'],['cheque','cheque'],
  ['ach','ach'],['wire','wire'],['swift / wire','wire'],['sepa','sepa'],
  ['faster payments','faster_payments'],['bacs','bacs'],['direct debit','direct_debit'],
  ['standing order','standing_order'],['pix','pix'],['interac','interac'],
  ['paynow','paynow'],['zelle','zelle'],['internet banking','internet_banking'],
  ['interest','interest'],['bank system','bank_adjustment'],['other','other'],
]);

function normalizeCanonicalRail(value){
  const raw=compact(value).toLowerCase();
  if(!raw)return null;
  if(CANONICAL_RAILS.has(raw))return CANONICAL_RAILS.get(raw);
  if(raw.includes('upi'))return 'upi';
  if(raw.includes('imps'))return 'imps';
  if(raw.includes('neft'))return 'neft';
  if(raw.includes('rtgs'))return 'rtgs';
  if(raw.includes('nach')||raw.includes('autopay'))return 'nach';
  if(raw.includes('bbps'))return 'bbps';
  if(raw.includes('card')||raw.includes('pos'))return 'card';
  if(raw.includes('atm')||raw.includes('cash'))return 'atm';
  if(raw.includes('cheque')||raw.includes('check'))return 'cheque';
  if(raw.includes('swift')||raw.includes('wire'))return 'wire';
  if(raw.includes('sepa'))return 'sepa';
  if(raw.includes('direct debit'))return 'direct_debit';
  if(raw.includes('ach'))return 'ach';
  if(raw.includes('interest'))return 'interest';
  if(raw.includes('bank'))return 'bank_adjustment';
  return 'other';
}

function diagnoseSemanticTitle(value,maxLength=200){
  if(value===undefined||value===null)return 'field:clean_description/rule:missing';
  if(typeof value!=='string')return 'field:clean_description/rule:bad_type';
  if(/[\p{Cc}\p{Cf}@<>\\|]/u.test(value))return 'field:clean_description/rule:forbidden_chars';
  const normalized=value.replace(/\s*\/\s*/g,' · ');
  const title=normalizeDisplayCase(compact(normalized));
  if(title.length<2)return 'field:clean_description/rule:too_short';
  if(title.length>maxLength)return 'field:clean_description/rule:too_long';
  if(/\d{4,}|(?:\d[ -]*){6,}/.test(title))return 'field:clean_description/rule:digits';
  if(generic.test(title))return 'field:clean_description/rule:generic';
  if(!/\p{L}/u.test(title))return 'field:clean_description/rule:no_letters';
  return null;
}

// Static, PII-free diagnostic token explaining why validateSemanticObject rejected an item.
export function diagnoseSemanticObjectFailure(candidate,row,index){
  if(!candidate||typeof candidate!=='object'||Array.isArray(candidate))return 'field:item/rule:bad_object';
  if(!Number.isInteger(index)||!row||!['debit','credit'].includes(row.direction))return 'field:row/rule:bad_direction';
  const titleIssue=diagnoseSemanticTitle(candidate.clean_description,200);
  if(titleIssue)return titleIssue;
  if(candidate.confidence===undefined||candidate.confidence===null)return 'field:confidence/rule:missing';
  if(typeof candidate.confidence!=='number'||!Number.isFinite(candidate.confidence))return 'field:confidence/rule:bad_type';
  if(candidate.confidence<0||candidate.confidence>1)return 'field:confidence/rule:out_of_range';
  return 'field:item/rule:invalid_semantic_item';
}

// Workers AI is authoritative for semantic fields. This boundary checks only
// schema, taxonomy membership, direction compatibility, and safe presentation
// text; it deliberately does not require local keywords to echo the narration.
export function validateSemanticObject(candidate,row,index,model,catalogue=CANONICAL_CATEGORIES){
  if(!candidate||typeof candidate!=='object'||!Number.isInteger(index)||!row||!['debit','credit'].includes(row.direction))return null;
  let category=categoryNameFromSlug(candidate.category_slug,catalogue);
  let entry=category?catalogue.find(item=>item.name===category):null;
  let directionMismatch=false;
  if(entry&&entry.kind!=='transfer'&&((entry.kind==='expense'&&row.direction!=='debit')||(entry.kind==='income'&&row.direction!=='credit'))){
    category=null;
    entry=null;
    directionMismatch=true;
  }
  const title=safeSemanticTitle(candidate.clean_description,200);
  const counterparty=candidate.merchant_name===null?null:normalizeCounterpartyName(candidate.merchant_name);
  const confidence=typeof candidate.confidence==='number'&&Number.isFinite(candidate.confidence)&&candidate.confidence>=0&&candidate.confidence<=1?candidate.confidence:null;
  if(!title||confidence===null)return null;
  const bareGateway=Boolean(counterparty&&BARE_GATEWAY_RE.test(counterparty));
  const intent=typeof candidate.transaction_intent==='string'?compact(candidate.transaction_intent).slice(0,48):null;
  const isP2p=intent==='P2P Transfer';
  let p2pReviewOverride=false;
  if(!category&&isP2p){
    const preferredP2p=row.workspaceType==='ca'
      ?catalogue.find(item=>item.name==='Suspense / Party Ledger')
      :row.workspaceType==='personal'
        ?catalogue.find(item=>item.name==='Personal Transfer')
        :null;
    const transferEntry=preferredP2p||catalogue.find(item=>item.name==='Transfers'&&item.kind==='transfer');
    if(transferEntry){
      category=transferEntry.name;
      entry=transferEntry;
      if(row.workspaceType==='ca')p2pReviewOverride=true;
    }
  }
  const needsReview=p2pReviewOverride||directionMismatch||bareGateway||candidate.needs_review===true||confidence<0.85;
  const reviewReason=(needsReview||confidence<0.6)&&typeof candidate.review_reason==='string'?compact(candidate.review_reason).slice(0,180):bareGateway?'Payment gateway without merchant detail':null;
  const kind=isP2p?'p2p_transfer':entry?.kind==='transfer'?'transfer':entry?.kind==='income'?'income':category?'merchant_purchase':'unknown';
  const paymentRail=normalizeCanonicalRail(candidate.payment_rail);
  const purposeContext=safeDualLensText(candidate.purpose_context,180);
  const rawPersonal=candidate.personal&&typeof candidate.personal==='object'?candidate.personal:null;
  const cashflowType=rawPersonal&&typeof rawPersonal.cashflow_type==='string'&&CASHFLOW_TYPES.has(rawPersonal.cashflow_type.trim())?rawPersonal.cashflow_type.trim():null;
  const subcategory=rawPersonal?safeDualLensText(rawPersonal.subcategory,80):null;
  const isSubscription=rawPersonal&&typeof rawPersonal.is_subscription==='boolean'?rawPersonal.is_subscription:null;
  const rawCa=candidate.ca&&typeof candidate.ca==='object'?candidate.ca:null;
  const voucherType=rawCa&&typeof rawCa.voucher_type==='string'&&CA_VOUCHER_TYPES.has(rawCa.voucher_type.trim())?rawCa.voucher_type.trim():null;
  const tallyPrimaryGroup=rawCa?safeDualLensText(rawCa.tally_primary_group,80,{rejectLongDigits:false}):null;
  const suggestedLedger=rawCa?safeDualLensText(rawCa.suggested_ledger,120):null;
  const complianceTags=rawCa&&Array.isArray(rawCa.compliance_tags)
    ? [...new Set(rawCa.compliance_tags.map(tag=>safeDualLensText(tag,48,{rejectLongDigits:false})).filter(Boolean))].slice(0,10)
    : [];
  return {
    index,kind,category,categorySlug:category?categorySlug(category):null,title,counterparty,isP2p,confidence,evidence:null,reviewReason,needsReview,model,
    transactionIntent:intent,paymentRail,purposeContext,
    personal:{cashflowType,subcategory,isSubscription},
    ca:{voucherType,tallyPrimaryGroup,suggestedLedger,complianceTags},
  };
}

// Require source evidence but not a category-specific word dictionary.
// Evidence is a contiguous phrase that survives redaction and occurs in source.
export function validateClassificationProposal(candidate,row){
  if(!candidate||!row||!Number.isInteger(candidate.index)||candidate.index<0||!['debit','credit'].includes(row.direction))return null;
  const kind=TRANSACTION_KINDS.includes(candidate.kind)?candidate.kind:'unknown';
  const isP2p=candidate.is_p2p===true||kind==='p2p_transfer';
  const confidence=typeof candidate.confidence==='number'&&Number.isFinite(candidate.confidence)&&candidate.confidence>=0&&candidate.confidence<=1?candidate.confidence:null;
  const evidence=typeof candidate.evidence==='string'?compact(candidate.evidence):'';
  if(evidence.length<2||evidence.length>100||/[\d@<>/\\|:\[\]]/.test(evidence)||generic.test(evidence)||
     !compact(row.scrubbedNarration).toLowerCase().includes(evidence.toLowerCase())||
     !compact(row.original).toLowerCase().includes(evidence.toLowerCase()))return null;
  // Accept only exact catalogue labels, or the exact label plus its matching
  // economic-kind annotation from a semantic provider response (Gemma/GLM path).
  const printedCategory=typeof candidate.category==='string'?candidate.category.trim():'';
  const annotated=/^(.+) \((expense|income|transfer)\)$/.exec(printedCategory);
  const canonical=Object.hasOwn(AI_CATEGORY_KINDS,printedCategory)?printedCategory:
    annotated&&Object.hasOwn(AI_CATEGORY_KINDS,annotated[1])&&AI_CATEGORY_KINDS[annotated[1]]===annotated[2]?annotated[1]:null;
  const economicKind=canonical?AI_CATEGORY_KINDS[canonical]:null;
  const category=!isP2p&&candidate.is_p2p===false&&kind!=='unknown'&&economicKind&&
    (economicKind==='transfer'||(economicKind==='income'&&row.direction==='credit')||(economicKind==='expense'&&row.direction==='debit'))?canonical:null;
  if(row.possibleAdjustment===true)return {index:candidate.index,kind:'refund_or_reversal',category:null,title:'Possible bank adjustment',counterparty:null,isP2p:false,confidence:null,evidence,needsReview:true};
  const title=safeSemanticTitle(candidate.title);
  const counterparty=safeSemanticTitle(candidate.counterparty);
  if(!category&&!title)return null;
  return {index:candidate.index,kind,category,title,counterparty,isP2p,confidence,evidence,needsReview:!category||isP2p||confidence===null||confidence<0.85};
}

// References stay in-process; only propose a relation when an explicit adjustment
// marker identifies one of two unique, equal-magnitude transactions. No financial
// mutation, no assumption that all repeated account numbers are transaction IDs.
export function linkStatementAdjustments(rows){
  const candidates=new Map();
  const marker=/^(?:CRA|REV(?:ERSAL)?|REFUND|ADJUSTMENT|ADJ|CBK|CHBK|RET|DISP)(?:[ /:-]|$)/i;
  const reference=/^(?:CRA|REV(?:ERSAL)?|REFUND|ADJUSTMENT|ADJ|CBK|CHBK|RET|DISP|UPI|IMPS|NEFT|RTGS|ACH|SEPA|WIRE|SWIFT|PIX|ZELLE|INTERAC)[ /:-]+(?:(?:UPI|IMPS|NEFT|RTGS|ACH|SEPA|WIRE|SWIFT|PIX|ZELLE|INTERAC)[ /:-]+)?(\d{8,18})(?=[ /:-]|$)/i;
  const magnitude=value=>typeof value==='string'&&/^[+-]?\d+(?:\.\d{1,4})?$/.test(value)?value.replace(/^[+-]/,'').replace(/^0+(?=\d)/,'').replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,''):null;
  for(const [index,row] of rows.entries()){
    const raw=String(row?.narration??row?.original??row?.description??'');
    const match=reference.exec(raw);
    if(!match)continue;
    const group=candidates.get(match[1])??[];
    group.push({index,adjustment:marker.test(raw),amount:magnitude(row.amount),currency:row.currency,direction:row.direction});
    candidates.set(match[1],group);
  }
  const links=new Map();
  for(const group of candidates.values()){
    if(group.length!==2)continue;
    const [a,b]=group;
    if(a.adjustment===b.adjustment||a.amount===null||a.amount==='0'||a.amount!==b.amount||!a.currency||a.currency!==b.currency||
      !['credit','debit'].includes(a.direction)||!['credit','debit'].includes(b.direction)||a.direction===b.direction)continue;
    const adjustment=a.adjustment?a:b, original=a.adjustment?b:a;
    links.set(adjustment.index,{linkedIndex:original.index,kind:'possible_adjustment'});
  }
  return links;
}

// Keep the original evidence string separate from the model-friendly signature.
// Handle-local parts remain masked, even when they resemble a commercial brand.
export function normalizeNarrationSignature(raw){
  const cleaned=minimizeNarrationForAi(raw);
  if(!cleaned)return null;
  return compact(cleaned.replace(/\b([A-Z]{2,12})(FEES?|CHG|CHRG|CHARGES?|EMI|INT|TAX|TDS|GST|REV|ADJ|WDL|DEP|PMT|CR|DR)\b/g,(whole,stem,suffix)=>
    /^(?:COF|TOF|PR|PO|PA|SA|HI|MI|TI|LI|WI|ST|CH|GR|BR|TR|DR|CL|PL|FL|SP|SK|CR|FR)$/i.test(stem)?whole:stem+' '+suffix)
    .replace(/\bto\b(?=\s*$)/gi,' ').replace(/\s*\/\s*$/,'')).slice(0,180)||null;
}
const railOnly=/^(?:upi|bhim|neft|imps|rtgs|ach|nach|sepa|pix|wire|zelle|interac|pos|prcr|card|transfer|payment|debit|credit|dr|cr|handle|to|from|p2p|p2m)$/i;
function localEvidence(raw,scrubbed){
  // Prefer the longest unchanged non-generic source phrase. An anchor establishes
  // provenance, not certainty that the classifier's economic interpretation is true.
  const candidates=compact(scrubbed).split(/[/|:\[\]]+/).flatMap(part=>{
    const words=part.trim().match(/[\p{L}\p{M}][\p{L}\p{M}.'’&-]*/gu)||[];
    return [part.trim(),...words].filter(x=>x.length>=2&&x.length<=100&&/\p{L}/u.test(x)&&!/[\d@<>/\\|:\[\]]/.test(x)&&!x.split(/\s+/).every(w=>railOnly.test(w))&&compact(raw).toLowerCase().includes(x.toLowerCase()));
  });
  return candidates[0]??null;
}
export function deduplicateForEnrichment(rows,{contextual=false}={}){
  const groups=new Map();
  // Preserve repeated opaque tokens as batch-local aliases only. No identity,
  // reference, date or amount is transmitted, and equality is not a ledger link.
  const tokens=new Map(),rowTokens=new Map();
  if(contextual){
    for(const [index,row] of rows.entries()){
      const raw=String(row?.rawNarration??'').normalize('NFKC');
      // Apply opaque equality aliases to both long numeric identifiers and
      // complete handles. Neither the raw identifier nor a stable hash leaves
      // the worker. Equality is context, never an asserted relationship.
      const values=[...new Set([
        ...(raw.match(/\b\d{8,18}\b/g)??[]).map(value=>'n:'+value),
        ...(raw.match(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+/gu)??[]).map(value=>'h:'+value.toLowerCase()),
      ])];
      rowTokens.set(index,values);
      for(const value of values)tokens.set(value,(tokens.get(value)??0)+1);
    }
  }
  const aliases=new Map([...tokens].filter(([,count])=>count>1).map(([value],i)=>[value,'T'+(i+1)]));
  for(const [index,row] of rows.entries()){
    if(!row||!['credit','debit'].includes(row.direction)||(!contextual&&row.possibleAdjustment))continue;
    const upi=parseUpiNarration(row.rawNarration);
    if(!contextual&&(hasGenuineDirectionConflict(row.rawNarration,row.direction)||upi?.blocked&&/\b(?:failed|pending|declined|cancelled|canceled|requested)\b/i.test(row.rawNarration)))continue;
    // A source-printed payment memo can establish purpose even when the payee
    // is a person. Never pass the person's handle or name in this branch.
    const explicitPurpose=upi?.purpose&&(!upi.blocked||contextual)?upi.purpose:null;
    const explicitMerchant=upi?.commercial&&(!upi.blocked||contextual)?upi.commercial:null;
    // Free-text memos are minimized too; bounded public aliases are already safe.
    const sanitizedMemo=explicitPurpose&&minimizeNarrationForAi(explicitPurpose.input);
    const sanitizedMerchant=explicitMerchant&&minimizeNarrationForAi(explicitMerchant);
    const upiEvidence=sanitizedMemo?explicitPurpose.evidence:sanitizedMerchant?upi.merchantEvidence:null;
    const eventHint=contextual&&upi?.blocked?minimizeNarrationForAi(String(row.rawNarration).match(/\b(?:refund|reversal|adjustment|cashback|settlement|failed|pending|declined|cancelled|requested)\b/ig)?.join(' ')||''):null;
    const upiInput=sanitizedMemo?'UPI explicit memo: '+sanitizedMemo:sanitizedMerchant?(upi?.commercialUnverified?'UPI unverified merchant hint: ':'UPI merchant: ')+sanitizedMerchant:null;
    // Handle-only opaque counterparties stay reviewable; otherwise the same
    // sanitized signature could conflate unrelated people or merchants.
    if(!contextual&&upi?.hasHandle&&!upiInput&&!upi.payee&&!upi.blocked)continue;
    // A source memo after a masked VPA can contain any legitimate purpose or
    // language. Do not require it to match the local English memo catalogue.
    // The named payee/VPA is excluded; the consented memo is minimized again.
    const extraMemo=contextual&&upi?.hasHandle&&!upiInput&&upi.memoContext?minimizeNarrationForAi(upi.memoContext):null;
    const extraEvidence=extraMemo?localEvidence(row.rawNarration,extraMemo):null;
    const isEnriched=Object.hasOwn(row,'workspaceType')||Object.hasOwn(row,'amount')||Object.hasOwn(row,'currency');
    const minimizedRaw=minimizeNarrationForAi(row.rawNarration);
    const opaque=Boolean(contextual&&!isEnriched&&upi?.hasHandle&&!upiInput&&!extraEvidence);
    const scrubbedNarration=opaque?'UPI [HANDLE]':extraEvidence?extraMemo:upiInput?upiEvidence:minimizedRaw;
    const base=opaque?'UPI [HANDLE]':extraEvidence?'UPI [HANDLE] | source memo: '+extraMemo:upiInput?(eventHint?upiInput+' | '+eventHint:upiInput):(contextual&&isEnriched&&minimizedRaw?minimizedRaw:(contextual?minimizedRaw:normalizeNarrationSignature(row.rawNarration)));
    const contextTokens=(rowTokens.get(index)??[]).flatMap(t=>aliases.has(t)?[aliases.get(t)]:[]);
    const safeBase=base??(contextual?'[REDACTED]':null);
    const narration=safeBase?(contextTokens.length?safeBase+' | opaque tokens: '+contextTokens.join(', '):safeBase):null;
    const evidence=opaque?null:extraEvidence??(upiInput?localEvidence(row.rawNarration,upiEvidence):scrubbedNarration&&localEvidence(row.rawNarration,scrubbedNarration));
    if(!narration||!contextual&&(!scrubbedNarration||!evidence))continue;
    // Ordered mode must not collapse repeated rows: identical narrations
    // can have different meanings depending on their neighboring evidence.
    // A context-dependent result is never cached or reused across statements.
    const key=contextual?'row:'+index:row.direction+'|'+narration.toLowerCase();
    if(!groups.has(key))groups.set(key,{key,direction:row.direction,narration,amount:row.amount??null,currency:row.currency??null,workspaceType:row.workspaceType??'personal',enriched:Object.hasOwn(row,'amount')||Object.hasOwn(row,'currency')||Object.hasOwn(row,'workspaceType'),cacheAllowed:!contextual&&Boolean(evidence)&&contextTokens.length===0&&!upi?.purpose&&!upi?.commercialUnverified&&(!upi?.hasHandle||Boolean(explicitMerchant)),unverifiedMerchant:Boolean(upi?.commercialUnverified&&!explicitPurpose),rows:[]});
    groups.get(key).rows.push({index,evidence,original:row.rawNarration,scrubbedNarration:scrubbedNarration??''});
  }
  return [...groups.values()];
}
const categoryKind=name=>({
  'Fees & Charges':'bank_event','Cash & ATM':'cash','Cash Deposits':'cash',
  'Taxes & Government':'tax_or_govt','Loans & EMIs':'financial_obligation',
  'Credit Card Payments':'financial_obligation','Investments':'investment',
  'Transfers':'transfer','Refunds & Reversals':'refund_or_reversal',
}[name]??(AI_CATEGORY_KINDS[name]==='income'?'income':'merchant_purchase'));
export function validateCompactRow(tuple,group,model,catalogue=CANONICAL_CATEGORIES){
  if(!Array.isArray(tuple)||tuple.length!==6||!Number.isInteger(tuple[0])||tuple[0]<0||
    !(tuple[1]===null||Number.isInteger(tuple[1])&&tuple[1]>=0&&catalogue.some(c=>c.id===tuple[1]))||
    ![0,1].includes(tuple[4])||!Number.isInteger(tuple[5])||tuple[5]<0||tuple[5]>100)return null;
  const [id,catId,rawTitle,rawCounterparty,p2p,conf]=tuple;
  const entry=catalogue.find(c=>c.id===catId);
  const title=p2p?(group.direction==='credit'?'Transfer received':'Transfer sent'):safeSemanticTitle(rawTitle),counterparty=p2p?null:safeSemanticTitle(rawCounterparty);
  const category=!p2p&&entry&&(entry.kind==='transfer'||entry.kind==='expense'&&group.direction==='debit'||entry.kind==='income'&&group.direction==='credit')?entry.name:null;
  // An explicit human-to-human transfer never auto-assigns a purpose.
  const isP2p=p2p===1;
  const confidence=group.unverifiedMerchant?Math.min(conf,84):conf;
  if(!title&&!category&&!isP2p)return null;
  return {id,category,title,counterparty,isP2p,confidence:confidence/100,kind:isP2p?'p2p_transfer':category?categoryKind(category):'unknown',needsReview:!category||isP2p||confidence<85,model};
}
export function fanOutCompactResult(result,group,contextual=false){
  if(contextual)return (group.enriched?group.rows:group.rows.filter(row=>row.evidence)).map(row=>({
    index:row.index,
    kind:result.kind,
    category:result.category,
    categorySlug:result.categorySlug??null,
    title:result.title,
    counterparty:result.counterparty,
    isP2p:result.isP2p,
    confidence:result.confidence,
    evidence:row.evidence,
    reviewReason:result.reviewReason,
    needsReview:result.needsReview,
    model:result.model,
    transactionIntent:result.transactionIntent,
    paymentRail:result.paymentRail,
    purposeContext:result.purposeContext,
    personal:result.personal,
    ca:result.ca,
  }));
  return group.rows.flatMap(row=>{
    const p=validateClassificationProposal({index:row.index,kind:result.kind,category:result.category,title:result.title,
      counterparty:result.counterparty,is_p2p:result.isP2p,confidence:result.confidence,evidence:row.evidence}, {...row,direction:group.direction});
    return p?[{...p,model:result.model}]:[];
  });
}
