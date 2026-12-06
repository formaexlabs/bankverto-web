// Universal Protocol & Rail Parser for Indian + International Banks.
// Presentation and metadata extraction only; never alters dates, amounts, or directions.

export type WorkspaceLens = 'personal' | 'ca';

export type CanonicalRail =
  | 'upi' | 'imps' | 'neft' | 'rtgs' | 'nach' | 'bbps' | 'aeps'
  | 'ach' | 'fednow' | 'rtp' | 'zelle' | 'wire'
  | 'faster_payments' | 'bacs' | 'chaps' | 'direct_debit' | 'standing_order'
  | 'sepa' | 'interac' | 'osko' | 'bpay' | 'paynow' | 'fast' | 'duitnow'
  | 'pix' | 'spei' | 'uae_fts' | 'wps' | 'sadad' | 'zengin'
  | 'card' | 'atm' | 'cheque' | 'internet_banking' | 'interest' | 'bank_adjustment' | 'other';

export interface ParsedNarration {
  title: string;
  counterparty: string | null;
  rail: CanonicalRail;
  railLabel: string;
  gateway: string | null;
  category: string | null;
  reference: string | null;
  needsReview: boolean;
}

const cleanSpace = (s?: string | null) => (s ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();

const ACRONYMS = new Map(
  [
    'ACH', 'AePS', 'ATM', 'BACS', 'BBPS', 'BEST', 'BPAY', 'CA', 'CHAPS', 'CTS', 'DBT',
    'ECS', 'EFT', 'EFTPOS', 'EMI', 'FAST', 'FPS', 'FTS', 'GIRO', 'GPay', 'GST', 'HDFC',
    'HMRC', 'ICICI', 'IDFC', 'IFSC', 'IMPS', 'INR', 'IRS', 'JEE', 'KYC', 'LIC', 'LLC',
    'LLP', 'MCGM', 'MTNL', 'NACH', 'NCMC', 'NEFT', 'NPP', 'NSC', 'OSKO', 'PAD', 'PAN', 'POS',
    'RBI', 'RRN', 'RTGS', 'RTP', 'SADAD', 'SBI', 'SEPA', 'SIP', 'SPEI', 'SWIFT', 'TDS',
    'UPI', 'USA', 'USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD', 'SGD', 'UTR', 'VAT', 'WPS',
    'BookMyShow', 'JioPay', 'PayID', 'PayNow', 'PayPal', 'RuPay', 'YouTube', 'LinkedIn',
    'iTunes', 'iCloud', 'eBay', 'SaaS', 'PharmEasy', 'AirFiber', 'Magicpin', 'Zepto',
    'Zomato', 'Swiggy', 'Blinkit', 'Meesho', 'Innovist', 'DuitNow', 'FedNow', 'Interac',
  ].map((w) => [w.toLowerCase(), w])
);

export function toSmartTitleCase(value: string): string {
  return value.replace(/[@\w.+-]+@[\w.-]+|[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}]+)*/gu, (word) => {
    if (/[\d@]/.test(word)) return word;
    return ACRONYMS.get(word.toLowerCase()) ?? word[0].toUpperCase() + word.slice(1).toLowerCase();
  });
}

const IFSC_BANKS: Record<string, string> = {
  SBIN: 'SBI', HDFC: 'HDFC', ICIC: 'ICICI', UTIB: 'Axis', KKBK: 'Kotak',
  PUNB: 'PNB', BARB: 'Bank of Baroda', CNRB: 'Canara', UBIN: 'Union Bank',
  YESB: 'Yes Bank', INDB: 'IndusInd', IDFB: 'IDFC First', FDRL: 'Federal Bank',
  RATN: 'RBL', BDBL: 'Bandhan', AUBL: 'AU Bank', DCBL: 'DCB', MAHB: 'Bank of Maharashtra',
};

const GATEWAY_PREFIXES: Array<[RegExp, string]> = [
  [/^(?:RZP|RAZ|RAZORPAY)\s*[*:-]\s*/i, 'Razorpay'],
  [/^(?:PYU|PAYU)\s*[*:-]\s*/i, 'PayU'],
  [/^(?:CASHFREE|CF)\s*[*:-]\s*/i, 'Cashfree'],
  [/^(?:BPPY|BILLDESK)\s*[*:-]\s*/i, 'BillDesk'],
  [/^(?:CCA|CCAVENUE)\s*[*:-]\s*/i, 'CCAvenue'],
  [/^(?:PAYTM)\s*[*:-]\s*/i, 'Paytm'],
  [/^(?:PHONEPE)\s*[*:-]\s*/i, 'PhonePe'],
  [/^(?:STRIPE)\s*[*:-]\s*/i, 'Stripe'],
  [/^(?:SQ|SQUARE)\s*[*:-]\s*/i, 'Square'],
  [/^(?:TST|TOAST)\s*[*:-]\s*/i, 'Toast'],
  [/^(?:PP|PAYPAL)\s*[*:-]\s*/i, 'PayPal'],
  [/^(?:ADYEN)\s*[*:-]\s*/i, 'Adyen'],
  [/^(?:CKO|CHECKOUT)\s*[*:-]\s*/i, 'Checkout.com'],
  [/^(?:WPY|WORLDPAY)\s*[*:-]\s*/i, 'Worldpay'],
  [/^(?:KLARNA)\s*[*:-]\s*/i, 'Klarna'],
  [/^(?:SP|SHOPIFY)\s*[*:-]\s*/i, 'Shopify'],
  [/^(?:GOOG|GOOGLE)\s*[*:-]\s*/i, 'Google'],
  [/^(?:APPLE\.COM\/BILL|APL)\s*[*:-]?\s*/i, 'Apple'],
  [/^(?:AMZN\s*MKTP|AMAZON)\s*[*:-]?\s*/i, 'Amazon'],
  [/^(?:IND|PAY|ECOM|VISA|MASTERCARD|RUPAY)\s*[*:-]\s*/i, 'Card Network'],
];

