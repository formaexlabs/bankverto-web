import {isolateCounterpartyAndLabel,matchKnownMerchant} from '../universal-narration-parser';
import {
  resolveCategoryId,
  type WorkspaceCategory,
} from './category-resolver';

export type Tier1RuleRow = {
  id?: string;
  name?: string | null;
  pattern?: string | null;
  merchant_name?: string | null;
  category_id?: string | null;
  enabled?: boolean | null;
};

export type Tier1MemoryRow = {
  id?: string;
  merchant_key: string;
  canonical_name?: string | null;
  category_id?: string | null;
};

export type Tier1InputRow = {
  statement_sequence?: number;
  merchant_raw?: string | null;
  description?: string | null;
  direction: 'debit' | 'credit';
  amount?: number | string | null;
  transaction_date?: string | null;
  payment_rail?: string | null;
  merchant_name?: string | null;
  transaction_label?: string | null;
};

export type Tier1ClassificationResult = {
  merchantName: string | null;
  transactionLabel: string;
  paymentRail: string;
  normalizedKey: string;
  categoryId: string | null;
  categoryName: string | null;
  categorySource: 'rule' | 'deterministic' | null;
  categoryConfidence: number | null;
  categoryReviewRequired: boolean;
  categoryRationale: string | null;
  recurrenceSignal: string | null;
  looksLikePerson: boolean;
};

const KNOWN_CATEGORY_BY_BRAND_CAT: Record<string, string> = {
  'Food & Dining': 'Food & Dining',
  Groceries: 'Groceries',
  Shopping: 'Shopping',
  Transport: 'Transport',
  Travel: 'Travel',
  Utilities: 'Utilities',
  Healthcare: 'Healthcare',
  Entertainment: 'Entertainment',
  Subscriptions: 'Subscriptions',
  Investments: 'Investments',
  'Taxes & Government': 'Taxes & Government',
  'Loans & EMIs': 'Loans & EMIs',
  Transfers: 'Transfers',
  'Software & SaaS': 'Software & SaaS',
  'Professional Services': 'Professional Services',
  Education: 'Education',
  Insurance: 'Insurance',
  'Fees & Charges': 'Fees & Charges',
};

