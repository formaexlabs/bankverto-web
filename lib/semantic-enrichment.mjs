import {AI_CATEGORY_KINDS} from './transaction-intelligence.mjs';

export const TRANSACTION_KINDS=Object.freeze(['merchant_purchase','bank_event','financial_obligation','investment','tax_or_govt','income','refund_or_reversal','cash','transfer','p2p_transfer','unknown']);
const generic=/^(?:transaction|payment|debit|credit|unknown|other|uncategorized|needs review|transaction needs review|n\/a|none)$/i;
const compact=value=>String(value??'').normalize('NFKC').replace(/\s+/g,' ').trim();

// Identifier minimization is not anonymization: plain-text names and addresses
// can still occur in arbitrary narrations. Do not enable the new external
// request path until its consent and privacy contract has been reviewed.
export function minimizeNarrationForAi(raw){
  if(typeof raw!=='string')return null;
  const text=compact(raw).slice(0,1500)
    .replace(/\b[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]*/gu,' [HANDLE] ')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi,' ')
    .replace(/\b(?:PAY|RZP|RAZORPAY|PYU|PAYU|CASHFREE|BPPY|BILLDESK|STRIPE|SQ|TST|PP|PAYPAL|SP|ADYEN)\s*\*\s*/gi,'')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g,' ')
    .replace(/\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\b/g,' ')
    .replace(/\b(?:[A-Z]{4}0[A-Z0-9]{6}|[A-Z]{2}\d{2}[A-Z0-9]{10,30})\b/gi,' ')
    .replace(/\b(?:UTR|RRN|REF(?:ERENCE)?|TXN(?: ID)?|ACCOUNT(?: NO)?|CARD NO|ACCT)\s*[:=#-]\s*[A-Z0-9-]+/gi,' ')
    .replace(/[\p{L}\p{N}._-]*\d{4,}[\p{L}\p{N}._-]*/gu,' ')
    .replace(/(?:\d[\s-]*){6,}/g,' ')
    .replace(/\d+(?:[.,]\d+)*/g,' ')
    .replace(/[*]{2,}[A-Z0-9-]*/gi,' ')
    .replace(/[/|:]+/g,' / ');
  const clean=compact(text).replace(/(?:\s*\/\s*){2,}/g,' / ').replace(/^\/\s*|\s*\/$/g,'').trim().slice(0,220);
  return /\p{L}/u.test(clean)?clean:null;
}

export function safeSemanticTitle(value){
  if(typeof value!=='string'||/[\p{Cc}\p{Cf}@<>/\\|]/u.test(value))return null;
  const title=compact(value);
  if(title.length<2||title.length>72||/\d/.test(title)||generic.test(title))return null;
  if(!/\p{L}/u.test(title))return null;
  return title;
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
  // economic-kind annotation (observed in a live Qwen JSON response).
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
  const marker=/^(?:CRA|REV(?:ERSAL)?|REFUND|ADJUSTMENT)(?:[ /:-]|$)/i;
  const reference=/^(?:CRA|REV(?:ERSAL)?|REFUND|ADJUSTMENT|UPI|IMPS|NEFT|RTGS)[ /:-]+(\d{10,18})(?=[ /:-]|$)/i;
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
