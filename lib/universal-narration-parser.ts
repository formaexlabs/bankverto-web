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
    'ACH', 'AePS', 'ATM', 'BACS', 'BBPS', 'BESCOM', 'BEST', 'BPAY', 'BPCL', 'BSNL', 'BWSSB',
    'CA', 'CBDT', 'CBIC', 'CDSL', 'CESC', 'CHAPS', 'CTS', 'DBT', 'ECS', 'EFT', 'EFTPOS', 'EMI',
    'EPFO', 'ESIC', 'FAST', 'FD', 'FPS', 'FTS', 'GIRO', 'GPay', 'GST', 'GSTIN', 'HDFC', 'HMRC',
    'HPCL', 'ICICI', 'IDFC', 'IFSC', 'IMPS', 'INR', 'IOCL', 'IRCTC', 'IRS', 'JEE', 'Jio',
    'KFintech', 'KYC', 'LIC', 'LLC', 'LLP', 'Ltd', 'MAHADISCOM', 'MCGM', 'MSEDCL', 'MTNL',
    'NACH', 'NCMC', 'NEFT', 'NPP', 'NSC', 'NSDL', 'OD', 'OSKO', 'PAD', 'PAN', 'POS', 'Pvt',
    'RBI', 'RD', 'RRN', 'RTGS', 'RTP', 'SADAD', 'SBI', 'SEPA', 'SIP', 'SPEI', 'SWIFT', 'TDS',
    'TCS', 'TNEB', 'UPI', 'USA', 'USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD', 'SGD', 'UTR', 'VAT',
    'WPS', 'CAMS', 'CRED', 'BookMyShow', 'JioPay', 'PayID', 'PayNow', 'PayPal', 'Paytm',
    'PhonePe', 'Razorpay', 'RuPay', 'YouTube', 'LinkedIn', 'iTunes', 'iCloud', 'eBay', 'SaaS',
    'PharmEasy', 'AirFiber', 'Magicpin', 'Zepto', 'Zomato', 'Swiggy', 'Blinkit', 'Meesho',
    'Amazon', 'Flipkart', 'Uber', 'Ola', 'Zerodha', 'Groww', 'Airtel', 'BigBasket', 'Innovist',
    'DuitNow', 'FedNow', 'Interac', 'IndusInd', 'Kotak', 'Axis', 'PNB', 'BOB',
  ].map((w) => [w.toLowerCase(), w])
);

export function toSmartTitleCase(value: string): string {
  const normalized = value
    .replace(/\bprivate\s+limited\b/gi, 'Pvt Ltd')
    .replace(/\bpvt\.?\s*ltd\.?\b/gi, 'Pvt Ltd')
    .replace(/\bl\.?l\.?p\.?\b/gi, 'LLP')
    .replace(/\blimited\b/gi, 'Ltd');
  return normalized.replace(/[@\w.+-]+@[\w.-]+|[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}]+)*/gu, (word) => {
    if (/[\d@]/.test(word)) return word;
    return ACRONYMS.get(word.toLowerCase()) ?? word[0].toUpperCase() + word.slice(1).toLowerCase();
  });
}

const IFSC_BANKS: Record<string, string> = {
  SBIN: 'SBI', HDFC: 'HDFC', ICIC: 'ICICI', UTIB: 'Axis', KKBK: 'Kotak',
  PUNB: 'PNB', BARB: 'Bank of Baroda', CNRB: 'Canara', UBIN: 'Union Bank',
  YESB: 'Yes Bank', INDB: 'IndusInd', IDFB: 'IDFC First', FDRL: 'Federal Bank',
  RATN: 'RBL', BDBL: 'Bandhan', AUBL: 'AU Bank', DCBL: 'DCB', MAHB: 'Bank of Maharashtra',
  KVBL: 'Karur Vysya', SIBL: 'South Indian Bank', CSBK: 'CSB Bank', TMBL: 'Tamilnad Mercantile',
  IOBA: 'IOB', BKID: 'Bank of India', CBIN: 'Central Bank', PSIB: 'Punjab & Sind Bank',
  UCBA: 'UCO Bank', JAKA: 'J&K Bank', SRCB: 'Saraswat Bank', COSB: 'Cosmos Bank',
  SVCB: 'SVC Bank', NKGS: 'NKGSB Bank', APMC: 'Cooperative Bank',
};

const SCRUB_IFSC_CODES = new Set([
  'BARB', 'HDFC', 'ICIC', 'AIRP', 'UTIB', 'YESB', 'KKBK', 'STCB', 'PPIW',
  'SBIN', 'UBIN', 'FDRL', 'IDFB', 'RATN', 'HSBC', 'SBIP', 'PUNB', 'CNRB',
  'SRCB', 'INDB', 'MAHB', 'DNSB', 'SURY', 'NSPB',
]);

const BANK_SHORTCODES = new Set([
  ...Object.keys(IFSC_BANKS),
  ...SCRUB_IFSC_CODES,
  'SBI', 'HDFC', 'ICICI', 'AXIS', 'KOTAK', 'PNB', 'BOB', 'UBI', 'UBOI', 'IDFC', 'YES', 'YESBANK',
  'INDUS', 'INDUSIND', 'FEDERAL', 'CANARA', 'AIRP', 'JIOPAY', 'PAYTM', 'OKAXIS', 'OKICICI', 'OKSBI',
  'OKHDFCBANK', 'YBL', 'IBL', 'AXL', 'UPI', 'BHIM',
]);

function collapseSplitIfscToken(token: string): string {
  const m = token.trim().match(/^([A-Za-z]{1,3})\s+([A-Za-z]{1,3})$/);
  if (m) {
    const joined = (m[1] + m[2]).toUpperCase();
    if (joined.length === 4 && (SCRUB_IFSC_CODES.has(joined) || BANK_SHORTCODES.has(joined))) {
      return joined;
    }
  }
  return token;
}

const TRAILING_REMARK_WORDS = /^(?:rent|salary|invoice|reimbursement|loan|emi)$/i;
const BUSINESS_NAME_WORD_RE = /\b(?:pvt|private|ltd|limited|llp|inc|corp|corporation|enterprises?|traders|industries|associates|logistics|solutions|technologies|infotech|services|pharma|hospital|clinic|hardware|packaging|printers|hub|store|shop|mart|motors|rentals?|finance|bank|trust|agency|builders|developers|consultants?|exports?|imports?|foods|cafe|hotel|restaurant|studio|works|group|company|co|center|centre|mall|plaza|pharmacy|medicals?)\b/i;