const B2B_SUFFIX_RULES: Array<{
  pattern: RegExp;
  debitCategory: string;
  creditCategory: string;
  confidence: number;
  rationale: string;
}> = [
  {
    pattern: /\b(?:logistics|transport|transports|carriers|cargo|freight|motors|automobiles|auto\s*care|fuel|fuels|petroleum|petrol|diesel|filling\s*station|hpcl|bpcl|iocl|indian\s*oil|bharat\s*petroleum|hindustan\s*petroleum)\b/i,
    debitCategory: 'Transport',
    creditCategory: 'Business & Client Receipts',
    confidence: 0.9,
    rationale: 'Matched Transport & Fuel business keyword',
  },
  {
    pattern: /\b(?:pharma|pharmaceuticals|pharmacy|chemist|chemists|druggist|hospital|hospitals|clinic|clinics|diagnostic|diagnostics|medical|medicals|healthcare|medicare|pathology|dental|labs)\b/i,
    debitCategory: 'Healthcare',
    creditCategory: 'Business & Client Receipts',
    confidence: 0.91,
    rationale: 'Matched Healthcare & Medical business keyword',
  },
  {
    pattern: /\b(?:hotel|hotels|restaurant|restaurants|cafe|bakery|bakers|sweets|sweet\s*mart|foods|catering|caterers|kitchen|bistro|dhaba|dining|tiffin|mess|hospitality)\b/i,
    debitCategory: 'Food & Dining',
    creditCategory: 'Business & Client Receipts',
    confidence: 0.9,
    rationale: 'Matched Food & Dining business keyword',
  },
  {
    pattern: /\b(?:kirana|supermarket|super\s*market|hypermarket|mart|provisions|provision\s*store|general\s*stores?|grocery|groceries|fresh\s*mart|dairy|milk\s*parlour)\b/i,
    debitCategory: 'Groceries',
    creditCategory: 'Business & Client Receipts',
    confidence: 0.89,
    rationale: 'Matched Groceries & Supplies business keyword',
  },
  {
    pattern: /\b(?:hardware|steel|cement|electricals?|timber|tiles|sanitary|construction|builders|infra|infrastructure|paints|pipes|plywood|granite|marble|plumbing|fabricators)\b/i,
    debitCategory: 'Home & Maintenance',
    creditCategory: 'Business & Client Receipts',
    confidence: 0.88,
    rationale: 'Matched Materials & Maintenance business keyword',
  },
  {
    pattern: /\b(?:packaging|packers|printers|printing|stationery|stationers|paper\s*mart|paper\s*mills|cartons|corrugated|labels)\b/i,
    debitCategory: 'Office & Packaging Supplies',
    creditCategory: 'Business & Client Receipts',
    confidence: 0.89,
    rationale: 'Matched Office & Packaging Supplies business keyword',
  },
  {
    pattern: /\b(?:infotech|software|cloud|telecom|telecommunications|digital|solutions|technologies|tech\s*labs|systems|it\s*services|broadband|fibernet|hosting)\b/i,
    debitCategory: 'Software & SaaS',
    creditCategory: 'Business & Client Receipts',
    confidence: 0.88,
    rationale: 'Matched Software & Telecom business keyword',
  },
  {
    pattern: /\b(?:associates|consultants?|consulting|advocates?|legal|law\s*firm|audit|advisory|chartered\s*accountant|tax\s*consultant|architects)\b/i,
    debitCategory: 'Professional Services',
    creditCategory: 'Business & Client Receipts',
    confidence: 0.89,
    rationale: 'Matched Professional Fees keyword',
  },
  {
    pattern: /\b(?:textiles|garments|apparel|apparels|jewellers|jewellery|electronics|appliances|creations|fashion|footwear|opticals|emporium|collection|collections|tailors)\b/i,
    debitCategory: 'Shopping',
    creditCategory: 'Business & Client Receipts',
    confidence: 0.87,
    rationale: 'Matched Retail & Merchandise keyword',
  },
  {
    pattern: /\b(?:enterprises?|traders|trading|industries|industrial|distributors?|distribution|agency|agencies|exports?|imports?|corporation|merchants?|wholesalers?|suppliers?|manufacturing|engg|engineering)\b/i,
    debitCategory: 'Business Purchases',
    creditCategory: 'Business & Client Receipts',
    confidence: 0.86,
    rationale: 'Matched Trade Vendor / B2B suffix',
  },
];

function computeRecurrenceMap(rows: Tier1InputRow[]): Map<string, string> {
  const buckets = new Map<string, Set<string>>();
  for (const row of rows) {
    const raw = String(row.merchant_raw ?? row.description ?? '').trim();
    if (!raw || row.amount == null) continue;
    const iso = isolateCounterpartyAndLabel(raw, row.direction);
    const key = `${row.direction}|${iso.normalizedKey || raw.toLowerCase().slice(0, 32)}|${Number(row.amount).toFixed(2)}`;
    const dateToken = String(row.transaction_date ?? '').slice(0, 10) || String(row.statement_sequence ?? '');
    if (!buckets.has(key)) buckets.set(key, new Set());
    buckets.get(key)!.add(dateToken);
  }
  const signals = new Map<string, string>();
  for (const [key, dates] of buckets.entries()) {
    if (dates.size >= 2) {
      signals.set(key, `recurring (${dates.size}x same amount)`);
    }
  }
  return signals;
}

function resolveForRow(
  candidateName: string,
  direction: 'debit' | 'credit',
  categories: WorkspaceCategory[],
): WorkspaceCategory | null {
  return resolveCategoryId(candidateName, direction, categories);
}