function unwrapGateway(rawMerchant: string): { merchant: string; gateway: string | null } {
  let text = cleanSpace(rawMerchant);
  for (const [rx, gateway] of GATEWAY_PREFIXES) {
    if (rx.test(text)) {
      text = text.replace(rx, '').trim();
      return { merchant: text, gateway: gateway === 'Card Network' ? null : gateway };
    }
  }
  return { merchant: text, gateway: null };
}

const MERCHANT_COMPLETIONS: Array<{ pattern: RegExp; name: string; category: string }> = [
  // Indian truncated CBS & commercial merchants
  { pattern: /\b(?:brihan\s*mumbai\s*e|best\s*undertaking)\b/i, name: 'BEST Electricity (Brihanmumbai)', category: 'Utilities' },
  { pattern: /\b(?:ind\*mtnl|mtnl)\b/i, name: 'MTNL Mumbai', category: 'Utilities' },
  { pattern: /\bmunicipal\s*corporat\w*\b/i, name: 'Municipal Corporation', category: 'Taxes & Government' },
  { pattern: /\b(?:air\s*fiber|jio\s*prepaid|jiofiber|jio)\b/i, name: 'Jio Telecom / AirFiber', category: 'Utilities' },
  { pattern: /\bairtel\b/i, name: 'Airtel', category: 'Utilities' },
  { pattern: /\bpaytm\s*utility\b/i, name: 'Paytm Utility Bill', category: 'Utilities' },
  { pattern: /\b(?:eternal\s*limited|zomato)\b/i, name: 'Zomato', category: 'Food & Dining' },
  { pattern: /\bswiggy\s*instamart\b/i, name: 'Swiggy Instamart', category: 'Groceries' },
  { pattern: /\bswiggy\b/i, name: 'Swiggy', category: 'Food & Dining' },
  { pattern: /\b(?:magicpin|www\s*magicpin|samast\s*technolo\w*)\b/i, name: 'Magicpin (Samast Technologies)', category: 'Food & Dining' },
  { pattern: /\b(?:zepto\s*marketpla\w*|zepto)\b/i, name: 'Zepto', category: 'Groceries' },
  { pattern: /\bblinkit\b/i, name: 'Blinkit', category: 'Groceries' },
  { pattern: /\bbigbasket\b/i, name: 'BigBasket', category: 'Groceries' },
  { pattern: /\breliance\s*retail\b/i, name: 'Reliance Retail', category: 'Groceries' },
  { pattern: /\bvijay\s*dairy\s*far\w*\b/i, name: 'Vijay Dairy Farm', category: 'Groceries' },
  { pattern: /\bpharmeasy\b/i, name: 'PharmEasy', category: 'Healthcare & Pharmacy' },
  { pattern: /\bjankharias\s*imag\w*\b/i, name: "Jankharia's Imaging", category: 'Healthcare & Pharmacy' },
  { pattern: /\bpatidar\s*homeopa\w*\b/i, name: 'Patidar Homeopathic Clinic', category: 'Healthcare & Pharmacy' },
  { pattern: /\bfitshit\s*health\s*sol\w*\b/i, name: 'Boldfit (Fitshit Health)', category: 'Health & Fitness' },
  { pattern: /\binnovist\b/i, name: 'Innovist', category: 'Shopping' },
  { pattern: /\bmeesho\b/i, name: 'Meesho', category: 'Shopping' },
  { pattern: /\bflipkart\b/i, name: 'Flipkart', category: 'Shopping' },
  { pattern: /\bamazon(?:\s*pay|\s*india|\s*mktp)?\b/i, name: 'Amazon', category: 'Shopping' },
  { pattern: /\beureka\s*forbes\b/i, name: 'Eureka Forbes', category: 'Home & Maintenance' },
  { pattern: /\bnavneet\s*junior\b/i, name: 'Navneet Junior College', category: 'Education' },
  { pattern: /\bsharda\s*educatio\w*\b/i, name: 'Sharda Education', category: 'Education' },
  { pattern: /\bdirectorte\s*of\s*educ\w*\b/i, name: 'Directorate of Education', category: 'Education' },
  { pattern: /\blicpginew\b/i, name: 'LIC Insurance', category: 'Insurance' },
  { pattern: /\bzerodha\b/i, name: 'Zerodha', category: 'Investments' },
  { pattern: /\bgroww\b/i, name: 'Groww', category: 'Investments' },
  { pattern: /\bcred(?:\s*club|\.club)?\b/i, name: 'CRED', category: 'Credit Card Payments' },
  { pattern: /\bgoogle\s*india\s*di\w*\b/i, name: 'Google Pay Rewards', category: 'Refunds & Reversals' },
  { pattern: /\bbookmyshow\b/i, name: 'BookMyShow', category: 'Entertainment' },

  // Global merchants & SaaS
  { pattern: /\buber(?:\s*eats)?\b/i, name: 'Uber', category: 'Transport' },
  { pattern: /\bnetflix\b/i, name: 'Netflix', category: 'Subscriptions' },
  { pattern: /\bspotify\b/i, name: 'Spotify', category: 'Subscriptions' },
  { pattern: /\b(?:aws|amazon\s*web\s*services)\b/i, name: 'AWS', category: 'Software & SaaS' },
  { pattern: /\b(?:openai|chatgpt)\b/i, name: 'OpenAI', category: 'Software & SaaS' },
  { pattern: /\b(?:anthropic|claude\.ai)\b/i, name: 'Anthropic', category: 'Software & SaaS' },
  { pattern: /\b(?:github|vercel|supabase|cloudflare)\b/i, name: 'Cloud / Developer SaaS', category: 'Software & SaaS' },
  { pattern: /\b(?:con\s*edison|pg&e|national\s*grid|edf|deutsche\s*telekom|vodafone|origin\s*energy|sydney\s*water)\b/i, name: 'Utility Provider', category: 'Utilities' },
];