function stripTrailingPurposeRemark(tokens: string[]): string[] {
  if (tokens.length < 3) return tokens;
  const last = tokens[tokens.length - 1];
  if (!TRAILING_REMARK_WORDS.test(last)) return tokens;
  const prefix = tokens.slice(0, -1);
  const prefixText = prefix.join(' ');
  if (prefix.length < 2 || BUSINESS_NAME_WORD_RE.test(prefixText)) return tokens;
  if (!prefix.every((t) => /^[A-Za-z][A-Za-z'.-]*$/.test(t))) return tokens;
  return prefix;
}

function stripTrailingSplitOrUnsplitIfsc(tokens: string[]): string[] {
  const out = [...tokens];
  while (out.length > 1) {
    const last = out[out.length - 1];
    if (SCRUB_IFSC_CODES.has(last.toUpperCase()) || BANK_SHORTCODES.has(last.toUpperCase())) {
      out.pop();
      continue;
    }
    if (out.length >= 3) {
      const prev = out[out.length - 2];
      if (/^[A-Za-z]{1,3}$/.test(prev) && /^[A-Za-z]{1,3}$/.test(last)) {
        const joined = (prev + last).toUpperCase();
        if (joined.length === 4 && SCRUB_IFSC_CODES.has(joined)) {
          out.pop();
          out.pop();
          continue;
        }
      }
    }
    break;
  }
  return out;
}

function cleanNachDividendParty(raw: string, isNachCredit: boolean, isDividend: boolean): string {
  const pre = cleanSpace(raw).replace(/-\d{5,}$/, '');
  if (isNachCredit) {
    if (/\bashok\s*leyltd\b/i.test(pre)) return 'Ashok Leyland';
    if (/\bseil\b/i.test(pre) && isDividend) return 'SEIL';
    if (/\bcanbank\b/i.test(pre) && isDividend) return 'Canara Bank';
    if (/\binb\b/i.test(pre) && isDividend) return 'Indian Bank';
    if (isDividend && /^jsl\b/i.test(pre)) return 'Jindal Stainless';
  }
  return pre
    .replace(/\b(?:FIN\s+DIV(?:\s+\d{2,4})*|INT\s+DIV(?:\s+\d{2,4})*|DIV\s+\d{2,4}|IDV\d*)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const NACH_PRESERVED_NAMES = new Set(['Ashok Leyland', 'Jindal Stainless', 'SEIL', 'Canara Bank', 'Indian Bank']);

const ISSUER_BANK_PREFIX_RE = /^(?:rbl\s*bank|rblbank|axis\s*bank|axisbank|icici\s*bank|icicibank|hdfc\s*bank|hdfcbank|sbi\s*card|kotak\s*bank|indusind\s*bank)(?:\s+(?:ltd|limited))?$/i;

const KNOWN_BRAND_ALIASES: Array<[RegExp, string]> = [
  [/\bswiggy\s*instamart\b/i, 'Swiggy Instamart'],
  [/\bswiggy\b/i, 'Swiggy'],
  [/\b(?:eternal\s*limited|zomato(?:onlineord\w*)?)\b/i, 'Zomato'],
  [/\b(?:zepto\s*marketpla\w*|zeptoonline|zepto)\b/i, 'Zepto'],
  [/\bblinkit\b/i, 'Blinkit'],
  [/\bbigbasket\b/i, 'BigBasket'],
  [/\bamazon(?:\s*pay|\s*india|\s*mktp)?\b/i, 'Amazon'],
  [/\bflipkart\b/i, 'Flipkart'],
  [/\buber(?:\s*(?:eats|trip|ride|india))?\b/i, 'Uber'],
  [/\bola(?:\s*(?:cabs|money|electric))?\b/i, 'Ola'],
  [/\birctc\b/i, 'IRCTC'],
  [/\bzerodha(?:\s*broking\w*)?\b/i, 'Zerodha'],
  [/\bidfc\s*first\s*bank\b/i, 'IDFC First Bank'],
  [/\b(?:raise\.?[rp]|raise\s*se(?:c(?:urities)?)?)\b/i, 'Raise Securities'],
  [/\bhdfc\s*sec(?:urities)?\b/i, 'HDFC Securities'],
  [/\btradetro(?:n)?\b/i, 'Tradetron'],
  [/\bgroww\b/i, 'Groww'],
  [/\b(?:bpcl|bharat\s+petroleum|bharat\s+p(?=\s*(?:$|[/|]|pinelab|fuel|petrol|diesel|pump|station)))\b/i, 'Bharat Petroleum'],
  [/\b(?:iocl|indian\s*o(?:il)?)\b/i, 'Indian Oil'],
  [/\b(?:h&m|hennes\s*n?)\b/i, 'H&M'],
  [/\bapple\s*se(?:rvices)?\b/i, 'Apple Media Services'],
  [/\b(?:bdpg2\.?i|indian\s*r(?:ailways)?)\b/i, 'IRCTC / Indian Railways'],
  [/\bgpayrec\b/i, 'Google Play'],
  [/\bzee5\b/i, 'Zee5'],
  [/\b(?:idfy|decfin)\b/i, 'Verification (Penny Drop)'],
  [/\bblue\s*dar(?:t)?\b/i, 'Blue Dart'],
  [/\btrae\b/i, 'Trae AI'],
  [/\blovable\b/i, 'Lovable'],
  [/\bgoogle\s*cloud\b/i, 'Google Cloud'],
  [/\bsamvardhana\s*mothers(?:h?ip|o(?:n)?)?\b/i, 'Samvardhana Motherson'],
  [/\bcanbank\b/i, 'Canara Bank'],
  [/\binb\s*(?:fin\s*)?div\b/i, 'Indian Bank'],
  [/\bseil\s*(?:fin\s*)?div\b/i, 'SEIL'],
  [/\bmoil(?:\s*(?:ltd|limited|fin\s*div|div))?\b/i, 'MOIL'],
  [/\bptc\s*india\b/i, 'PTC India'],
  [/\b(?:rail\s*vikas\s*nigam|rvnl)\b/i, 'Rail Vikas Nigam'],
  [/\bpvr\s+limi(?:t(?:ed)?)?\b/i, 'Pvr Limited'],
  [/\bindiaideas\b/i, 'IndiaIdeas (BillDesk Gateway)'],
  [/\bcred(?:\s*club|\.club)?\b/i, 'CRED'],
  [/\bairtel(?:\s*(?:prepaid|postpaid|payments|broadband|xstream))?\b/i, 'Airtel'],
  [/\b(?:jio\s*prepaid|jiofiber|jiomart|air\s*fiber|jio)\b/i, 'Jio'],
  [/\bbescom\b/i, 'BESCOM'],
  [/\bmsedcl\b/i, 'MSEDCL'],
  [/\bmahadiscom\b/i, 'MSEDCL'],
  [/\btneb\b/i, 'TNEB'],
  [/\bbwssb\b/i, 'BWSSB'],
  [/\b(?:brihan\s*mumbai\s*e|best\s*undertaking)\b/i, 'BEST Electricity'],
  [/\bmtnl\b/i, 'MTNL'],
  [/\bbsnl\b/i, 'BSNL'],
  [/\bpharmeasy\b/i, 'PharmEasy'],
  [/\bbookmyshow\b/i, 'BookMyShow'],
  [/\bmeesho\b/i, 'Meesho'],
  [/\brazorpay\b/i, 'Razorpay'],
  [/\bpaytm\b/i, 'Paytm'],
  [/\bphonepe\b/i, 'PhonePe'],
  [/\blic(?:pginew)?\b/i, 'LIC'],
  [/\bnetflix\b/i, 'Netflix'],
  [/\bspotify\b/i, 'Spotify'],
];

const ROUTING_NOISE_RE = /^(?:DR|CR|DEBIT|CREDIT|P2A|P2M|P2P|UPI|UPIAB|UPIAR|BHIM|INW|OUT|TRF|TFR|NA|N\/A|NONE|NULL|OK|REV|REF|TXN|IMPS|NEFT|RTGS|ACH|NACH|ECS|POS|ECOM|VPS|IPS|EBA|BIL|INF|CMS|CAM|MMT|MOB|INT|ONL|INET|IB)$/i;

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
  [/^(?:AMZN\s*MKTP|AMAZON)\s*[*:-]\s*/i, 'Amazon'],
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

const MERCHANT_COMPLETIONS: Array<{ pattern: RegExp; name: string; category: string | null }> = [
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
  { pattern: /\bamazon\s*pay\s*balance\b/i, name: 'Amazon Pay Balance', category: 'Transfers' },
  { pattern: /\bmobikwik\b/i, name: 'MobiKwik Wallet', category: 'Transfers' },
  { pattern: /\bpaytm\s*wallet\b/i, name: 'Paytm Wallet', category: 'Transfers' },
  { pattern: /\bphonepe\s*wallet\b/i, name: 'PhonePe Wallet', category: 'Transfers' },
  { pattern: /\bamazon(?:\s*pay|\s*india|\s*mktp)?\b/i, name: 'Amazon', category: 'Shopping' },
  { pattern: /\beureka\s*forbes\b/i, name: 'Eureka Forbes', category: 'Home & Maintenance' },
  { pattern: /\bnavneet\s*junior\b/i, name: 'Navneet Junior College', category: 'Education' },
  { pattern: /\bsharda\s*educatio\w*\b/i, name: 'Sharda Education', category: 'Education' },
  { pattern: /\bdirectorte\s*of\s*educ\w*\b/i, name: 'Directorate of Education', category: 'Education' },
  { pattern: /\blicpginew\b/i, name: 'LIC Insurance', category: 'Insurance' },
  { pattern: /\bzerodha\b/i, name: 'Zerodha', category: 'Investments' },
  { pattern: /\b(?:raise\.?[rp]|raise\s*se(?:c(?:urities)?)?)\b/i, name: 'Raise Securities', category: 'Investments' },
  { pattern: /\bhdfc\s*sec(?:urities)?\b/i, name: 'HDFC Securities', category: 'Investments' },
  { pattern: /\bgroww\b/i, name: 'Groww', category: 'Investments' },
  { pattern: /\b(?:bpcl|bharat\s+petroleum|bharat\s+p(?=\s*(?:$|[/|]|pinelab|fuel|petrol|diesel|pump|station)))\b/i, name: 'Bharat Petroleum', category: 'Transport' },
  { pattern: /\b(?:iocl|indian\s*o(?:il)?)\b/i, name: 'Indian Oil', category: 'Transport' },
  { pattern: /\b(?:h&m|hennes\s*n?)\b/i, name: 'H&M', category: 'Shopping' },
  { pattern: /\bapple\s*se(?:rvices)?\b/i, name: 'Apple Media Services', category: 'Subscriptions' },
  { pattern: /\b(?:bdpg2\.?i|indian\s*r(?:ailways)?)\b/i, name: 'IRCTC / Indian Railways', category: 'Transport' },
  { pattern: /\bgpayrec\b/i, name: 'Google Play', category: 'Subscriptions' },
  { pattern: /\bzee5\b/i, name: 'Zee5', category: 'Subscriptions' },
  { pattern: /\b(?:idfy|decfin)\b/i, name: 'Verification (Penny Drop)', category: 'Other' },
  { pattern: /\bblue\s*dar(?:t)?\b/i, name: 'Blue Dart', category: 'Business Purchases' },
  { pattern: /\btrae\b/i, name: 'Trae AI', category: 'Software & SaaS' },
  { pattern: /\blovable\b/i, name: 'Lovable', category: 'Software & SaaS' },
  { pattern: /\bgoogle\s*cloud\b/i, name: 'Google Cloud', category: 'Software & SaaS' },
  { pattern: /\bfastag\b/i, name: 'FASTag', category: 'Transport' },
  { pattern: /\bfyers(?:\s*se(?:curit\s*ies|curities)?)?(?=\b|[\s/])/i, name: 'Fyers Securities', category: 'Investments' },
  { pattern: /\bmstock\w*\b/i, name: 'mStock (Mirae Asset)', category: 'Investments' },
  { pattern: /\bmirae\s*asset(?:\s*capital(?:\s*markets)?)?\b/i, name: 'Mirae Asset Capital Markets', category: 'Investments' },
  { pattern: /\btradetro(?:n)?\b/i, name: 'Tradetron', category: 'Investments' },
  { pattern: /\bidfc\s*first\s*bank\b/i, name: 'IDFC First Bank', category: null },
  { pattern: /\bsamvardhana\s*mothers(?:h?ip|o(?:n)?)?\b/i, name: 'Samvardhana Motherson', category: null },
  { pattern: /\bcanbank\s*(?:fin\s*)?div\b/i, name: 'Canara Bank', category: null },
  { pattern: /\binb\s*(?:fin\s*)?div\b/i, name: 'Indian Bank', category: null },
  { pattern: /\bseil\s*(?:fin\s*)?div\b/i, name: 'SEIL', category: null },
  { pattern: /\bmoil(?:\s*(?:ltd|limited|fin\s*div|div))?\b/i, name: 'MOIL', category: null },
  { pattern: /\bptc\s*india\b/i, name: 'PTC India', category: null },
  { pattern: /\b(?:rail\s*vikas\s*nigam|rvnl)\b/i, name: 'Rail Vikas Nigam', category: null },
  { pattern: /\bpvr\s+limi(?:t(?:ed)?)?\b/i, name: 'Pvr Limited', category: 'Entertainment' },
  { pattern: /\bcred(?:\s*club|\.club)?\b/i, name: 'CRED', category: 'Credit Card Payments' },
  { pattern: /\bgoogle\s*india\s*di\w*\b/i, name: 'Google Pay Rewards', category: 'Refunds & Reversals' },
  { pattern: /\b(?:google\s*play|googleplay)\b/i, name: 'Google Play', category: 'Subscriptions' },
  { pattern: /\b(?:apple\s*me(?:dia)?|apple\.com\/bill|apple\s*services)\b/i, name: 'Apple Media Services', category: 'Subscriptions' },
  { pattern: /\b(?:liteload|upi\s*lite)\b/i, name: 'UPI Lite Top-Up', category: 'Transfers' },
  { pattern: /\bbookmysh\w*\b/i, name: 'BookMyShow', category: 'Entertainment' },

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
    const tokens = (body.includes('/') ? body.split('/') : body.split('-'))
      .map(cleanSpace)
      .filter(Boolean)
      .map(collapseSplitIfscToken);
    const filtered = tokens.filter(
      (t) =>
        !/^(?:DR|CR|DEBIT|CREDIT|P2M|P2P|P2A|UPI|NA|N\/A)$/i.test(t) &&
        !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(t) &&
        !IFSC_BANKS[t.toUpperCase()] &&
        !SCRUB_IFSC_CODES.has(t.toUpperCase())
    );
    const rrn = filtered.find((t) => /^\d{10,18}$/.test(t)) ?? null;
    const textTokens = filtered.filter((t) => !/^\d{10,18}$/.test(t) && !/^UPI[- :]?\d+$/i.test(t));

    const nonHandle = textTokens.find((t) => !t.includes('@'));
    const handle = textTokens.find((t) => t.includes('@'));
    const rawPayeeRaw =
      nonHandle ??
      (handle ? handle.split('@')[0].replace(/[-._\d]+/g, ' ').trim() : 'UPI Counterparty');
    const strippedPayeeTokens = stripTrailingSplitOrUnsplitIfsc(rawPayeeRaw.split(/\s+/).filter(Boolean));
    const trimmedPayeeTokens = stripTrailingPurposeRemark(strippedPayeeTokens);
    const inlineRemark = trimmedPayeeTokens.length < strippedPayeeTokens.length
      ? strippedPayeeTokens[strippedPayeeTokens.length - 1]
      : '';
    const rawPayee = trimmedPayeeTokens.join(' ').trim() || rawPayeeRaw;
    const payeeWordSet = new Set(rawPayee.toLowerCase().split(/\s+/).filter(Boolean));
    const remarkTokens = textTokens.filter((t) => {
      if (t === nonHandle || t === handle) return false;
      const lower = t.toLowerCase();
      // Drop bare VPA handle prefixes that merely repeat a word already in the payee name (e.g. ".../RAMESH KUMAR RENT/HDFC/ramesh/UPI").
      if (/^[a-z0-9._-]+$/i.test(lower) && payeeWordSet.has(lower)) return false;
      return true;
    });
    const remark = [inlineRemark, ...remarkTokens].filter(Boolean).join(' ').replace(/\s*UPI[- :]?\d+$/i, '').trim();

    const isRefund = /\brefund\b/i.test(remark);
    const tailForCoBrand = [handle ?? '', ...remarkTokens].join(' ');
    const knownFromCombined = matchKnownMerchant(`${rawPayee} ${remark}`);
    const knownFromPayee = matchKnownMerchant(rawPayee);
    let { display, category, gateway } = knownFromCombined.category !== null
      ? knownFromCombined
      : knownFromPayee;
    if (/\bgpayrec\b/i.test(source) && direction !== 'credit') {
      display = 'Google Play';
      category = 'Subscriptions';
    } else if (ISSUER_BANK_PREFIX_RE.test(display) && /amazon@|\bamazon\b/i.test(tailForCoBrand)) {
      display = 'Amazon';
      category = 'Shopping';
    }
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

  // 2d-2. BLKIFT / FIN_IFT / IFT Internal Bank Transfers
  if (/^(?:BLKIFT|FIN[_\s-]*IFT|IFT)[/|: -]/i.test(strippedTransferWrapper)) {
    const body = strippedTransferWrapper.replace(/^(?:BLKIFT|FIN[_\s-]*IFT|IFT)[/|: -]+/i, '');
    const parts = body
      .split(/[/|]+/)
      .map(cleanSpace)
      .filter((p) => p && !/^\d{6,18}$/.test(p) && !/^\d+OXY$/i.test(p) && !/^OnscreenPayment$/i.test(p) && !ROUTING_NOISE_RE.test(p));
    const emiLoan = /emi\s*debit/i.test(source);
    const party = emiLoan ? 'Loan Account (EMI Adjustment)' : parts[0] ? toSmartTitleCase(parts[0]) : 'Internal Account';
    return {
      title: emiLoan
        ? 'Loan EMI Adjustment'
        : direction === 'credit'
          ? `Internal Bank Transfer From ${party}`
          : `Internal Bank Transfer To ${party}`,
      counterparty: party,
      rail: 'internet_banking',
      railLabel: 'Online banking',
      gateway: null,
      category: emiLoan ? 'Loans & EMIs' : 'Transfers',
      reference: body.match(/\b(\d+OXY)\b/i)?.[1]?.toUpperCase() ?? source.match(/\b(?=[A-Z0-9]*\d)[A-Z0-9]{10,24}\b/i)?.[0] ?? null,
      needsReview: false,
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

  const nach = source.match(/^(?:NACH|ECS|ACH)(?:\s+(CR|DR|D|C))?[-/|: ]+(?:\d+[-/])?(?:(CR|DR|D|C)[-/|: ]+)?([^/|]+)(?:[/|]([^/|]+))?/i);
  if (nach) {
    const dirToken = (nach[1] || nach[2] || '').toUpperCase();
    const isNachCredit = direction === 'credit' || dirToken === 'CR' || dirToken === 'C';
    const isDividend = isNachCredit && (/\b(?:DIV|IDV|FIN\s*DIV|INT\s*DIV|INTERIM|FINAL\s*DIV|DIVIDEND)\b/i.test(source) || /\bINE[A-Z0-9]{9}/i.test(source));
    const rawParty = cleanNachDividendParty(nach[3], isNachCredit, isDividend);
    const { display: matchedDisplay, category } = matchKnownMerchant(rawParty);
    const display =
      isNachCredit && NACH_PRESERVED_NAMES.has(rawParty)
        ? rawParty
        : matchedDisplay;
    const cat = isDividend ? 'Dividends & Returns' : category ?? inferCategoryFromPurpose(`${rawParty} ${nach[4] ?? ''}`, direction);
    return {
      title: isDividend ? `NACH Dividend Credit From ${display}` : isNachCredit ? `NACH Credit — ${display}` : `NACH Auto-Debit — ${display}`,
      counterparty: display,
      rail: 'nach',
      railLabel: 'NACH',
      gateway: null,
      category: cat,
      reference: source.match(/\b(?=[A-Z0-9]*\d)[A-Z0-9]{10,24}\b/i)?.[0] ?? null,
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

export interface CounterpartyIsolation {
  merchantName: string | null;
  counterparty: string | null;
  transactionLabel: string;
  rail: CanonicalRail;
  gateway: string | null;
  reference: string | null;
  isP2pCandidate: boolean;
  looksLikePerson: boolean;
  isInternalTransfer: boolean;
  normalizedKey: string;
}

const VPA_SUFFIX_STRIP_RE = /\.(?:paytm|ok(?:axis|icici|hdfcbank|sbi)|ybl|ibl|axl|upi|icici|hdfc|sbi|jio|fbl|kotak|pingpay)\d*$/i;
const DATE_STAMP_RE = /\b(?:\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s-]?\d{2,4})\b/gi;

function stripIndianNoise(raw: string): string {
  return cleanSpace(
    raw
      .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]*/gu, ' ')
      .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
      .replace(DATE_STAMP_RE, ' ')
      .replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/gi, ' ')
      .replace(/\b(?:UTR|RRN|REF(?:ERENCE)?|TXN(?:\s*ID)?|TID|MID|CHQ(?:\s*NO\.?)?|INST)\s*[:#=-]?\s*[A-Z0-9-]{4,28}\b/gi, ' ')
      .replace(/\b(?=[A-Z0-9]*\d)[A-Z0-9]{10,24}\b/gi, ' ')
      .replace(/\b\d{6,}\b/g, ' ')
      .replace(/\b(?:DR|CR|P2A|P2M|P2P|UPI|UPIAB|UPIAR|BHIM|INW|OUT|TRF|TFR|NEFT|IMPS|RTGS|NACH|ECS|ACH|POS|ECOM|PRCR|PCD|VPS|IPS|EBA|BIL|INF|CMS|CAM|MMT)\b/gi, ' ')
      .replace(/\s+/g, ' ')
  );
}

function cleanCounterpartyPreserveSuffix(
  rawParty: string,
  opts?: { preserveTrailingInitial?: boolean },
): { name: string | null; gateway: string | null } {
  const { merchant, gateway } = unwrapGateway(rawParty);
  // Check truncated single-letter brand stems before stripping trailing single-letter tokens.
  if (/\bbharat\s+p$/i.test(merchant.trim())) return { name: 'Bharat Petroleum', gateway };
  if (/\bindian\s+o$/i.test(merchant.trim())) return { name: 'Indian Oil', gateway };
  if (/\bindian\s+r$/i.test(merchant.trim())) return { name: 'IRCTC / Indian Railways', gateway };
  let cleaned = merchant
    .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]*/gu, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(DATE_STAMP_RE, ' ')
    .replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/gi, ' ')
    .replace(/\b(?=[A-Z0-9]*\d)[A-Z0-9]{10,24}\b/gi, ' ')
    .replace(/\b\d{6,}\b/g, ' ')
    .replace(/\b(?:uti|mum|del|blr|che|hyd|kol|pun)[A-Za-z]{0,4}\d{4,6}\b/gi, ' ')
    .replace(/\bmarketpla$/i, 'Marketplace')
    .replace(/\btechnolo$/i, 'Technologies')
    .replace(/\bcorporati$/i, 'Corporation')
    .replace(/\beducatio$/i, 'Education')
    .replace(/\bhomeopa$/i, 'Homeopathy')
    .replace(/\bhealth\s+sol$/i, 'Health Solutions')
    .replace(/\bdairy\s+far$/i, 'Dairy Farm')
    .replace(/^[-*:/.,\s]+|[-*:/.,\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip trailing split/unsplit 4-char IFSC bank codes BEFORE single-letter initial stripping
  // so codes like "HDF C" or "B ARB" are removed as a unit instead of leaving "HDF".
  const rawCleanedTokens = cleaned.split(' ').filter(Boolean);
  const keepMobInShopStem = rawCleanedTokens.length >= 2 && rawCleanedTokens.some((t) => /^\d{1,4}$/.test(t));
  const isNoiseToken = (t: string) => ROUTING_NOISE_RE.test(t) && !(keepMobInShopStem && /^MOB$/i.test(t));
  const preTokens = stripTrailingPurposeRemark(
    stripTrailingSplitOrUnsplitIfsc(rawCleanedTokens.filter((t) => !isNoiseToken(t)))
  );
  cleaned = preTokens.join(' ').trim();

  if (!opts?.preserveTrailingInitial) {
    cleaned = cleaned.replace(/\s+[A-Z]$/i, '');
  }
  cleaned = cleaned
    .replace(/^[-*:/.,\s]+|[-*:/.,\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || isNoiseToken(cleaned) || BANK_SHORTCODES.has(cleaned.toUpperCase())) {
    return { name: null, gateway };
  }

  for (const [pattern, brandName] of KNOWN_BRAND_ALIASES) {
    // Only collapse to bare brand if it's purely the brand/gateway alias (keep full entity like "Swiggy Instamart" or "Acme Logistics Pvt Ltd").
    const strippedBrand = cleaned.replace(pattern, '').replace(/\s+/g, ' ').trim();
    if (pattern.test(cleaned) && (!strippedBrand || /^(?:india|online|marketplace|order|ord|payments?|services?|solutions?)$/i.test(strippedBrand))) {
      return { name: brandName, gateway };
    }
  }

  // Strip trailing single-token bank/city noise only if multiple words remain.
  let tokens = cleaned.split(' ').filter((t) => t && !isNoiseToken(t));
  tokens = stripTrailingSplitOrUnsplitIfsc(tokens);
  while (tokens.length > 1 && BANK_SHORTCODES.has(tokens[0].toUpperCase())) {
    tokens.shift();
  }
  cleaned = tokens.join(' ').trim();
  const isShopCodeStem = /[\p{L}]/u.test(cleaned) && /\d/.test(cleaned) && cleaned.replace(/\s+/g, '').length >= 2;
  if (!cleaned || (!/[\p{L}]{2,}/u.test(cleaned) && !isShopCodeStem)) return { name: null, gateway };
  const hasExplicitB2bSuffix = /\b(?:pvt\.?\s*ltd|private\s+limited|limited|ltd|llp|enterprises?|traders|industries|associates|logistics|inc|corp|solutions|technologies|infotech|pharma|hospital|clinic|hardware|packaging|printers)\b/i.test(cleaned);
  if (!hasExplicitB2bSuffix) {
    const known = matchKnownMerchant(cleaned);
    if (known.display && (known.category || KNOWN_BRAND_ALIASES.some(([, brandName]) => brandName === known.display))) {
      return { name: known.display, gateway };
    }
  }
  return { name: toSmartTitleCase(cleaned).slice(0, 120), gateway };
}

function isLikelyGenericUpiRemark(token: string): boolean {
  return /^(?:sent\s+using|paid\s+via|pay\s*for|payvia|upi\s*intent|upi|na|n\/a|none|ok|payment|transfer|collect|rewarded|order)$/i.test(
    token.trim()
  );
}

function normalizeCounterpartyKey(name: string | null | undefined): string {
  return String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * CA-Grade Indian + Global Bank Counterparty Isolation & Directional Label Formatter.
 * Never alters merchant_raw or description; generates clean merchant_name and transaction_label.
 */
export function isolateCounterpartyAndLabel(
  rawSource: string,
  direction?: string | null
): CounterpartyIsolation {
  const core = isolateCounterpartyAndLabelCore(rawSource, direction);
  if (!core) {
    const isCredit = direction === 'credit';
    return {
      merchantName: null,
      counterparty: null,
      transactionLabel: isCredit ? 'Credit Transaction' : 'Debit Transaction',
      rail: 'other',
      gateway: null,
      reference: null,
      isP2pCandidate: false,
      looksLikePerson: false,
      isInternalTransfer: false,
      normalizedKey: '',
    };
  }
  return {
    ...core,
    counterparty: core.merchantName,
    looksLikePerson: core.isP2pCandidate,
    normalizedKey: normalizeCounterpartyKey(core.merchantName),
  };
}

function isolateCounterpartyAndLabelCore(
  rawSource: string,
  direction?: string | null
): Omit<CounterpartyIsolation, 'counterparty' | 'looksLikePerson' | 'normalizedKey'> | null {
  const source = cleanSpace(rawSource);
  if (!source) return null;

  const isCredit = direction === 'credit';
  const isDebit = direction === 'debit';
  const strippedWrapper = source.replace(/^(?:BY|TO)\s+TRANSFER[- :]+/i, '');
  const refMatch = source.match(/\b(?=[A-Z0-9]*\d)[A-Z0-9]{10,24}\b/i)?.[0] ?? null;

  // 1. Term Deposit Auto-Sweep / Broken FD (including wrapped NEFT/sweep narrations)
  if (
    /\b(?:sweep\s+transfer\s+(?:from|to)|broken\s+(?:existing\s+)?term\s+deposit|auto[- ]?sweep|mod\s+(?:closure|creation)|(?:fd|fixed\s+deposit|term\s+deposit)\s+(?:through|via|auto|sweep|closure|maturity|opening))\b/i.test(
      source
    )
  ) {
    const toFd =
      isDebit ||
      /\b(?:sweep\s+transfer\s+to|auto[- ]?sweep\s+to|sweep\s+out|fd\s+opened|term\s+deposit\s+opened|mod\s+creation)\b/i.test(
        source
      );
    const fromFd =
      isCredit ||
      /\b(?:sweep\s+transfer\s+from|broken\s+(?:existing\s+)?term\s+deposit|sweep\s+in|fd\s+(?:closure|maturity)|td\s+auto\s+redeem)\b/i.test(
        source
      );
    const sweepLabel =
      fromFd && !toFd ? 'Term Deposit Sweep From FD' : toFd && !fromFd ? 'Term Deposit Sweep To FD' : isCredit ? 'Term Deposit Sweep From FD' : 'Term Deposit Sweep To FD';
    return {
      merchantName: 'Term Deposit Sweep',
      transactionLabel: sweepLabel,
      rail: 'internet_banking',
      gateway: null,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: true,
    };
  }

  // 2. Self / Own Account Transfer & BLKIFT / IFT / FIN_IFT Internal Bank Transfers
  if (/^(?:BLKIFT|FIN[_\s-]*IFT|IFT)[/|: -]/i.test(strippedWrapper)) {
    const body = strippedWrapper.replace(/^(?:BLKIFT|FIN[_\s-]*IFT|IFT)[/|: -]+/i, '');
    const parts = body
      .split(/[/|]+/)
      .map(cleanSpace)
      .filter(
        (p) =>
          p &&
          !/^\d{6,18}$/.test(p) &&
          !/^\d+OXY$/i.test(p) &&
          !/^OnscreenPayment$/i.test(p) &&
          !ROUTING_NOISE_RE.test(p),
      );
    const emiLoan = /emi\s*debit/i.test(source);
    const cleaned = parts.length > 0 ? cleanCounterpartyPreserveSuffix(parts[0]).name : null;
    const party = emiLoan ? 'Loan Account (EMI Adjustment)' : cleaned || 'Internal Account';
    return {
      merchantName: party,
      transactionLabel: isCredit ? `Internal Bank Transfer From ${party}` : `Internal Bank Transfer To ${party}`,
      rail: 'internet_banking',
      gateway: null,
      reference: refMatch ?? body.match(/\b(\d+OXY)\b/i)?.[1]?.toUpperCase() ?? null,
      isP2pCandidate: false,
      isInternalTransfer: !emiLoan,
    };
  }
  if (/^BILLPAY[/|: -]/i.test(strippedWrapper)) {
    const body = strippedWrapper.replace(/^BILLPAY[/|: -]+/i, '');
    const parts = body
      .split(/[/|]+/)
      .map(cleanSpace)
      .filter((p) => p && !/^\d{6,18}$/.test(p) && !/^RECH$/i.test(p) && !ROUTING_NOISE_RE.test(p));
    const cleaned = parts.length > 0 ? cleanCounterpartyPreserveSuffix(parts[0]).name : null;
    const party = cleaned || 'Biller';
    return {
      merchantName: party,
      transactionLabel: isCredit ? `Bill Payment Refund From ${party}` : `Bill Payment To ${party}`,
      rail: 'bbps',
      gateway: null,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }
  if (/^UPI\s*LITE\s*[/|: -]*\s*REFUND\b/i.test(strippedWrapper)) {
    return {
      merchantName: 'UPI Lite',
      transactionLabel: 'UPI Lite Refund',
      rail: 'upi',
      gateway: null,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }
  if (/\b(?:own\s*a\/?c|self[- ]?transfer|internal\s+transfer|between\s+own\s+accounts?)\b/i.test(source)) {
    const acctMatch = source.match(/(?:a\/c|acct|account)\s*(?:no\.?\s*)?([X*x•]*\d{3,6})\b/i);
    const acct = acctMatch ? `Account •••• ${acctMatch[1].slice(-4)}` : 'Own Account';
    return {
      merchantName: acct,
      transactionLabel: isCredit ? `Self Transfer From ${acct}` : `Self Transfer To ${acct}`,
      rail: 'internet_banking',
      gateway: null,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: true,
    };
  }

  // 3. Savings / Deposit Interest
  if (
    /^(?:\d{6,18}\s*:\s*)?INT\.?\s*PD\b/i.test(source) ||
    /\b(?:CREDIT|SAVINGS|DEPOSIT|QTRLY|QUARTERLY|MONTHLY)\s+INTEREST(?:\s+CREDITED|\s+PAID)?\b/i.test(source) ||
    /^(?:\d{6,18}\s*:?\s*)?INT\s*:\s*\d+(?:\.\d+)?\s+AND\s+TAX\s*:/i.test(source)
  ) {
    return {
      merchantName: 'Bank Interest',
      transactionLabel: 'Interest Credited',
      rail: 'interest',
      gateway: null,
      reference: null,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }

  // 4. Tax / Statutory Payments (GST, TDS, TCS, CBDT, CBIC, ITNS, EPFO, ESIC, PT)
  if (
    /\b(?:gst(?:in|n)?|cbic|cbdt|tds|tcs|advance\s*tax|income\s*tax|itns[ -]?28[01]n?|challan\s*(?:pmt|no)?|epfo|esic|prof(?:essional)?\s*tax|municipal\s*(?:corp|tax)|property\s*tax)\b/i.test(
      source
    ) &&
    !/\brefund\b/i.test(source)
  ) {
    let taxType = 'Statutory Payment';
    if (/\bgst(?:in|n)?|cbic|pmt[ -]?0?6\b/i.test(source)) taxType = 'GST';
    else if (/\bitns[ -]?281|tds|tcs\b/i.test(source)) taxType = 'TDS / TCS';
    else if (/\badvance\s*tax\b/i.test(source)) taxType = 'Advance Tax';
    else if (/\bitns[ -]?280|income\s*tax|cbdt\b/i.test(source)) taxType = 'Income Tax';
    else if (/\bepfo\b/i.test(source)) taxType = 'EPFO';
    else if (/\besic\b/i.test(source)) taxType = 'ESIC';
    else if (/\bprof(?:essional)?\s*tax\b/i.test(source)) taxType = 'Professional Tax';
    else if (/\bmunicipal|property\s*tax\b/i.test(source)) taxType = 'Municipal Tax';
    return {
      merchantName: taxType,
      transactionLabel: `Tax / Statutory Payment — ${taxType}`,
      rail: /\bneft\b/i.test(source) ? 'neft' : /\brtgs\b/i.test(source) ? 'rtgs' : /\bimps\b/i.test(source) ? 'imps' : 'internet_banking',
      gateway: null,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }

  // 5. Bank Fees & Charges
  if (
    /^(?:SMS(?: ALERT)?\s*(?:CHRG|CHARGES?)|MIN[ -]?BAL|AMC[ -]?FEE|DCARD[ -]?FEE|FOREX[ -]?(?:MRKUP|MARKUP)|CHQ[ -]?(?:RTN|RET)[ -]?(?:CHRG|FEE)|IMPS\s*(?:CHRG|CHARGE)|NEFT\s*(?:CHRG|CHARGE)|MONTHLY\s+(?:MAINTENANCE|SERVICE)\s+FEE|CONSOLIDATED\s+CHARGES?|BANK\s+(?:FEES?|CHARGES?)|PENALTY)\b/i.test(
      source
    )
  ) {
    let reason = 'Service Charge';
    if (/\bsms\b/i.test(source)) reason = 'SMS Alert';
    else if (/\bmin[ -]?bal\b/i.test(source)) reason = 'Minimum Balance';
    else if (/\bdcard|debit\s*card\b/i.test(source)) reason = 'Debit Card Fee';
    else if (/\bamc\b/i.test(source)) reason = 'Annual Maintenance';
    else if (/\bforex\b/i.test(source)) reason = 'Forex Markup';
    else if (/\bchq[ -]?(?:rtn|ret)\b/i.test(source)) reason = 'Cheque Return';
    else if (/\bpenalty\b/i.test(source)) reason = 'Penalty';
    else {
      const cleaned = stripIndianNoise(source);
      if (cleaned.length >= 3) reason = toSmartTitleCase(cleaned).slice(0, 48);
    }
    return {
      merchantName: 'Bank Charges',
      transactionLabel: `Bank Charges — ${reason}`,
      rail: 'bank_adjustment',
      gateway: null,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }

  // 6. ATM Cash Withdrawal & Cash Deposit
  if (/^(?:ATL|ATW|CWDR|ATM[- /]+WDL|NFS\/CASH\s*WDL|ATM[- ]CASH)\b/i.test(source) || /\b(?:ATM\s+(?:CASH\s+)?(?:WITHDRAWAL|WDL)|CASH\s+WITHDRAWAL)\b/i.test(source)) {
    return {
      merchantName: 'ATM Cash Withdrawal',
      transactionLabel: 'ATM Cash Withdrawal',
      rail: 'atm',
      gateway: null,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }
  if (/^(?:CDM|CASH\s+DEP(?:OSIT)?|BY\s+CASH|MICRO[- ]?ATM\s+(?:CASH\s+)?DEP)\b/i.test(source)) {
    return {
      merchantName: 'Cash Deposit',
      transactionLabel: 'Cash Deposit',
      rail: 'atm',
      gateway: null,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }

  // 7. Cheque Clearing / Paid / Received
  const clg = source.match(/^(BY|TO)\s+CLG\s+INST\s+(\d+)\/(\d{2}-\d{2}-\d{2,4})\/([A-Z]+)\/([A-Z]+)/i);
  if (clg) {
    const party = `${toSmartTitleCase(clg[4])} Clearing`;
    return {
      merchantName: party,
      transactionLabel: clg[1].toUpperCase() === 'BY' ? `Cheque Received From ${party}` : `Cheque Paid To ${party}`,
      rail: 'cheque',
      gateway: null,
      reference: clg[2],
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }
  const chqPaid = source.match(/^(?:CHQ\s+PAID(?:\s+TO)?|CHEQUE\s+PAID(?:\s+TO)?|CHQ\s+(?:RECEIVED|DEP(?:OSIT)?)(?:\s+FROM)?|CHEQUE\s+(?:RECEIVED|DEP(?:OSIT)?)(?:\s+FROM)?|CHQ\s+NO\.?|TO\s+CHQ|BY\s+CHQ)[- /:]*(?:MICR\s+CTS[- /]+)?(?:(\d+)[- /:]+)?(.+)$/i);
  if (chqPaid) {
    const tail = chqPaid[2].replace(/\b(?:CHQ|CHEQUE)\s*(?:NO\.?)?\s*[:#-]?\s*\d+\b/gi, ' ').trim();
    const { name } = cleanCounterpartyPreserveSuffix(tail);
    const party = name || 'Cheque Party';
    return {
      merchantName: party,
      transactionLabel: isCredit || /^(?:BY\s+CHQ|CHQ\s+(?:RECEIVED|DEP)|CHEQUE\s+(?:RECEIVED|DEP))/i.test(source)
        ? `Cheque Received From ${party}`
        : `Cheque Paid To ${party}`,
      rail: 'cheque',
      gateway: null,
      reference: chqPaid[1] ?? tail.match(/\b(\d{5,8})\b/)?.[1] ?? refMatch,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }
  if (/^(?:CTS\s+(?:CHEQUE|CHQ)|(?:BY|TO)\s+(?:CLG|CLEARING)|O\/W\s*RTN:)/i.test(source)) {
    const { name } = cleanCounterpartyPreserveSuffix(source.replace(/^(?:CTS\s+(?:CHEQUE|CHQ)\s*(?:DEPOSIT|CLEARING)?|(?:BY|TO)\s+(?:CLG|CLEARING)|O\/W\s*RTN:\d+:)/i, ''));
    const party = name || 'Cheque Clearing';
    return {
      merchantName: party,
      transactionLabel: isCredit ? `Cheque Received From ${party}` : `Cheque Paid To ${party}`,
      rail: 'cheque',
      gateway: null,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }

  // 8. Credit Card Bill Payment
  const ccCard = source.match(/(?:I\.?B\.?\s*TRF\s*TO\s*CARD\s*(?:NO\.?\s*)?|CREDIT\s*CARD\s*(?:PAYMENT|AUTOPAY|BILL)\s*(?:NO\.?\s*)?)[0-9X*]{4,14}(\d{4})/i);
  if (ccCard || /^(?:HDFC|ICICI|SBI|AXIS|KOTAK|AMEX|CITI|CHASE|CAPITAL\s*ONE)\s+(?:CREDIT\s+)?CARD\s+(?:AUTOPAY|PAYMENT|BILL)/i.test(source)) {
    const party = ccCard?.[1] ? `Credit Card •••• ${ccCard[1]}` : 'Credit Card';
    return {
      merchantName: party,
      transactionLabel: isDebit ? `Auto-Debit To ${party}` : `Card Refund From ${party}`,
      rail: 'internet_banking',
      gateway: null,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: true,
    };
  }

  // 9. UPI (HDFC, ICICI, SBI, Axis, Kotak, Yes, IndusInd, PNB, BOB, Union, IDFC, Federal, Co-op)
  if (/^(?:UPI(?:AB|AR|LITE)?|BHIM)(?=[/|: -])/i.test(strippedWrapper)) {
    const body = strippedWrapper.replace(/^(?:UPI(?:AB|AR|LITE)?|BHIM)[/|: -]+/i, '');
    const tokens = (body.includes('/') ? body.split('/') : body.includes('|') ? body.split('|') : body.includes(':') ? body.split(':') : body.split('-'))
      .map(cleanSpace)
      .filter(Boolean)
      .map(collapseSplitIfscToken);
    const rrnEarly = tokens.find((t) => /^\d{10,18}$/.test(t)) ?? refMatch;
    if (/^UPI(?:AB|AR)?[/|: -]+CREDIT\s+ADJUSTMENT\b/i.test(strippedWrapper)) {
      return {
        merchantName: 'UPI Credit Adjustment',
        transactionLabel: 'UPI Credit Adjustment',
        rail: 'upi',
        gateway: null,
        reference: rrnEarly,
        isP2pCandidate: false,
        isInternalTransfer: false,
      };
    }
    const isUpiReversal = /^UPI(?:AB|AR)?[/|:-]+(?:REV|REF)\b/i.test(strippedWrapper) || /\b(?:REV|REF|REVERSAL|REFUND)\b/i.test(tokens.slice(0, 2).join(' '));
    const filtered = tokens.filter(
      (t) =>
        !/^(?:DR|CR|DEBIT|CREDIT|P2M|P2P|P2A|UPI|UPIAB|UPIAR|REV|REF|REVERSAL|REFUND|NA|N\/A)$/i.test(t) &&
        !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(t) &&
        !BANK_SHORTCODES.has(t.toUpperCase()) &&
        !SCRUB_IFSC_CODES.has(t.toUpperCase())
    );
    const rrn = filtered.find((t) => /^\d{10,18}$/.test(t)) ?? refMatch;
    const textTokens = filtered.filter((t) => !/^\d{6,18}$/.test(t) && !/^\d{1,2}:\d{2}(?::\d{2})?$/.test(t) && !/^UPI[- :]?\d+$/i.test(t));

    const qrAggRe = /^(?:vyapar|paytmqr|bharatp|bharatpe|mswipe|pinelab|pinelabs|atomtechno|razorpay|cashfree|easebuzz|ibkpos|billdesk|indiaideas|ccavenue|payu|decfin|pipopay|juspay)\.?$/i;
    const hasMerchantAggCue =
      tokens.some((t) => /^(?:paytm|paytmqr|bharatp|bharatpe|vyapar)\.?$/i.test(t)) ||
      /\b(?:paytm|paytmqr|bharatp|bharatpe|vyapar)\b/i.test(source);
    const handleToken = textTokens.find((t) => t.includes('@'));
    const nonHandleTokens = textTokens.filter((t) => !t.includes('@') && !isLikelyGenericUpiRemark(t) && !qrAggRe.test(t));
    const primaryToken = nonHandleTokens[0] ?? '';

    let resolvedName: string | null = null;
    let resolvedGateway: string | null = null;
    if (primaryToken) {
      const cleaned = cleanCounterpartyPreserveSuffix(primaryToken, { preserveTrailingInitial: hasMerchantAggCue });
      resolvedName = cleaned.name;
      resolvedGateway = cleaned.gateway;
    }
    if (!resolvedName && nonHandleTokens.length > 1) {
      for (let i = 1; i < nonHandleTokens.length; i++) {
        const cleaned = cleanCounterpartyPreserveSuffix(nonHandleTokens[i], { preserveTrailingInitial: hasMerchantAggCue });
        if (cleaned.name) {
          resolvedName = cleaned.name;
          resolvedGateway = cleaned.gateway;
          break;
        }
      }
    }
    if (!resolvedName && handleToken) {
      const local = handleToken.split('@')[0].replace(VPA_SUFFIX_STRIP_RE, '').replace(/\d+$/, '').replace(/[._-]+/g, ' ').trim();
      if (local && !/^\d+$/.test(local) && !qrAggRe.test(local)) {
        const cleaned = cleanCounterpartyPreserveSuffix(local);
        resolvedName = cleaned.name;
        resolvedGateway = cleaned.gateway;
      }
    }
    const tailText = [handleToken ?? '', ...nonHandleTokens.slice(1)].join(' ');
    if (/\bgpayrec\b/i.test(source) && !isCredit) {
      resolvedName = 'Google Play';
    } else if (resolvedName && ISSUER_BANK_PREFIX_RE.test(resolvedName) && /amazon@|\bamazon\b/i.test(tailText)) {
      resolvedName = 'Amazon';
    }
    const party = resolvedName || 'UPI Counterparty';
    const hasBusinessCue = Boolean(
      resolvedName &&
        (/\b(?:pvt|ltd|llp|inc|corp|enterprises|traders|industries|associates|logistics|services|solutions|technologies|pharma|hospital|clinic|medical|hotel|restaurant|cafe|bakery|foods|mart|stores|supermarket|kirana|hardware|steel|cement|electricals|printers|packaging|stationery|infotech|software|digital|consultants|advocates|textiles|garments|jewellers|electronics|distributors|agency|agencies)\b/i.test(
          resolvedName
        ) ||
          KNOWN_BRAND_ALIASES.some(([rx]) => rx.test(resolvedName)))
    );
    const label = isUpiReversal
      ? `UPI Refund From ${party}`
      : isCredit
        ? `UPI Payment From ${party}`
        : `UPI Payment To ${party}`;
    return {
      merchantName: party,
      transactionLabel: label,
      rail: 'upi',
      gateway: resolvedGateway,
      reference: rrn,
      isP2pCandidate: !isUpiReversal && !hasBusinessCue && !/\bP2M\b/i.test(source),
      isInternalTransfer: false,
    };
  }

  // 10. IMPS (Kotak SentIMPS / Recd:IMPS, ICICI MMT/IMPS, SBI/HDFC/Axis/PNB/BOB/IDFC/Co-op)
  const kotakImps = strippedWrapper.match(/^(?:SentIMPS|Recd:?IMPS[/|-]?)(\d{10,18})[/|-]?([A-Za-z .&'-]+?)(?:\/([A-Z]{4}[A-Z0-9]*)\/(.*))?$/i);
  if (kotakImps) {
    const { name, gateway } = cleanCounterpartyPreserveSuffix(kotakImps[2]);
    const party = name || 'IMPS Counterparty';
    return {
      merchantName: party,
      transactionLabel: isCredit ? `IMPS Transfer From ${party}` : `IMPS Transfer To ${party}`,
      rail: 'imps',
      gateway,
      reference: kotakImps[1],
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }
  const genericImps = strippedWrapper.match(/^(?:Recd:)?(?:MMT\/)?IMPS(?:[-/]OPM|\/P2[AP])?[/|: -]+(.+)$/i);
  if (genericImps) {
    const segments = genericImps[1].split(/[/|:-]+/).map(cleanSpace).filter(Boolean);
    const candidates = segments.filter(
      (s) =>
        !/^\d{6,18}$/.test(s) &&
        !/^(?:DR|CR|P2A|P2P|P2M|INW|OUT|IMPS|OPM)$/i.test(s) &&
        !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(s) &&
        !/^X*\d{3,6}$/i.test(s) &&
        !BANK_SHORTCODES.has(s.toUpperCase())
    );
    // In ICICI MMT/IMPS/<RRN>/<Remark>/<Party>/<IFSC>, if last non-bank segment looks like a name and segment 0 looks like a remark, prefer party; otherwise first candidate.
    const rawCandidate =
      candidates.length >= 2 && /^(?:payment|transfer|salary|rent|invoice|bill|fees?|settlement|consulting)/i.test(candidates[0])
        ? candidates[1]
        : candidates[0] ?? '';
    const { name, gateway } = cleanCounterpartyPreserveSuffix(rawCandidate);
    const party = name || 'IMPS Counterparty';
    return {
      merchantName: party,
      transactionLabel: isCredit ? `IMPS Transfer From ${party}` : `IMPS Transfer To ${party}`,
      rail: 'imps',
      gateway,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }

  // 11. NEFT / RTGS (SBI, HDFC, ICICI, Axis, Kotak, Yes, IndusInd, PNB, BOB, Union, IDFC, Federal, Co-op)
  const neftRtgsMatch = strippedWrapper.match(/^(NEFT|RTGS)(?:\s+(?:CR|DR|INW|OUT))?[*:/ -]+(.+)$/i);
  if (neftRtgsMatch) {
    const railName = neftRtgsMatch[1].toUpperCase() as 'NEFT' | 'RTGS';
    const body = neftRtgsMatch[2]
      .replace(/\bNational Electronic Funds Transfer\b/gi, ' ')
      .replace(/\bReal Time Gross Settlement\b/gi, ' ')
      .trim();
    const parts = body
      .split(/[*:/|]+|\s+-\s+/)
      .map(cleanSpace)
      .filter(
        (p) =>
          p &&
          !/^(?:CR|DR|INW|OUT|NEFT|RTGS|ATTN|PAY|TRF)$/i.test(p) &&
          !/^\d{4,24}$/.test(p) &&
          !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(p) &&
          !/^(?=[A-Z0-9]*\d)[A-Z0-9]{10,24}$/i.test(p) &&
          !/^INV[- #]?\d+$/i.test(p)
      );
    const rawParty = parts[0] ?? body;
    const { name, gateway } = cleanCounterpartyPreserveSuffix(rawParty);
    const party = name || `${railName} Counterparty`;
    return {
      merchantName: party,
      transactionLabel: `${railName} Transfer ${isCredit ? 'From' : 'To'} ${party}`,
      rail: railName === 'RTGS' ? 'rtgs' : 'neft',
      gateway,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }

  // 12. NACH / ECS / ACH Auto-Debit & Credits
  const nachLead = source.match(/^(?:NACH|ECS|ACH)(?:\s+(CR|DR|D|C))?[-/|: ]+(.+)$/i);
  if (nachLead) {
    const parts = nachLead[2]
      .split(/[/|:]+|\s+-\s+|-(?=[A-Z0-9]+\b)/)
      .map(cleanSpace)
      .filter(
        (p) =>
          p &&
          !/^(?:NACH|ECS|ACH|CR|DR|D|C|TP|MANDATE|AUTOPAY)$/i.test(p) &&
          !BANK_SHORTCODES.has(p.toUpperCase()) &&
          !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(p) &&
          !/^(?=[A-Z0-9]*\d)[A-Z0-9]{8,24}$/i.test(p)
      );
    const creditDir = isCredit || /^CR?$/i.test(nachLead[1] ?? '') || /^(?:NACH|ECS|ACH)[-/|: ]+(?:CR|C)\b/i.test(source);
    const isDividend = creditDir && (/\b(?:DIV|IDV|FIN\s*DIV|INT\s*DIV|INTERIM|FINAL\s*DIV|DIVIDEND)\b/i.test(source) || /\bINE[A-Z0-9]{9}/i.test(source));
    const cleanedNachRaw = cleanNachDividendParty(parts[0] ?? nachLead[2], creditDir, isDividend);
    const { name, gateway } = cleanCounterpartyPreserveSuffix(cleanedNachRaw);
    const party =
      creditDir && NACH_PRESERVED_NAMES.has(cleanedNachRaw)
        ? cleanedNachRaw
        : name || 'Mandate Counterparty';
    return {
      merchantName: party,
      transactionLabel: isDividend ? `NACH Dividend Credit From ${party}` : creditDir ? `NACH Credit From ${party}` : `Auto-Debit To ${party}`,
      rail: 'nach',
      gateway,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }

  // 13. Card / POS / POS-VISA / POS-MC / POS-RUPAY / REF/POS-* / *-CANCELLED / ECOM / CYBS / RAZ*
  const isRefPos = /^REF\/POS(?:[- ]?(?:VISA|MC|RUPAY))?\b/i.test(source) || /-CANCELLED\b/i.test(source);
  const cardMatch = source.match(/^(?:REF\/)?(?:PCD\/\d+\/|VPS\/|IPS\/|EBA\/|CYBS(?:\s+SI)?[/|: -]+|POS[- ]?(?:VISA|MC|RUPAY)[/|: -]+|POS(?:\s+(?:DEBIT|PURCHASE))?[/|: ]+|ECOM[/|: ]+|PRCR[/|: ]+|CARD\s+PURCHASE[/|: ]+|CHECKCARD\s+\d{4}\s+)/i);
  if (cardMatch || /^(?:RZP|RAZ|RAZORPAY|PYU|PAYU|CASHFREE|BPPY|BILLDESK|CCA|CCAVENUE|PAYTM|PHONEPE|STRIPE)\s*[*:-]/i.test(source)) {
    const rawBody = cardMatch ? source.slice(cardMatch[0].length) : source;
    const collapsedBody = rawBody.replace(/\b(\d{6})\s+(\d{6})\b/g, '$1$2');
    const aggSkipRe = /^(?:razorpay|paytm|paytmqr|cashfree|billdesk|indiaideas|pinelab|pinelabs|pinel\s*abs|mswipe|vyapar|bharatp|bharatpe|atomtechno|ccavenue|payu|phonepe|stripe|adyen|worldpay|easebuzz|ibkpos|decfin|pipopay|juspay|cybs)\.?$/i;
    const parts = rawBody.split(/[/|]/).map(cleanSpace).filter(Boolean);
    const nonAggParts = parts.filter((p) => !/^\d+$/.test(p) && !/^\d{6}\s+\d{6}$/.test(p) && !aggSkipRe.test(p) && !ROUTING_NOISE_RE.test(p));
    let merchant: string;
    let gateway: string | null = null;
    if (nonAggParts.length > 0) {
      const cleaned = cleanCounterpartyPreserveSuffix(nonAggParts[0].replace(/-CANCELLED$/i, '').trim());
      merchant = cleaned.name || 'Card Merchant';
      gateway = cleaned.gateway;
    } else if (parts.some((p) => /^indiaideas\.?$/i.test(p))) {
      merchant = 'IndiaIdeas (BillDesk Gateway)';
      gateway = 'BillDesk';
    } else if (parts.some((p) => /^billdesk\.?$/i.test(p))) {
      merchant = 'BillDesk';
      gateway = 'BillDesk';
    } else {
      const cleaned = cleanCounterpartyPreserveSuffix((parts[0] ?? '').replace(/-CANCELLED$/i, '').trim());
      merchant = cleaned.name || 'Card Merchant';
      gateway = cleaned.gateway;
    }
    const isCardCredit = isCredit || isRefPos;
    return {
      merchantName: merchant,
      transactionLabel: isCardCredit ? `Card Refund From ${merchant}` : `Card Payment To ${merchant}`,
      rail: 'card',
      gateway,
      reference: collapsedBody.match(/\b(\d{12})\b/)?.[1] ?? refMatch ?? collapsedBody.match(/\b(\d{6,18})\b/)?.[1] ?? null,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }

  // 14. Generic fallback (strip noise, preserve business entity name)
  const { name, gateway } = cleanCounterpartyPreserveSuffix(source);
  if (name) {
    return {
      merchantName: name,
      transactionLabel: isCredit ? `Payment From ${name}` : `Payment To ${name}`,
      rail: 'other',
      gateway,
      reference: refMatch,
      isP2pCandidate: false,
      isInternalTransfer: false,
    };
  }

  return null;
}

const REFERENCE_LABEL_RE =
  /(?:UTR|RRN|REF(?:\s*NO)?|TXN(?:\s*ID)?|CHQ(?:\s*NO)?|CHEQUE(?:\s*NO)?|IMPS|NEFT|RTGS)\s*[:#/\-\s]+([A-Z0-9]{6,24})/i;
const SLASH_REFERENCE_RE = /\/([A-Z0-9]{10,24})(?=\/|\s|$)/i;
const NUMERIC_UTR_RE = /\b(\d{11,22})\b/;
const ALPHANUM_UTR_RE = /\b([A-Z]{4}[A-Z0-9]{8,18})\b/;

export function extractDistinctBankReference(
  text: string | null | undefined,
  explicitRef?: string | null,
): string | null {
  const direct = (explicitRef ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (direct.length >= 6 && /\d/.test(direct)) return direct;

  const raw = cleanSpace(text).replace(/\b(\d{6})\s+(\d{6})\b/g, '$1$2');
  if (!raw) return null;

  const labeled = raw.match(REFERENCE_LABEL_RE);
  if (labeled && /\d/.test(labeled[1])) {
    return labeled[1].toUpperCase();
  }
  const slashed = raw.match(SLASH_REFERENCE_RE);
  if (slashed && /\d/.test(slashed[1])) {
    return slashed[1].toUpperCase();
  }
  const numUtr = raw.match(NUMERIC_UTR_RE);
  if (numUtr) {
    return numUtr[1].toUpperCase();
  }
  const alphaUtr = raw.match(ALPHANUM_UTR_RE);
  if (alphaUtr && /\d{4,}/.test(alphaUtr[1])) {
    return alphaUtr[1].toUpperCase();
  }
  // Safe fallback recovery for BLKIFT / POS-VISA / REF/POS-VISA / ECOM / NACH trace/batch refs
  // Skip date-only 8-digit tokens (DDMMYYYY / YYYYMMDD) so distinct same-day transfers do not collide.
  const blkBatch = raw.match(/^(?:BLKIFT|FIN[_\s-]*IFT|IFT)[/|: -]+([A-Z0-9]{6,20})/i);
  if (blkBatch && /\d/.test(blkBatch[1])) {
    const tok = blkBatch[1].toUpperCase();
    const isDateOnly = /^(?:(?:0[1-9]|[12]\d|3[01])(?:0[1-9]|1[0-2])(?:19|20)\d{2}|(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))$/.test(tok);
    if (!isDateOnly) return tok;
  }
  const posTrace = raw.match(/^(?:REF\/)?(?:POS[- ]?(?:VISA|MC|RUPAY)|ECOM)[/|: -]+(\d{6,20})/i);
  if (posTrace) {
    return posTrace[1].toUpperCase();
  }
  return null;
}

const STANDALONE_DATE_START_RE =
  /^\s*(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/.](?:\d{1,2}|[A-Za-z]{3,9})[-/.]\d{2,4})(?:\s|$)/i;
const AMOUNT_COLUMN_RE =
  /(?:^|\s{2,}|\t|\||\/)(?:(?:CR|DR)\s+)?(?:\p{Sc}|Rs\.?|INR|USD|EUR|GBP|AED|SGD)?\s*\d[\d,]*\.\d{2,4}\s*(?:CR|DR)?(?:\s+(?:\d[\d,]*\.\d{2,4}\s*(?:CR|DR)?))?\s*$/iu;
const EXPLICIT_DR_CR_AMOUNT_RE =
  /(?:^|\s)(?:DR|CR)\s+\d[\d,]*\.\d{2,4}(?:\s|$)|(?:^|\s)\d[\d,]*\.\d{2,4}\s*(?:DR|CR)(?:\s|$)/i;

export function isIndependentTransactionLine(
  lineOrRow:
    | string
    | {
        description?: string | null;
        merchant_raw?: string | null;
        transaction_date?: string | null;
        date?: string | null;
        amount?: string | number | null;
        direction?: string | null;
        running_balance?: string | number | null;
        balance?: string | number | null;
        bank_reference?: string | null;
      },
  previousRow?: {
    description?: string | null;
    merchant_raw?: string | null;
    bank_reference?: string | null;
  } | null,
): boolean {
  if (typeof lineOrRow !== 'string') {
    const rawDate = String(lineOrRow.transaction_date ?? lineOrRow.date ?? '').trim();
    const rawAmt = String(lineOrRow.amount ?? '').replace(/,/g, '').trim();
    const hasPositiveAmount = Boolean(rawAmt && /^-?\d+(?:\.\d+)?$/.test(rawAmt) && Number(rawAmt) > 0);
    const hasBalance =
      lineOrRow.running_balance !== null &&
      lineOrRow.running_balance !== undefined &&
      String(lineOrRow.running_balance).trim() !== '';
    const hasAltBalance =
      lineOrRow.balance !== null &&
      lineOrRow.balance !== undefined &&
      String(lineOrRow.balance).trim() !== '';
    const hasValidDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate);
    if (hasPositiveAmount || (hasValidDate && (hasBalance || hasAltBalance))) {
      return true;
    }
    const text = cleanSpace(lineOrRow.merchant_raw ?? lineOrRow.description);
    if (!text) return false;

    const lineRef = extractDistinctBankReference(text, lineOrRow.bank_reference);
    const prevRef = previousRow
      ? extractDistinctBankReference(previousRow.merchant_raw ?? previousRow.description, previousRow.bank_reference)
      : null;
    if (lineRef && prevRef && lineRef !== prevRef) return true;

    return isIndependentTransactionLine(text, previousRow);
  }

  const text = cleanSpace(lineOrRow);
  if (!text) return false;
  if (STANDALONE_DATE_START_RE.test(text)) return true;
  if (EXPLICIT_DR_CR_AMOUNT_RE.test(text)) return true;
  if (AMOUNT_COLUMN_RE.test(text)) {
    // Allow trailing decimal only when not clearly part of an exchange rate or reference phrase
    if (!/\b(?:rate|fx|@)\s*\d+\.\d+/i.test(text)) return true;
  }
  if (previousRow) {
    const lineRef = extractDistinctBankReference(text);
    const prevRef = extractDistinctBankReference(
      previousRow.merchant_raw ?? previousRow.description,
      previousRow.bank_reference,
    );
    if (lineRef && prevRef && lineRef !== prevRef) return true;
  }
  return false;
}

function rowText(r: { description?: string | null; merchant_raw?: string | null }): string {
  return cleanSpace(r.description ?? r.merchant_raw);
}

function rowIdentity(r: {
  transaction_date?: string | null;
  date?: string | null;
  amount?: string | number | null;
  direction?: string | null;
  bank_reference?: string | null;
  description?: string | null;
  merchant_raw?: string | null;
}) {
  const date = cleanSpace(r.transaction_date ?? r.date);
  const amt = String(r.amount ?? '').replace(/,/g, '').replace(/^-/, '').trim();
  const dir = r.direction ?? '';
  const ref = extractDistinctBankReference(rowText(r), r.bank_reference) ?? '';
  return { date, amt, dir, ref };
}

function rowsRepresentDistinctEvents(
  a: ReturnType<typeof rowIdentity>,
  b: ReturnType<typeof rowIdentity>,
): boolean {
  if (a.date && b.date && a.date !== b.date) return true;
  if (a.amt && b.amt && a.amt !== b.amt) return true;
  if (a.dir && b.dir && a.dir !== b.dir) return true;
  if (a.ref && b.ref && a.ref !== b.ref) return true;
  return false;
}

function bleedCandidatesFromNeighbor(neighborText: string): string[] {
  const clean = cleanSpace(neighborText);
  if (clean.length < 8) return [];
  const results: string[] = [clean];
  const words = clean.split(' ');
  const maxPrefixes = Math.min(words.length, 10);
  for (let count = maxPrefixes; count >= 2; count--) {
    const prefix = words.slice(0, count).join(' ');
    if (prefix.length >= 10 && !results.includes(prefix)) {
      results.push(prefix);
    }
  }
  return results;
}

function stripTrailingBleed(targetText: string, candidates: string[]): string | null {
  const clean = cleanSpace(targetText);
  if (clean.length < 16) return null;
  const lowerClean = clean.toLowerCase();

  for (const cand of candidates) {
    const lowerCand = cand.toLowerCase();
    if (lowerClean.length <= lowerCand.length + 6) continue;
    if (!lowerClean.endsWith(lowerCand)) continue;

    const cutIdx = clean.length - cand.length;
    const beforeChar = clean[cutIdx - 1];
    if (!/[\s/|;,\-–—]/.test(beforeChar)) continue;

    const remaining = clean.slice(0, cutIdx).replace(/[\s/|;,\-–—]+$/g, '').trim();
    if (remaining.length < 6 || ROUTING_NOISE_RE.test(remaining)) continue;
    return remaining;
  }
  return null;
}

export function scrubCrossRowNarrationBleed<
  T extends {
    description?: string | null;
    merchant_raw?: string | null;
    transaction_date?: string | null;
    date?: string | null;
    amount?: string | number | null;
    direction?: string | null;
    bank_reference?: string | null;
  },
>(rows: T[]): T[] {
  if (!Array.isArray(rows) || rows.length < 2) return rows;
  const identities = rows.map(rowIdentity);
  const neighborCache = rows.map((r) => bleedCandidatesFromNeighbor(rowText(r)));

  return rows.map((row, idx) => {
    const idA = identities[idx];
    let updated: T | null = null;

    for (const neighborIdx of [idx + 1, idx - 1]) {
      if (neighborIdx < 0 || neighborIdx >= rows.length) continue;
      if (!rowsRepresentDistinctEvents(idA, identities[neighborIdx])) continue;

      const candidates = neighborCache[neighborIdx];
      if (!candidates.length) continue;

      const target = updated ?? row;
      let changed = false;
      const nextCopy: T = { ...target };

      if (typeof target.description === 'string' && target.description.trim()) {
        const scrubbedDesc = stripTrailingBleed(target.description, candidates);
        if (scrubbedDesc) {
          nextCopy.description = scrubbedDesc;
          changed = true;
        }
      }
      if (typeof target.merchant_raw === 'string' && target.merchant_raw.trim()) {
        const scrubbedRaw = stripTrailingBleed(target.merchant_raw, candidates);
        if (scrubbedRaw) {
          nextCopy.merchant_raw = scrubbedRaw;
          changed = true;
        }
      }

      if (changed) {
        updated = nextCopy;
      }
    }

    return updated ?? row;
  });
}

export interface NarrationReferenceDetails {
  rail: string | null;
  gateway: string | null;
  reference: string | null;
  vpa: string | null;
  badge: string | null;
}

const VPA_EXTRACT_RE = /\b([\p{L}\p{N}._%+-]+@(?:okicici|okaxis|oksbi|okhdfcbank|ybl|paytm|ibl|axl|upi|icici|hdfc|sbi|jio|fbl|kotak|pingpay|indus|federal|airtel|waicici|wahdfcbank|wasbi|waaxis|[\p{L}\p{N}.-]{2,24}))\b/iu;
const GATEWAY_INLINE_RE = /\b(RAZORPAY|PAYU|CASHFREE|PHONEPE|PAYTM|BILLDESK|CCAVENUE|RZP|PYU|CF)\s*[*:-]/i;
const GATEWAY_LABEL_MAP: Record<string, string> = {
  RAZORPAY: 'Razorpay',
  RZP: 'Razorpay',
  PAYU: 'PayU',
  PYU: 'PayU',
  CASHFREE: 'Cashfree',
  CF: 'Cashfree',
  PHONEPE: 'PhonePe',
  PAYTM: 'Paytm',
  BILLDESK: 'BillDesk',
  CCAVENUE: 'CCAvenue',
};

export function extractNarrationReferenceDetails(
  rawNarration: string | null | undefined,
  existingBankReference?: string | null,
): NarrationReferenceDetails {
  const raw = cleanSpace(rawNarration);
  if (!raw && !existingBankReference) {
    return { rail: null, gateway: null, reference: null, vpa: null, badge: null };
  }

  const parsed = raw ? parseUniversalNarration(raw) : null;
  const vpaMatch = raw.match(VPA_EXTRACT_RE);
  const vpa = vpaMatch ? vpaMatch[1].toLowerCase() : null;

  const gwInline = raw.match(GATEWAY_INLINE_RE);
  const gateway = parsed?.gateway || (gwInline ? GATEWAY_LABEL_MAP[gwInline[1].toUpperCase()] ?? null : null);

  const reference = cleanSpace(existingBankReference) || parsed?.reference || (raw ? extractDistinctBankReference(raw) : null);

  const rail =
    parsed?.rail === 'upi' || vpa || /\bUPI\b/i.test(raw)
      ? 'UPI'
      : parsed?.rail === 'imps' || /\bIMPS\b/i.test(raw)
        ? 'IMPS'
        : parsed?.rail === 'neft' || /\bNEFT\b/i.test(raw)
          ? 'NEFT'
          : parsed?.rail === 'rtgs' || /\bRTGS\b/i.test(raw)
            ? 'RTGS'
            : null;

  const parts: string[] = [];
  if (rail) parts.push(rail);
  if (gateway) parts.push(gateway);
  if (reference) {
    parts.push(rail === 'UPI' && /^\d{12}$/.test(reference) ? `RRN ${reference}` : reference);
  }
  if (vpa) parts.push(vpa);

  return {
    rail,
    gateway,
    reference: reference || null,
    vpa,
    badge: parts.length > 0 ? parts.join(' · ') : null,
  };
}