export function classifyStatementRowsTier1(params: {
  rows: Tier1InputRow[];
  workspaceType: 'personal' | 'ca';
  categories: WorkspaceCategory[];
  merchantMemory?: Tier1MemoryRow[];
  caRules?: Tier1RuleRow[];
}): Tier1ClassificationResult[] {
  const {rows, workspaceType, categories, merchantMemory = [], caRules = []} = params;
  const isCa = workspaceType === 'ca';
  const recurrenceMap = computeRecurrenceMap(rows);

  const memoryByKey = new Map<string, Tier1MemoryRow>();
  for (const m of merchantMemory) {
    const k = String(m.merchant_key ?? '').trim().toLowerCase();
    if (k) {
      memoryByKey.set(k, m);
      const normK = isolateCounterpartyAndLabel(k).normalizedKey.toLowerCase();
      if (normK && !memoryByKey.has(normK)) memoryByKey.set(normK, m);
    }
    const canon = String(m.canonical_name ?? '').trim().toLowerCase();
    if (canon) {
      const normCanon = isolateCounterpartyAndLabel(canon).normalizedKey.toLowerCase();
      if (normCanon && !memoryByKey.has(normCanon)) memoryByKey.set(normCanon, m);
    }
  }
  const enabledRules = caRules.filter((r) => r.enabled !== false && (r.pattern ?? '').trim().length >= 2);

  return rows.map((row) => {
    const rawSource = String(row.merchant_raw ?? row.description ?? '').trim();
    const isolated = isolateCounterpartyAndLabel(rawSource, row.direction);
    const amountKey =
      row.amount != null
        ? `${row.direction}|${isolated.normalizedKey || rawSource.toLowerCase().slice(0, 32)}|${Number(row.amount).toFixed(2)}`
        : '';
    const recurrenceSignal = amountKey ? recurrenceMap.get(amountKey) ?? null : null;

    const rawLower = rawSource.toLowerCase();
    const counterpartyLower = (isolated.counterparty ?? '').toLowerCase();
    const normLower = isolated.normalizedKey.toLowerCase();

    const makeResult = (
      category: WorkspaceCategory | null,
      source: 'rule' | 'deterministic' | null,
      confidence: number | null,
      rationale: string | null,
      overrideMerchant?: string | null,
    ): Tier1ClassificationResult => ({
      merchantName: overrideMerchant || isolated.counterparty || row.merchant_name || null,
      transactionLabel: isolated.transactionLabel,
      paymentRail: isolated.rail,
      normalizedKey: isolated.normalizedKey,
      categoryId: category?.id ?? null,
      categoryName: category?.name ?? null,
      categorySource: category ? source : null,
      categoryConfidence: category ? confidence : null,
      categoryReviewRequired: !category || (isCa && confidence !== 1 && source !== 'rule'),
      categoryRationale: category ? rationale : null,
      recurrenceSignal,
      looksLikePerson: isolated.looksLikePerson,
    });

    // 1a. Workspace CA Rules (highest priority in CA Practice)
    if (isCa && enabledRules.length > 0) {
      for (const rule of enabledRules) {
        const pat = String(rule.pattern ?? '').trim().toLowerCase();
        if (
          rawLower.includes(pat) ||
          (counterpartyLower && counterpartyLower.includes(pat)) ||
          (normLower && normLower.includes(pat))
        ) {
          const matchedCat = rule.category_id
            ? categories.find((c) => c.id === rule.category_id) ?? null
            : null;
          if (matchedCat) {
            return makeResult(
              matchedCat,
              'rule',
              1,
              `Matched CA rule "${rule.name || rule.pattern}"`,
              rule.merchant_name || isolated.counterparty,
            );
          }
        }
      }
    }

    // 1b. Workspace Merchant Memory (exact normalized counterparty or raw narration key)
    const memoryHit =
      (normLower && memoryByKey.get(normLower)) ||
      (counterpartyLower && memoryByKey.get(counterpartyLower)) ||
      memoryByKey.get(rawLower);
    if (memoryHit?.category_id) {
      const memCat = categories.find((c) => c.id === memoryHit.category_id) ?? null;
      if (memCat) {
        return makeResult(
          memCat,
          'rule',
          0.99,
          'Matched saved workspace counterparty preference',
          memoryHit.canonical_name || isolated.counterparty,
        );
      }
    }

    // 2. Statutory, Tax, Payroll, Banking & Rail Deterministics
    const combinedText = `${rawSource} ${isolated.counterparty ?? ''}`;

    if (
      /\b(?:gst|gstin|igst|cgst|sgst|cbic|cbdt|income\s*tax|advance\s*tax|self\s*assessment|tds|tcs|traces|tin\s*nsdl|challan\s*(?:no|280|281)|epfo|pf\s*contribution|esic|prof(?:essional)?\s*tax|ptax|municipal\s*tax|property\s*tax|stamp\s*duty|challan)\b/i.test(
        combinedText,
      )
    ) {
      const target = row.direction === 'credit' ? 'Refunds & Reversals' : 'Taxes & Government';
      const cat = resolveForRow(target, row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.96, 'Matched statutory / tax keyword');
    }

    if (/\b(?:salary|salaries|wages|payroll|stipend|monthly\s*pay|sal\s*cr|neft\s*sal|emp(?:loyee)?\s*sal)\b/i.test(combinedText)) {
      const cat = resolveForRow('Salary & Payroll', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.95, 'Matched payroll / salary narration');
    }

    if (
      row.direction === 'credit' &&
      (isolated.rail === 'interest' ||
        /\b(?:int(?:erest)?\s*(?:credit(?:ed)?|cr|pd)|savings?\s+interest|sb\s*int|fd\s*int|interest\s*payout|qtrly\s*int)\b/i.test(
          combinedText,
        ))
    ) {
      const cat = resolveForRow('Interest Income', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.98, 'Matched bank interest credit');
    }

    if (
      row.direction === 'credit' &&
      (/^UPI(?:AB|AR)?[/|:-]+(?:REV|REF)\b/i.test(rawSource) ||
        /^UPI(?:AB|AR)?[/|: -]+CREDIT\s+ADJUSTMENT\b/i.test(rawSource))
    ) {
      const cat = resolveForRow('Refunds & Reversals', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.96, 'Matched UPI reversal / refund credit');
    }

    if (
      row.direction === 'credit' &&
      /^FIN[_\s-]*IFT\b/i.test(rawSource) &&
      /emi\s*debit/i.test(rawSource)
    ) {
      const cat =
        resolveForRow('Loans & EMIs', row.direction, categories) ??
        categories.find((c) => c.name === 'Loans & EMIs') ??
        null;
      if (cat) return makeResult(cat, 'deterministic', 0.93, 'Matched loan EMI adjustment credit');
    }

    if (
      /^(?:BLKIFT|FIN[_\s-]*IFT|IFT)[/|: -]/i.test(rawSource) &&
      !/\b(?:REV|REF|REVERSAL|REFUND)\b/i.test(rawSource)
    ) {
      const cat = resolveForRow('Transfers', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.92, 'Matched internal bank funds transfer');
    }

    if (
      row.direction === 'credit' &&
      /^UPI\s*LITE\s*[/|: -]*\s*REFUND\b/i.test(rawSource)
    ) {
      const cat = resolveForRow('Refunds & Reversals', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.96, 'Matched UPI Lite refund credit');
    }

    // Prepaid wallet (PPI) top-up loads — explicit wallet brands only (skip bare PPIW & reversals/refunds)
    if (
      !/\b(?:rev|ref|reversal|refund)\b/i.test(rawSource) &&
      /\b(?:mobikwik|paytm\s*wallet|phonepe\s*wallet|amazon\s*pay\s*balance)\b/i.test(combinedText)
    ) {
      const cat = resolveForRow('Transfers', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.93, 'Matched prepaid wallet (PPI) top-up transfer');
    }

    if (
      row.direction === 'credit' &&
      (/\b(?:idfy|decfin|penny\s*drop|kyc\s*verif)/i.test(combinedText) ||
        (row.amount != null && Number(row.amount) > 0 && Number(row.amount) <= 2 && /\b(?:verif|test|drop|imps)\b/i.test(rawSource) && !/\b(?:zerodha|mstock|mirae|fyers|raise|groww|angel|upstox|hdfc\s*sec|icici\s*direct|kotak\s*sec|dhan|5paisa|motilal|dscnb)\b/i.test(rawSource)))
    ) {
      const cat =
        resolveForRow('Other', row.direction, categories) ??
        categories.find((c) => c.name === 'Other') ??
        null;
      if (cat) return makeResult(cat, 'deterministic', 0.95, 'Matched penny-drop verification credit');
    }

    if (
      row.direction === 'credit' &&
      row.amount != null &&
      Number(row.amount) > 0 &&
      Number(row.amount) <= 2 &&
      /\b(?:dscnb|zerodha|mstock|mirae|fyers|raise|groww|angel|upstox|hdfc\s*sec|icici\s*direct|kotak\s*sec|dhan|5paisa|motilal)\b/i.test(combinedText)
    ) {
      const cat = resolveForRow('Investments', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.94, 'Matched broker DSCNB residue credit');
    }

    if (
      row.direction === 'credit' &&
      (isolated.rail === 'nach' || /\bnach\b/i.test(combinedText)) &&
      (/\b(?:div|idv|dividend|int(?:erest)?)\b/i.test(combinedText) ||
        /\bine[a-z0-9]{9}/i.test(combinedText) ||
        (isolated.rail === 'nach' && /\b(?:moil|ptc\s*india|samvardhana\s*mothers(?:h?ip|o(?:n)?)?|rail\s*vikas\s*nigam|rvnl)\b/i.test(combinedText)))
    ) {
      const isDiv =
        /\b(?:div|idv|dividend)\b/i.test(combinedText) ||
        /\bine[a-z0-9]{9}/i.test(combinedText) ||
        (isolated.rail === 'nach' && /\b(?:moil|ptc\s*india|samvardhana\s*mothers(?:h?ip|o(?:n)?)?|rail\s*vikas\s*nigam|rvnl)\b/i.test(combinedText));
      const cat = resolveForRow(isDiv ? 'Dividends & Returns' : 'Interest Income', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.94, isDiv ? 'Matched NACH dividend credit' : 'Matched NACH interest credit');
    }

    if (
      row.direction === 'debit' &&
      /\b(?:sms\s*(?:alert\s*)?ch(?:ar)?g|min(?:imum)?\s*bal(?:ance)?|amc\s*ch(?:ar)?g|annual\s*maintenance|debit\s*card\s*(?:fee|ch(?:ar)?g)|cheque\s*(?:return|bounce)|ecs\s*return|nach\s*return|bank\s*ch(?:ar)?g(?:es)?|service\s*ch(?:ar)?g|folio\s*ch(?:ar)?g|dp\s*ch(?:ar)?g|cdsl|nsdl|forex\s*markup|gst\s*on\s*ch(?:ar)?g|neft\s*ch(?:ar)?g|imps\s*ch(?:ar)?g|late\s*fee|penal\s*(?:int|ch(?:ar)?g))\b/i.test(
        combinedText,
      )
    ) {
      const cat = resolveForRow('Fees & Charges', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.96, 'Matched bank fee / penalty charge');
    }

    if (
      isolated.transactionLabel === 'ATM Cash Withdrawal' ||
      (row.direction === 'debit' && (isolated.rail === 'atm' || /\b(?:atm\s*(?:wdl|cash|withdrawal)|cash\s*withdrawal)\b/i.test(combinedText)))
    ) {
      const cat = resolveForRow('Cash & ATM', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.97, 'Matched ATM cash withdrawal');
    }

    if (
      isolated.transactionLabel === 'Cash Deposit' ||
      (row.direction === 'credit' && /\b(?:cash\s*dep(?:osit)?|by\s*cash|cdm\s*deposit|cash\s*deposit)\b/i.test(combinedText))
    ) {
      const cat = resolveForRow('Cash Deposits', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.96, 'Matched cash deposit');
    }

    if (
      isolated.transactionLabel.startsWith('Term Deposit Sweep') ||
      isolated.transactionLabel.startsWith('Self Transfer') ||
      /\b(?:sweep\s*transfer|broken\s*existing\s*term\s*deposit|auto\s*sweep|self\s*transfer|own\s*account|contra\s*transfer|td\s*closure|fd\s*(?:opening|maturity|closure))\b/i.test(
        combinedText,
      )
    ) {
      const cat = resolveForRow('Transfers', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.95, 'Matched sweep / self transfer');
    }

    if (
      /\b(?:emi|loan\s*(?:repayment|recovery|installment)|bajaj\s*fin(?:serv)?|bajaj\s*finance|hdfc\s*ltd|l&t\s*finance|cholamandalam|muthoot|manappuram|shriram\s*finance|tata\s*capital|idfc\s*first\s*loan|home\s*credit)\b/i.test(
        combinedText,
      )
    ) {
      const cat = resolveForRow('Loans & EMIs', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.93, 'Matched Loan / EMI lender');
    }

    if (
      row.direction === 'debit' &&
      /\b(?:cred\s*club|credit\s*card\s*(?:bill|payment|autopay)|card\s*bill\s*pay|sbi\s*card|hdfc\s*card|icici\s*card|axis\s*card|amex\s*bill)\b/i.test(
        combinedText,
      )
    ) {
      const cat = resolveForRow('Credit Card Payments', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.92, 'Matched credit card bill payment');
    }

    if (
      row.direction === 'credit' &&
      (/^REF\/POS[- ]?VISA\b/i.test(rawSource) || /\b(?:refund|reversal|chargeback|cashback)\b/i.test(combinedText))
    ) {
      const cat = resolveForRow('Refunds & Reversals', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.9, 'Matched refund / reversal credit');
    }

    // Gateway-only IndiaIdeas/BillDesk rows (no underlying merchant/biller) route to Transfers (not Subscriptions or Business Purchases)
    if (
      isolated.counterparty === 'IndiaIdeas (BillDesk Gateway)' ||
      isolated.counterparty === 'BillDesk'
    ) {
      const cat = resolveForRow('Transfers', row.direction, categories);
      if (cat) return makeResult(cat, 'deterministic', 0.88, 'Matched gateway-only BillDesk/IndiaIdeas transfer');
    }

    // 3. Known consumer / SaaS / utility / investment brands
    const knownBrand = matchKnownMerchant(combinedText);
    if (knownBrand && knownBrand.category) {
      const mappedName = KNOWN_CATEGORY_BY_BRAND_CAT[knownBrand.category] ?? knownBrand.category;
      const cat = resolveForRow(mappedName, row.direction, categories);
      if (cat) {
        return makeResult(
          cat,
          'deterministic',
          0.94,
          `Matched known brand "${knownBrand.display}"`,
          isolated.counterparty || knownBrand.display,
        );
      }
    }

    // BharatPe QR debit with shop/business keywords: leave for AI classification instead of forcing Personal Transfer or B2B boilerplate
    const isBharatPeMerchantQr =
      row.direction === 'debit' &&
      isolated.rail === 'upi' &&
      /\bpay\s+to\s+bharatpe\s+merchant\b/i.test(rawSource);
    const hasBharatPeBusinessKeyword =
      /\b(?:medical|pharma|pharmacy|mart|store|hotel|restaurant|cafe|salon|hardware|traders|enterprises|supermarket|clinic|bakery|motors|optics|kirana|general)\b/i.test(
        `${isolated.counterparty ?? ''} ${rawSource}`,
      );
    if (isBharatPeMerchantQr && hasBharatPeBusinessKeyword) {
      return makeResult(null, null, null, null);
    }

    // Never let bare payment gateways (IndiaIdeas/BillDesk/PayU/CCAvenue/Razorpay/Pine Labs) or "Pay to BharatPe Merchant" boilerplate fall into SaaS/Subscriptions/Business Purchases
    const aggStrippedRaw = rawSource
      .replace(/\bpay\s+to\s+bharatpe\s+merchant\b/gi, ' ')
      .replace(/\b(?:vyapar|paytmqr|bharatp|bharatpe|mswipe|pinelab|pinelabs|indiaideas|billdesk|razorpay|cashfree|easebuzz|ibkpos|ccavenue|payu|decfin|pipopay|juspay)\.?/gi, ' ');
    const b2bTarget = isolated.counterparty ? `${isolated.counterparty} ${aggStrippedRaw}` : aggStrippedRaw;
    for (const rule of B2B_SUFFIX_RULES) {
      if (rule.pattern.test(b2bTarget)) {
        const targetName = row.direction === 'credit' ? rule.creditCategory : rule.debitCategory;
        const cat = resolveForRow(targetName, row.direction, categories);
        if (cat) {
          return makeResult(cat, 'deterministic', rule.confidence, rule.rationale);
        }
      }
    }

    // Plain individual BharatPe QR debit ("Pay to BharatPe Merchant") without business/merchant category keyword
    if (isBharatPeMerchantQr) {
      const cat =
        resolveForRow('Personal Transfer', row.direction, categories) ??
        resolveForRow('Other', row.direction, categories) ??
        null;
      if (cat) return makeResult(cat, 'deterministic', 0.86, 'Matched BharatPe QR debit without business keyword');
    }

    // Uncategorized at Tier 1 -> passed to Tier 2 batched LLM enrichment (+ P2P fallback if needed)
    return makeResult(null, null, null, null);
  });
}