export function matchKnownMerchant(raw: string): { display: string; category: string | null; gateway: string | null } {
  const { merchant, gateway } = unwrapGateway(raw);
  const completed = merchant
    .replace(/\bmarketpla$/i, 'Marketplace')
    .replace(/\btechnolo$/i, 'Technologies')
    .replace(/\bcorporati$/i, 'Corporation')
    .replace(/\beducatio$/i, 'Education')
    .replace(/\bhomeopa$/i, 'Homeopathy')
    .replace(/\bhealth\s+sol$/i, 'Health Solutions')
    .replace(/\bdairy\s+far$/i, 'Dairy Farm')
    .replace(/\bprepaid\s+rec$/i, 'Prepaid Recharge')
    .replace(/\s+(?:pvt\.?\s*ltd\.?|private\s+limited|limited|ltd\.?|llp|inc\.?|corp\.?|gmbh|plc|s\.?a\.?)$/i, '')
    .trim();

  for (const rule of MERCHANT_COMPLETIONS) {
    if (rule.pattern.test(`${raw} ${completed}`)) {
      return { display: rule.name, category: rule.category, gateway };
    }
  }
  return { display: toSmartTitleCase(completed), category: null, gateway };
}

function inferCategoryFromPurpose(text: string, direction?: string | null): string | null {
  const isDebit = direction === 'debit';
  const isCredit = direction === 'credit';
  if (isCredit && /\b(?:salary|payroll|wages|stipend|wps)\b/i.test(text)) return 'Salary & Payroll';
  if (isCredit && /\b(?:dividend|nsc\s*maturity|redemption|chennai\s*gpo)\b/i.test(text)) return 'Dividends & Returns';
  if (isCredit && /\b(?:invoice|consulting|client|freight|settlement|retainer)\b/i.test(text)) return 'Business & Client Receipts';
  if (isDebit && /\b(?:rent|loyer|miete|alquiler|landlord)\b/i.test(text)) return 'Housing';
  if (isDebit && /\b(?:fees?|tuition|college|school|university|jee)\b/i.test(text)) return 'Education';
  if (isDebit && /\b(?:emi|loan|mortgage)\b/i.test(text)) return 'Loans & EMIs';
  if (isDebit && /\b(?:insurance|premium|lic)\b/i.test(text)) return 'Insurance';
  if (isDebit && /\b(?:gst|tds|itns|challan|tax|hmrc|irs|vat|municipal)\b/i.test(text)) return 'Taxes & Government';
  if (isDebit && /\b(?:electricity|water|gas|broadband|fiber|telecom|utility|billpay)\b/i.test(text)) return 'Utilities';
  return null;
}

function formatPartyTitle(
  railLabel: string,
  party: string,
  direction: string | null | undefined,
  lens: WorkspaceLens,
  purpose?: string | null,
  gateway?: string | null
): string {
  const isCredit = direction === 'credit';
  const via = gateway ? ` via ${gateway}` : '';
  const suffix = purpose ? ` — ${purpose}` : '';
  if (lens === 'ca') {
    return `${railLabel} ${isCredit ? 'Receipt' : 'Payment'} — ${party}${via}${suffix}`;
  }
  return isCredit
    ? `${railLabel} Received from ${party}${via}${suffix}`
    : `${party}${via}${suffix} (${railLabel})`;
}

/**
 * Universal Protocol & Rail Parser for All Indian + International Banks.
 * Never alters dates, amounts, or directions; strictly formats presentation & metadata.
 */
export function parseUniversalNarration(
  rawSource: string,
  direction?: string | null,
  lens: WorkspaceLens = 'personal'
): ParsedNarration | null {
  const source = cleanSpace(rawSource);
  if (!source) return null;

  const strippedTransferWrapper = source.replace(/^(?:BY|TO)\s+TRANSFER[- :]+/i, '');

  // 1a. Savings / Deposit Interest
  const intPd = source.match(/^(?:\d{6,18}\s*:\s*)?INT\.?\s*PD(?::\d+:(\d{2}-\d{2}-\d{4})\s*to\s*(\d{2}-\d{2}-\d{4}))?/i);
  if (intPd || /^(?:CREDIT|SAVINGS|DEPOSIT)\s+INTEREST(?:\s+CREDITED|\s+PAID)?\b/i.test(source)) {
    const period = intPd?.[1] && intPd?.[2] ? ` (${intPd[1]} to ${intPd[2]})` : '';
    return {
      title: lens === 'ca' ? `Bank Interest Receipt${period}` : `Savings Interest Credited${period}`,
      counterparty: 'Bank Interest',
      rail: 'interest',
      railLabel: 'Interest',
      gateway: null,
      category: 'Interest Income',
      reference: null,
      needsReview: false,
    };
  }

  // 1b. Bank Fees & Charges
  if (/^(?:SMS(?: ALERT)?\s*CHRG|MIN\s*BAL|AMC\s*FEE|DCARD\s*FEE|FOREX\s*(?:MRKUP|MARKUP)|MONTHLY\s+(?:MAINTENANCE|SERVICE)\s+FEE|OVERDRAFT\s+FEE|NSF\s+FEE|WIRE\s+FEE|FOREIGN\s+TRANSACTION\s+FEE)\b/i.test(source)) {
    const cleanFee = toSmartTitleCase(source.replace(/\d{6,}.*$/, '').trim());
    return {
      title: lens === 'ca' ? `Bank Charges — ${cleanFee}` : cleanFee,
      counterparty: 'Bank Charges',
      rail: 'bank_adjustment',
      railLabel: 'Bank Fee',
      gateway: null,
      category: 'Fees & Charges',
      reference: null,
      needsReview: false,
    };
  }

  // 1c. ATM Cash Withdrawals (Kotak ATL/ATW, ICICI/SBI CWDR/NFS, Global ATM)
  const atm = source.match(/^(?:ATL|ATW|CWDR|ATM[- /]+WDL|NFS\/CASH\s*WDL|ATM[- ]CASH)(?:\/\d+)?(?:\/\d+)?\/([^/]+)(?:\/[\d: ]+(\d{8,18}))?/i);
  if (atm || /^(?:ATM|CASH)\s+(?:WITHDRAWAL|WDL)\b/i.test(source)) {
    const rawLoc = atm?.[1] ?? source.replace(/^(?:ATM|CASH)\s+(?:WITHDRAWAL|WDL)\s*/i, '');
    const loc = toSmartTitleCase(
      rawLoc
        .replace(/^\+/, '')
        .replace(/\d{6,}.*$/, '')
        .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, '')
        .replace(/\b\d{6}\b/g, '')
        .replace(/(?:MUMBAIM?|MUMBAI\s*SOUTH|SOUTH)\d{0,6}$/i, ' Mumbai')
        .trim()
    );
    return {
      title: lens === 'ca' ? `Cash Withdrawal (ATM)${loc ? ` — ${loc}` : ''}` : `ATM Cash Withdrawal${loc ? ` — ${loc}` : ''}`,
      counterparty: loc || 'ATM',
      rail: 'atm',
      railLabel: 'ATM',
      gateway: null,
      category: 'Cash & ATM',
      reference: atm?.[2] ?? null,
      needsReview: false,
    };
  }

  // 1d. Credit Card Bill Repayments
  const ccCard = source.match(/(?:I\.?B\.?\s*TRF\s*TO\s*CARD\s*(?:NO\.?\s*)?|CREDIT\s*CARD\s*(?:PAYMENT|AUTOPAY|BILL)\s*(?:NO\.?\s*)?)[0-9X*]{4,14}(\d{4})(?:.*?(\d{7,18}))?/i);
  if (ccCard || /^(?:CHASE|AMEX|CITI|CAPITAL\s*ONE|BARCLAYCARD|HDFC|ICICI|SBI)\s+(?:CREDIT\s+)?CARD\s+(?:AUTOPAY|PAYMENT)/i.test(source)) {
    const last4 = ccCard?.[1];
    const suffix = last4 ? ` (•••• ${last4})` : '';
    return {
      title: lens === 'ca' ? `Credit Card Settlement${suffix}` : `Credit Card Bill Payment${suffix}`,
      counterparty: last4 ? `Credit Card •••• ${last4}` : 'Credit Card',
      rail: 'internet_banking',
      railLabel: 'Card Bill',
      gateway: null,
      category: 'Credit Card Payments',
      reference: ccCard?.[2] ?? null,
      needsReview: false,
    };
  }

  // 1e. Cheque Clearing & Cheque Returns
  const clg = source.match(/^(BY|TO)\s+CLG\s+INST\s+(\d+)\/(\d{2}-\d{2}-\d{2,4})\/([A-Z]+)\/([A-Z]+)/i);
  if (clg) {
    const bank = toSmartTitleCase(clg[4]);
    const city = toSmartTitleCase(clg[5]);
    return {
      title: clg[1].toUpperCase() === 'BY' ? `Cheque Clearing Deposit (${bank} ${city})` : `Cheque Clearing Payment (${bank} ${city})`,
      counterparty: `${bank} Clearing`,
      rail: 'cheque',
      railLabel: 'Cheque',
      gateway: null,
      category: 'Transfers',
      reference: clg[2],
      needsReview: true,
    };
  }
  const chqPaid = source.match(/^CHQ\s+PAID[- /]+(?:MICR\s+CTS[- /]+)?(\d+)[- /]+(.+)$/i);
  if (chqPaid) {
    const { display, category } = matchKnownMerchant(chqPaid[2]);
    return {
      title: lens === 'ca' ? `Cheque Payment #${chqPaid[1]} — ${display}` : `Cheque Paid to ${display} (#${chqPaid[1]})`,
      counterparty: display,
      rail: 'cheque',
      railLabel: 'Cheque',
      gateway: null,
      category: category ?? 'Transfers',
      reference: chqPaid[1],
      needsReview: !category,
    };
  }
  const rtn = source.match(/^O\/W\s*RTN:(\d+):(.+)$/i);
  if (rtn) {
    return {
      title: `Outward Cheque Returned Unpaid (${toSmartTitleCase(rtn[2])})`,
      counterparty: 'Cheque Return',
      rail: 'cheque',
      railLabel: 'Cheque Return',
      gateway: null,
      category: 'Refunds & Reversals',
      reference: rtn[1],
      needsReview: false,
    };
  }

  // 2a. UPI Reversals / Adjustments (UPI_CRADJ_...)
  const upiAdj = strippedTransferWrapper.match(/^UPI[_/-]?(CRADJ|DRADJ)[_/-][A-Z0-9]+[_/-][A-Z]+[_/-]\d{6}[_/-](\d{6}\s*\d{6})/i);
  if (upiAdj) {
    const rrn = upiAdj[2].replace(/\s+/g, '');
    return {
      title: lens === 'ca' ? `UPI Reversal / Adjustment (RRN ${rrn})` : 'UPI Failed Transaction Reversal',
      counterparty: 'UPI Adjustment',
      rail: 'bank_adjustment',
      railLabel: 'UPI Reversal',
      gateway: null,
      category: 'Refunds & Reversals',
      reference: rrn,
      needsReview: false,
    };
  }

  // 2b. Universal UPI
  if (/^UPI(?:AB|AR)?[/|-]/i.test(strippedTransferWrapper)) {
    const body = strippedTransferWrapper.replace(/^UPI(?:AB|AR)?[/|-]/i, '');
    const tokens = (body.includes('/') ? body.split('/') : body.split('-')).map(cleanSpace).filter(Boolean);
    const filtered = tokens.filter(
      (t) =>
        !/^(?:DR|CR|DEBIT|CREDIT|P2M|P2P|P2A|UPI|NA|N\/A)$/i.test(t) &&
        !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(t) &&
        !IFSC_BANKS[t.toUpperCase()]
    );
    const rrn = filtered.find((t) => /^\d{10,18}$/.test(t)) ?? null;
    const textTokens = filtered.filter((t) => !/^\d{10,18}$/.test(t) && !/^UPI[- :]?\d+$/i.test(t));

    const nonHandle = textTokens.find((t) => !t.includes('@'));
    const handle = textTokens.find((t) => t.includes('@'));
    const rawPayee =
      nonHandle ??
      (handle ? handle.split('@')[0].replace(/[-._\d]+/g, ' ').trim() : 'UPI Counterparty');
    const remarkTokens = textTokens.filter((t) => t !== nonHandle && t !== handle);
    const remark = remarkTokens.join(' ').replace(/\s*UPI[- :]?\d+$/i, '').trim();

    const isRefund = /\brefund\b/i.test(remark);
    const { display, category, gateway } = matchKnownMerchant(`${rawPayee} ${remark}`);
    const purposeCat = category ?? inferCategoryFromPurpose(remark, direction);
    const cleanRemark =
      remark && !/^(?:sent\s+using|pay\s*for|payvia|upi\s*intent|upi|rewarded)/i.test(remark)
        ? toSmartTitleCase(remark)
        : null;

    if (isRefund) {
      return {
        title: lens === 'ca' ? `UPI Refund Receipt — ${display}` : `Refund from ${display} (UPI)`,
        counterparty: display,
        rail: 'upi',
        railLabel: 'UPI',
        gateway,
        category: 'Refunds & Reversals',
        reference: rrn,
        needsReview: false,
      };
    }

    return {
      title: formatPartyTitle('UPI', display, direction, lens, cleanRemark, gateway),
      counterparty: display,
      rail: 'upi',
      railLabel: 'UPI',
      gateway,
      category: purposeCat,
      reference: rrn,
      needsReview: !purposeCat,
    };
  }

  // 2c. Indian IMPS
  const kotakSentImps = strippedTransferWrapper.match(/^SentIMPS(\d{10,16})([A-Za-z .]+)\/([A-Z]{4})[A-Z0-9]*\/([^/]+?)(?:\s+IMPS[- :]?(\d+))?$/i);
  if (kotakSentImps) {
    const party = toSmartTitleCase(kotakSentImps[2].trim());
    const remark = toSmartTitleCase(kotakSentImps[4].trim());
    const cat = inferCategoryFromPurpose(remark, direction) ?? 'Transfers';
    return {
      title: formatPartyTitle('IMPS', party, 'debit', lens, remark),
      counterparty: party,
      rail: 'imps',
      railLabel: 'IMPS',
      gateway: null,
      category: cat,
      reference: kotakSentImps[5] ?? kotakSentImps[1],
      needsReview: cat === 'Transfers',
    };
  }

  const slashOrDashImps = strippedTransferWrapper.match(/^(?:Recd:)?(?:MMT\/)?IMPS(?:\/P2A)?[/|-](\d{10,18})[/|-]([^/|-]+)[/|-]([^/|-]+)(?:[/|-]([^/|-]+))?(?:[/|-]([^/|-]+))?/i);
  if (slashOrDashImps) {
    const rrn = slashOrDashImps[1];
    const seg2 = slashOrDashImps[2].trim();
    const seg3 = slashOrDashImps[3].trim();
    const seg4 = slashOrDashImps[4]?.trim() ?? '';
    const seg5 = slashOrDashImps[5]?.trim() ?? '';
    const isIciciOrder = Boolean(seg4 && IFSC_BANKS[seg4.slice(0, 4).toUpperCase()]);
    const party = toSmartTitleCase(isIciciOrder ? seg3 : seg2);
    const remarkRaw = isIciciOrder
      ? seg2
      : [seg4, seg5].filter((s) => s && !/^X*\d{3,6}$/i.test(s) && !IFSC_BANKS[s.slice(0, 4).toUpperCase()]).join(' ');
    const remark = remarkRaw ? toSmartTitleCase(remarkRaw.replace(/\s+IMPS[- :]?\d+$/i, '')) : null;
    const cat = inferCategoryFromPurpose(`${party} ${remark ?? ''}`, direction) ?? 'Transfers';
    return {
      title: formatPartyTitle('IMPS', party, direction, lens, remark),
      counterparty: party,
      rail: 'imps',
      railLabel: 'IMPS',
      gateway: null,
      category: cat,
      reference: rrn,
      needsReview: cat === 'Transfers',
    };
  }

  // 2d. Indian NEFT / RTGS
  const neftRtgs = strippedTransferWrapper.match(/^(NEFT|RTGS)(?:\s+(?:CR|DR))?[*:/ -]+(.+)$/i);
  if (neftRtgs) {
    const railName = neftRtgs[1].toUpperCase();
    const parts = neftRtgs[2]
      .split(/[*:/-]+/)
      .map(cleanSpace)
      .filter(
        (p) =>
          p &&
          !/^(?:CR|DR|INW|OUT)$/i.test(p) &&
          !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(p) &&
          !/^(?=[A-Z0-9]*\d)[A-Z0-9]{10,24}$/i.test(p)
      );
    let rawParty = parts[0] ?? '';
    if (parts.length === 1) {
      rawParty = parts[0]
        .replace(/^(?=[A-Z0-9]*\d)[A-Z0-9]{12,22}\s+/i, '')
        .replace(/\s+[A-Z]{4}0[A-Z0-9]{0,6}$/i, '')
        .trim();
    }
    const utrMatch = neftRtgs[2].match(/\b(?=[A-Z0-9]*\d)[A-Z0-9]{12,24}\b/i);
    const { display, category } = matchKnownMerchant(rawParty || `${railName} Counterparty`);
    const remark = parts.length > 1 ? toSmartTitleCase(parts.slice(1).join(' ')) : null;
    const cat = category ?? inferCategoryFromPurpose(`${display} ${remark ?? ''}`, direction) ?? 'Transfers';
    return {
      title: formatPartyTitle(railName, display, direction, lens, remark),
      counterparty: display,
      rail: railName === 'RTGS' ? 'rtgs' : 'neft',
      railLabel: railName,
      gateway: null,
      category: cat,
      reference: utrMatch?.[0] ?? null,
      needsReview: cat === 'Transfers',
    };
  }

  // 2e. Kotak IB: Internet Banking & NACH / ACH Mandates
  const ib = source.match(/^IB:(.+?)(?:\s+(?:MWFA|KKBKH)[A-Z0-9-]+)?$/i);
  if (ib) {
    const body = ib[1].trim();
    if (/own\s*a\/?c/i.test(body)) {
      return {
        title: lens === 'ca' ? 'Contra — Own Account Transfer' : 'Self Transfer (Own Account)',
        counterparty: 'Own Account',
        rail: 'internet_banking',
        railLabel: 'Online Transfer',
        gateway: null,
        category: 'Transfers',
        reference: null,
        needsReview: false,
      };
    }
    if (/nsc\s*maturity/i.test(body)) {
      return {
        title: lens === 'ca' ? 'NSC Maturity Proceeds Receipt' : 'NSC Maturity Credited',
        counterparty: 'National Savings Certificate',
        rail: 'internet_banking',
        railLabel: 'Online Transfer',
        gateway: null,
        category: 'Dividends & Returns',
        reference: null,
        needsReview: false,
      };
    }
    const { display, category } = matchKnownMerchant(body);
    const cat = category ?? inferCategoryFromPurpose(body, direction);
    return {
      title: `Online Transfer — ${display}`,
      counterparty: display,
      rail: 'internet_banking',
      railLabel: 'Online Transfer',
      gateway: null,
      category: cat,
      reference: null,
      needsReview: !cat,
    };
  }

  const nach = source.match(/^(?:NACH|ECS|ACH)[-/](?:\d+[-/])?(CR|DR)[-/]([^-/]+)(?:[-/]([^-/]+))?/i);
  if (nach) {
    const { display, category } = matchKnownMerchant(nach[2]);
    const cat = category ?? inferCategoryFromPurpose(`${nach[2]} ${nach[3] ?? ''}`, direction);
    return {
      title: nach[1].toUpperCase() === 'CR' ? `NACH Credit — ${display}` : `NACH Auto-Debit — ${display}`,
      counterparty: display,
      rail: 'nach',
      railLabel: 'NACH',
      gateway: null,
      category: cat,
      reference: null,
      needsReview: !cat,
    };
  }

  // 3a. US NACHA ACH Key-Value Format
  if (/\b(?:ORIG\s+CO\s+NAME:|CO\s+ENTRY\s+DESCR:|ACH\s+(?:CREDIT|DEBIT))\b/i.test(source)) {
    const origCo = source.match(/ORIG\s+CO\s+NAME:([^:]+?)(?=\s+(?:ORIG\s+ID|DESC\s+DATE|CO\s+ENTRY|SEC|TRACE|IND)|$)/i)?.[1]?.trim();
    const entryDescr = source.match(/CO\s+ENTRY\s+DESCR:([^:]+?)(?=\s+(?:SEC|TRACE|EED|IND)|$)/i)?.[1]?.trim();
    const trace = source.match(/TRACE#?:?\s*(\d{8,20})/i)?.[1] ?? null;
    const rawParty =
      origCo ??
      source
        .replace(/^ACH\s+(?:CREDIT|DEBIT)\s+/i, '')
        .replace(/\b(?:PPD|CCD|WEB|TEL|IAT|CTX|TRACE\s*\d+)\b.*$/i, '')
        .trim();
    const { display, category, gateway } = matchKnownMerchant(rawParty);
    const cleanDescr = entryDescr && !/^(?:PPD|CCD|WEB)$/i.test(entryDescr) ? toSmartTitleCase(entryDescr) : null;
    const cat = category ?? inferCategoryFromPurpose(`${display} ${cleanDescr ?? ''}`, direction);
    return {
      title: formatPartyTitle('ACH', display, direction, lens, cleanDescr, gateway),
      counterparty: display,
      rail: 'ach',
      railLabel: 'ACH',
      gateway,
      category: cat,
      reference: trace,
      needsReview: !cat,
    };
  }

  // 3b. US Zelle / FedNow / RTP / Fedwire
  const zelle = source.match(/^ZELLE\s+(?:PAYMENT\s+)?(FROM|TO)\s+(.+?)(?:\s+(?:CONF#|JPM|REF)\s*[:#]?\s*([A-Z0-9]+))?$/i);
  if (zelle) {
    const party = toSmartTitleCase(zelle[2].trim());
    return {
      title: formatPartyTitle('Zelle', party, zelle[1].toUpperCase() === 'FROM' ? 'credit' : 'debit', lens),
      counterparty: party,
      rail: 'zelle',
      railLabel: 'Zelle',
      gateway: null,
      category: 'Transfers',
      reference: zelle[3] ?? null,
      needsReview: true,
    };
  }

  const fedInstant = source.match(/^(FEDNOW|RTP|FEDWIRE|WIRE)\s+(?:INSTANT\s+)?(?:PAYMENT|CREDIT|DEBIT|TRANSFER)?\s*(?:TO|FROM|VIA|B\/O)?[: ]+(.+?)(?:\s+REF[:# ]+([A-Z0-9]+))?$/i);
  if (fedInstant) {
    const railTag = fedInstant[1].toUpperCase();
    const { display, category, gateway } = matchKnownMerchant(fedInstant[2].replace(/^.*?B\/O:\s*/i, ''));
    const cat = category ?? inferCategoryFromPurpose(display, direction) ?? 'Transfers';
    return {
      title: formatPartyTitle(toSmartTitleCase(railTag), display, direction, lens, null, gateway),
      counterparty: display,
      rail: railTag === 'FEDNOW' ? 'fednow' : railTag === 'RTP' ? 'rtp' : 'wire',
      railLabel: toSmartTitleCase(railTag),
      gateway,
      category: cat,
      reference: fedInstant[3] ?? null,
      needsReview: cat === 'Transfers',
    };
  }

  // 3c. UK Faster Payments, Direct Debit, Standing Order, CHAPS, BACS
  const ukRail = source.match(/^(FP|FASTER\s+PAYMENTS?|DIRECT\s+DEBIT|STANDING\s+ORDER|CHAPS(?:\s+TRANSFER)?|BACS)\s+(?:\d{2}[A-Z]{3}\d{2}\s+\d{2}:\d{2}\s+)?(?:FROM|TO\s+)?(.+?)(?:\s+(?:BGC|DDR|STO|REF)\s*[:#]?\s*([A-Z0-9-]+))?$/i);
  if (ukRail) {
    const code = ukRail[1].toUpperCase();
    const railLabel = code.startsWith('FP') || code.startsWith('FASTER')
      ? 'Faster Payments'
      : code.startsWith('DIRECT')
        ? 'Direct Debit'
        : code.startsWith('STANDING')
          ? 'Standing Order'
          : code.startsWith('CHAPS')
            ? 'CHAPS'
            : 'BACS';
    const { display, category, gateway } = matchKnownMerchant(ukRail[2].replace(/\bINV[- #]?\d+.*$/i, ''));
    const cat = category ?? inferCategoryFromPurpose(ukRail[2], direction);
    return {
      title: formatPartyTitle(railLabel, display, direction, lens, null, gateway),
      counterparty: display,
      rail: railLabel === 'Faster Payments' ? 'faster_payments' : railLabel === 'Direct Debit' ? 'direct_debit' : railLabel === 'Standing Order' ? 'standing_order' : railLabel === 'CHAPS' ? 'wire' : 'bacs',
      railLabel,
      gateway,
      category: cat,
      reference: ukRail[3] ?? null,
      needsReview: !cat,
    };
  }

  // 3d. EU / SEPA
  const sepa = source.match(/^(?:SEPA\s+)?(CREDIT\s+TRANSFER|LASTSCHRIFT|ÜBERWEISUNG|UEBERWEISUNG|VIREMENT(?:\s+SEPA)?|PR[ÉE]L[ÈE]VEMENT(?:\s+SEPA)?|ADEUDO\s+DIRECTO|BONIFICO(?:\s+SEPA)?)\s*(?:(?:FROM|DE|VON|AN|A)\b|:)?\s*(.+)$/i);
  if (sepa) {
    const body = sepa[2];
    const svwz = body.match(/(?:SVWZ\+|LIBELLE:|REMI\/)([^+]+?)(?=\s+(?:EREF|MREF|CRED|KREF)\+|$)/i)?.[1]?.trim();
    const eref = body.match(/(?:EREF\+|REF:|\/EREF\/)([A-Z0-9-]+)/i)?.[1] ?? null;
    const rawParty = body.replace(/\s+(?:EREF|SVWZ|MREF|CRED|KREF)\+.*$/i, '').replace(/\s+(?:LIBELLE|REF):.*$/i, '').trim();
    const { display, category, gateway } = matchKnownMerchant(rawParty);
    const purpose = svwz ? toSmartTitleCase(svwz) : null;
    const cat = category ?? inferCategoryFromPurpose(`${display} ${purpose ?? ''}`, direction);
    return {
      title: formatPartyTitle('SEPA', display, direction, lens, purpose, gateway),
      counterparty: display,
      rail: 'sepa',
      railLabel: 'SEPA',
      gateway,
      category: cat,
      reference: eref,
      needsReview: !cat,
    };
  }

  // 3e. Canada Interac, Australia Osko/PayID/BPAY, Singapore PayNow/FAST, LATAM PIX/SPEI, GCC UAEFTS/WPS/SADAD
  const globalInstant = source.match(/^(INTERAC\s+E-TRANSFER|OSKO\s+PAYMENT|BPAY\s+PAYMENT|PAYNOW(?:\s+FAST\s+TRANSFER)?|DUITNOW|PIX(?:\s+(?:ENVIADO|RECEBIDO))?|SPEI|UAEFTS|WPS|SADAD)\s*(?:(?:RECEIVED\s+FROM|SENT\s+TO|FROM|TO|CREDIT|DEBIT|CR|DR)\b\s*(?:(?:FROM|TO)\b)?|[-:])?\s*(.+)$/i);
  if (globalInstant) {
    const rawRail = globalInstant[1].toUpperCase();
    const railLabel = rawRail.startsWith('INTERAC')
      ? 'Interac e-Transfer'
      : rawRail.startsWith('OSKO')
        ? 'Osko / PayID'
        : rawRail.startsWith('BPAY')
          ? 'BPAY'
          : rawRail.startsWith('PAYNOW')
            ? 'PayNow'
            : rawRail.startsWith('PIX')
              ? 'PIX'
              : toSmartTitleCase(rawRail.split(' ')[0]);
    const cleanedTail = globalInstant[2]
      .replace(/\s+(?:PAYID|BILLER\s+CODE|OTHR|REF|CPF|CNPJ)\b.*$/i, '')
      .replace(/^[-\s:]+/, '')
      .trim();
    const ref = globalInstant[2].match(/\b(?:REF|OTHR)\s*[:#]?\s*([A-Z0-9]{6,24})/i)?.[1] ?? null;
    const { display, category, gateway } = matchKnownMerchant(cleanedTail);
    const cat = category ?? inferCategoryFromPurpose(display, direction) ?? (rawRail.startsWith('BPAY') ? 'Utilities' : 'Transfers');
    return {
      title: formatPartyTitle(railLabel, display, direction, lens, null, gateway),
      counterparty: display,
      rail: 'other',
      railLabel,
      gateway,
      category: cat,
      reference: ref,
      needsReview: cat === 'Transfers',
    };
  }

  // 3f. SWIFT MT940 :86:
  if (/^:86:/.test(source) || /\/(?:ORDP|BENM|REMI|EREF)\//.test(source)) {
    const partyRaw = source.match(/\/(?:ORDP|BENM)\/([^/]+)/)?.[1] ?? '';
    const remiRaw = source.match(/\/REMI\/([^/]+)/)?.[1] ?? '';
    const eref = source.match(/\/EREF\/([^/]+)/)?.[1] ?? null;
    if (partyRaw) {
      const { display, category, gateway } = matchKnownMerchant(partyRaw);
      const purpose = remiRaw ? toSmartTitleCase(remiRaw) : null;
      const cat = category ?? inferCategoryFromPurpose(`${display} ${purpose ?? ''}`, direction) ?? 'Transfers';
      return {
        title: formatPartyTitle('SWIFT', display, direction, lens, purpose, gateway),
        counterparty: display,
        rail: 'wire',
        railLabel: 'SWIFT',
        gateway,
        category: cat,
        reference: eref,
        needsReview: cat === 'Transfers',
      };
    }
  }

  // 3g. Global Card / POS Purchases
  const card = source.match(/^(?:PCD\/\d+\/|CHECKCARD\s+\d{4}\s+|POS\s+(?:DEBIT|PURCHASE)\s+|(?:POS|PRCR|ECOM)\/)/i);
  if (card) {
    const body = source
      .replace(card[0], '')
      .split('/')[0]
      .replace(/\s+\d{12,24}$/, '')
      .replace(/\s+[A-Z]{2}\s*$/, '')
      .trim();
    const { display, category, gateway } = matchKnownMerchant(body);
    return {
      title: lens === 'ca' ? `Card Payment — ${display}${gateway ? ` via ${gateway}` : ''}` : `${display}${gateway ? ` via ${gateway}` : ''} (Card)`,
      counterparty: display,
      rail: 'card',
      railLabel: 'Card',
      gateway,
      category: category ?? inferCategoryFromPurpose(display, direction),
      reference: source.match(/\b(\d{10,23})\b/)?.[1] ?? null,
      needsReview: !category,
    };
  }

  return null;
}
