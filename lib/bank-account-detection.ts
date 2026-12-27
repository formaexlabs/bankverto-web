/**
 * Issuer-anchored bank and account-suffix detection.
 *
 * Pure, dependency-free module shared between:
 *  - server-side processing persistence (`lib/personal-accounts.ts`)
 *  - render-time validation for already-uploaded statements (`StatementDeferred.tsx`)
 *  - client-side saved-account matching (`AccountAssignment.tsx`)
 *
 * Never inspects transaction narrations, counterparties, footers, or disclaimers.
 */

export const DETECTED_ACCOUNT_VERSION = 2;

export const IFSC_PREFIX_BANKS: Readonly<Record<string, string>> = {
  IDFB: 'IDFC FIRST',
  HDFC: 'HDFC',
  ICIC: 'ICICI',
  SBIN: 'SBI',
  UTIB: 'Axis',
  KKBK: 'Kotak',
  YESB: 'Yes Bank',
  INDB: 'IndusInd',
  PUNB: 'PNB',
  BARB: 'Bank of Baroda',
  CNRB: 'Canara',
  FDRL: 'Federal',
  UBIN: 'Union Bank',
  IOBA: 'IOB',
  IDIB: 'Indian Bank',
  RATN: 'RBL',
  AUBL: 'AU Small Finance',
  HSBC: 'HSBC',
  CITI: 'Citibank',
  SCBL: 'Standard Chartered',
  DBSS: 'DBS',
  BKID: 'Bank of India',
  CBIN: 'Central Bank of India',
  MAHB: 'Bank of Maharashtra',
  PSIB: 'Punjab & Sind Bank',
  UCBA: 'UCO Bank',
  KARB: 'Karnataka Bank',
  KVBL: 'Karur Vysya Bank',
  SIBL: 'South Indian Bank',
  TMBL: 'Tamilnad Mercantile Bank',
  CSBK: 'CSB Bank',
  CIUB: 'City Union Bank',
  BDBL: 'Bandhan Bank',
  DCBL: 'DCB Bank',
  ESFB: 'Equitas Small Finance',
  UJVN: 'Ujjivan Small Finance',
  JSFB: 'Jana Small Finance',
  AIRP: 'Airtel Payments Bank',
  PYTM: 'Paytm Payments Bank',
};

type BankRule = {
  label: string;
  headerPattern: RegExp;
  filenamePattern: RegExp;
};

/**
 * Canonical bank name patterns.
 * - `headerPattern` uses strict word boundaries for page-1 header text.
 * - `filenamePattern` also matches common concatenated bank-download filenames
 *   such as `IDFCFIRSTBankstatement_123456.pdf` or `HDFCBank_Acct.pdf`.
 */
export const KNOWN_BANKS: readonly BankRule[] = [
  {
    label: 'IDFC FIRST',
    headerPattern: /\bIDFC(?:\s+FIRST)?(?:\s+BANK)?\b/i,
    filenamePattern: /(?:^|[^A-Za-z])IDFC(?:[\s_-]*FIRST)?(?:[\s_-]*BANK)?(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'HDFC',
    headerPattern: /\bHDFC(?:\s+BANK)?\b/i,
    filenamePattern: /(?:^|[^A-Za-z])HDFC(?:[\s_-]*BANK)?(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'ICICI',
    headerPattern: /\bICICI(?:\s+BANK)?\b/i,
    filenamePattern: /(?:^|[^A-Za-z])ICICI(?:[\s_-]*BANK)?(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'SBI',
    headerPattern: /\b(?:STATE\s+BANK\s+OF\s+INDIA|SBI)\b/i,
    filenamePattern: /(?:^|[^A-Za-z])(?:STATE[\s_-]*BANK[\s_-]*OF[\s_-]*INDIA|SBI)(?:[\s_-]*BANK)?(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Axis',
    headerPattern: /\bAXIS(?:\s+BANK)?\b/i,
    filenamePattern: /(?:^|[^A-Za-z])AXIS(?:[\s_-]*BANK)?(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Kotak',
    headerPattern: /\bKOTAK(?:\s+MAHINDRA)?(?:\s+BANK)?\b/i,
    filenamePattern: /(?:^|[^A-Za-z])KOTAK(?:[\s_-]*MAHINDRA)?(?:[\s_-]*BANK)?(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'IndusInd',
    headerPattern: /\bINDUSIND(?:\s+BANK)?\b/i,
    filenamePattern: /(?:^|[^A-Za-z])INDUSIND(?:[\s_-]*BANK)?(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Yes Bank',
    headerPattern: /\bYES\s+BANK\b/i,
    filenamePattern: /(?:^|[^A-Za-z])YES[\s_-]*BANK(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Federal',
    headerPattern: /\bFEDERAL\s+BANK\b/i,
    filenamePattern: /(?:^|[^A-Za-z])FEDERAL[\s_-]*BANK(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'PNB',
    headerPattern: /\b(?:PUNJAB\s+NATIONAL\s+BANK|PNB)\b/i,
    filenamePattern: /(?:^|[^A-Za-z])(?:PUNJAB[\s_-]*NATIONAL[\s_-]*BANK|PNB)(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Bank of Baroda',
    headerPattern: /\bBANK\s+OF\s+BARODA\b/i,
    filenamePattern: /(?:^|[^A-Za-z])(?:BANK[\s_-]*OF[\s_-]*BARODA|BOB[\s_-]*BANK)(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Canara',
    headerPattern: /\bCANARA\s+BANK\b/i,
    filenamePattern: /(?:^|[^A-Za-z])CANARA(?:[\s_-]*BANK)?(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Union Bank',
    headerPattern: /\bUNION\s+BANK(?:\s+OF\s+INDIA)?\b/i,
    filenamePattern: /(?:^|[^A-Za-z])UNION[\s_-]*BANK(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'IOB',
    headerPattern: /\b(?:INDIAN\s+OVERSEAS\s+BANK|IOB)\b/i,
    filenamePattern: /(?:^|[^A-Za-z])(?:INDIAN[\s_-]*OVERSEAS[\s_-]*BANK|IOB)(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Indian Bank',
    headerPattern: /\bINDIAN\s+BANK\b/i,
    filenamePattern: /(?:^|[^A-Za-z])INDIAN[\s_-]*BANK(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'RBL',
    headerPattern: /\bRBL(?:\s+BANK)?\b/i,
    filenamePattern: /(?:^|[^A-Za-z])RBL(?:[\s_-]*BANK)?(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'AU Small Finance',
    headerPattern: /\bAU\s+SMALL\s+FINANCE(?:\s+BANK)?\b/i,
    filenamePattern: /(?:^|[^A-Za-z])AU[\s_-]*SMALL[\s_-]*FINANCE(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Bandhan Bank',
    headerPattern: /\bBANDHAN\s+BANK\b/i,
    filenamePattern: /(?:^|[^A-Za-z])BANDHAN[\s_-]*BANK(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'HSBC',
    headerPattern: /\bHSBC\b/i,
    filenamePattern: /(?:^|[^A-Za-z])HSBC(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Citibank',
    headerPattern: /\bCITI(?:BANK)?\b/i,
    filenamePattern: /(?:^|[^A-Za-z])CITI(?:BANK)?(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Standard Chartered',
    headerPattern: /\bSTANDARD\s+CHARTERED\b/i,
    filenamePattern: /(?:^|[^A-Za-z])STANDARD[\s_-]*CHARTERED(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Amex',
    headerPattern: /\b(?:AMERICAN\s+EXPRESS|AMEX)\b/i,
    filenamePattern: /(?:^|[^A-Za-z])(?:AMERICAN[\s_-]*EXPRESS|AMEX)(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'DBS',
    headerPattern: /\bDBS(?:\s+BANK)?\b/i,
    filenamePattern: /(?:^|[^A-Za-z])DBS(?:[\s_-]*BANK)?(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Chase',
    headerPattern: /\bCHASE\b/i,
    filenamePattern: /(?:^|[^A-Za-z])CHASE(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Bank of America',
    headerPattern: /\bBANK\s+OF\s+AMERICA\b/i,
    filenamePattern: /(?:^|[^A-Za-z])BANK[\s_-]*OF[\s_-]*AMERICA(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Wells Fargo',
    headerPattern: /\bWELLS\s+FARGO\b/i,
    filenamePattern: /(?:^|[^A-Za-z])WELLS[\s_-]*FARGO(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Capital One',
    headerPattern: /\bCAPITAL\s+ONE\b/i,
    filenamePattern: /(?:^|[^A-Za-z])CAPITAL[\s_-]*ONE(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Barclays',
    headerPattern: /\bBARCLAYS\b/i,
    filenamePattern: /(?:^|[^A-Za-z])BARCLAYS(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Lloyds',
    headerPattern: /\bLLOYDS\b/i,
    filenamePattern: /(?:^|[^A-Za-z])LLOYDS(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Monzo',
    headerPattern: /\bMONZO\b/i,
    filenamePattern: /(?:^|[^A-Za-z])MONZO(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Revolut',
    headerPattern: /\bREVOLUT\b/i,
    filenamePattern: /(?:^|[^A-Za-z])REVOLUT(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'Wise',
    headerPattern: /\bWISE\b/i,
    filenamePattern: /(?:^|[^A-Za-z])WISE(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'OCBC',
    headerPattern: /\bOCBC\b/i,
    filenamePattern: /(?:^|[^A-Za-z])OCBC(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
  {
    label: 'UOB',
    headerPattern: /\bUOB\b/i,
    filenamePattern: /(?:^|[^A-Za-z])UOB(?:(?=[^A-Za-z]|$|statement|acct|account|savings|current|e?stmt)|$)/i,
  },
];

const TABLE_HEADER_LINE_RE =
  /\b(?:txn\s*date|transaction\s*date|value\s*date|date)\b.*\b(?:particulars|narration|description|details|remarks|withdrawal|debit|deposit|credit|balance)\b/i;

const DISCLAIMER_OR_FOOTER_RE =
  /\b(?:this is a computer[- ]generated|system[- ]generated statement|disclaimer|terms and conditions|page\s+\d+\s+of\s+\d+|end of statement|registered office|toll[- ]?free)\b/i;

const NON_ACCOUNT_LABEL_RE =
  /\b(?:phone|mobile|mob|tel|telephone|fax|customer\s*id|cust\.?\s*id|user\s*id|cif|ckyc|pan\b|ifsc|micr|utr|rrn|ref(?:erence)?\s*(?:no|num|id)|pin\s*code|zip\s*code|postal|nominee|email|e-mail|address|branch\s*code)\b/i;

const LABELED_ACCOUNT_LINE_RE =
  /\b(?:customer\s+account(?:\s+(?:no\.?|number|num|#))?|account\s+(?:no\.?|number|num|#)|a\/?c\.?\s*(?:no\.?|number|num|#)|acct\.?\s*(?:no\.?|number|num|#))\s*[:\-]?\s*([X*•·x0-9][X*•·x0-9\s\-]{2,30})/i;

/**
 * Normalizes a free-form bank name/institution/label to its canonical bank label when known.
 */
export function canonicalBankLabel(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();
  if (!text) return null;
  for (const rule of KNOWN_BANKS) {
    if (rule.headerPattern.test(text)) return rule.label;
  }
  const upper = text.toUpperCase();
  if (IFSC_PREFIX_BANKS[upper]) return IFSC_PREFIX_BANKS[upper];
  return null;
}

/**
 * Extracts only the pre-table page-1 header block, dropping table headers, transaction rows,
 * disclaimers, and footers.
 */
export function extractPreTableHeaderBlock(headerText: string | null | undefined): string {
  const raw = (headerText ?? '').trim();
  if (!raw) return '';
  const kept: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (TABLE_HEADER_LINE_RE.test(trimmed)) break;
    if (DISCLAIMER_OR_FOOTER_RE.test(trimmed)) continue;
    kept.push(trimmed);
  }
  return kept.join('\n');
}

function detectBanksFromIfsc(headerBlock: string): string[] {
  if (!headerBlock) return [];
  const banks = new Set<string>();
  const re = /\b([A-Z]{4})0[A-Z0-9]{6}\b/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(headerBlock)) !== null) {
    const prefix = match[1].toUpperCase();
    const mapped = IFSC_PREFIX_BANKS[prefix];
    if (mapped) banks.add(mapped);
  }
  return [...banks];
}

function detectBanksFromNames(text: string, mode: 'header' | 'filename'): string[] {
  if (!text) return [];
  const banks = new Set<string>();
  for (const rule of KNOWN_BANKS) {
    const pattern = mode === 'header' ? rule.headerPattern : rule.filenamePattern;
    if (pattern.test(text)) {
      banks.add(rule.label);
    }
  }
  return [...banks];
}

/**
 * Extracts the last 4 digits strictly from a labeled header account line.
 * Returns `null` rather than guessing from phone numbers, UTRs, IFSCs, customer IDs, or narrations.
 */
export function extractLabeledHeaderLast4(headerBlock: string): string | null {
  if (!headerBlock) return null;
  for (const rawLine of headerBlock.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    // Strip trailing unrelated labeled fields on the same line (e.g. "ACCOUNT NO: ... IFSC: ...")
    const match = line.match(LABELED_ACCOUNT_LINE_RE);
    if (!match?.[1]) continue;

    // Guard against matching e.g. "Phone No: ... Account" or similar wrong label right before the capture
    const matchIndex = match.index ?? 0;
    const prefix = line.slice(Math.max(0, matchIndex - 20), matchIndex);
    if (/\b(?:counterparty|beneficiary|payee|remitter|sender|from\s+other|nominee)\s*$/i.test(prefix)) {
      continue;
    }

    // Take only the value token before any next label/separator word like "IFSC", "PHONE", "STATEMENT", "PERIOD"
    let candidate = match[1]
      .split(/\b(?:IFSC|MICR|PHONE|MOBILE|MOB|EMAIL|CKYC|PAN|CUSTOMER|STATEMENT|PERIOD|CURRENCY|BRANCH|NOMINEE|OPENING|CLOSING|DATE|TYPE|ADDRESS)\b/i)[0]
      .trim();

    if (!candidate) continue;
    // Must not accidentally contain only a short year or non-account token from an unrelated label
    const digits = candidate.replace(/\D/g, '');
    if (digits.length < 4) continue;

    // Verify we aren't reading a pure masked phone line whose prefix happened to mention "Account"
    if (NON_ACCOUNT_LABEL_RE.test(line.slice(0, matchIndex))) continue;

    return digits.slice(-4);
  }
  return null;
}

export type DetectedAccountHints = {
  bankName: string | null;
  last4: string | null;
  source: 'header_ifsc' | 'header_name' | 'filename' | 'ambiguous' | 'none';
};

/**
 * Issuer-anchored bank and account-suffix detector.
 *
 * Source priority:
 *  1. Page-1 header block / `statementHeader` strictly above the table header
 *     - IFSC prefix map first, then explicit issuer bank name with word boundaries
 *     - Conflicting/ambiguous header banks return `{ bankName: null, last4: null, source: 'ambiguous' }`
 *  2. Filename hint as weak fallback ONLY when header metadata is missing
 *
 * `last4` is extracted strictly from a labeled header account line (never from narrations,
 * phone numbers, UTRs, IFSCs, or unlabelled masked strings).
 */
export function extractIssuerAccountHints(hints: {
  filename?: string | null;
  headerText?: string | null;
}): DetectedAccountHints {
  const headerBlock = extractPreTableHeaderBlock(hints.headerText);
  const filename = (hints.filename ?? '').trim();

  const headerIfscBanks = detectBanksFromIfsc(headerBlock);
  const headerNameBanks = detectBanksFromNames(headerBlock, 'header');

  // Conflicting IFSC codes in header -> ambiguous, hide banner
  if (headerIfscBanks.length > 1) {
    return { bankName: null, last4: null, source: 'ambiguous' };
  }
  // Conflicting explicit bank names in header -> ambiguous, hide banner
  if (headerNameBanks.length > 1) {
    return { bankName: null, last4: null, source: 'ambiguous' };
  }
  // Header IFSC and header explicit bank name disagree -> ambiguous, hide banner
  if (headerIfscBanks.length === 1 && headerNameBanks.length === 1 && headerIfscBanks[0] !== headerNameBanks[0]) {
    return { bankName: null, last4: null, source: 'ambiguous' };
  }

  const last4 = extractLabeledHeaderLast4(headerBlock);

  if (headerIfscBanks.length === 1) {
    return { bankName: headerIfscBanks[0], last4, source: 'header_ifsc' };
  }
  if (headerNameBanks.length === 1) {
    return { bankName: headerNameBanks[0], last4, source: 'header_name' };
  }

  // Weak fallback: filename hint only when header metadata has no issuer bank.
  const filenameBanks = detectBanksFromNames(filename, 'filename');
  if (filenameBanks.length === 1) {
    return { bankName: filenameBanks[0], last4, source: 'filename' };
  }

  return { bankName: null, last4: null, source: filenameBanks.length > 1 ? 'ambiguous' : 'none' };
}

function metadataHeaderText(meta: Record<string, unknown> | null | undefined): string {
  if (!meta) return '';
  return [
    meta.bank_name,
    meta.institution,
    meta.account_number,
    meta.account_label,
    meta.header_text,
    meta.statement_header,
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join('\n');
}

/**
 * Render-time resolution for `AccountAssignment`.
 *
 * Ensures that already-uploaded statements created before the issuer-anchored fix
 * immediately stop showing poisoned suggestions (e.g. `HDFC ••••4633` on an IDFC FIRST PDF).
 */
export function resolveStatementDetectedAccount(input: {
  filename?: string | null;
  metadata?: Record<string, unknown> | null;
}): { bankName: string | null; last4: string | null } {
  const meta = input.metadata && typeof input.metadata === 'object' && !Array.isArray(input.metadata)
    ? input.metadata
    : null;

  const isVersion2 = meta?.detected_bank_version === DETECTED_ACCOUNT_VERSION;
  if (isVersion2) {
    const bankName = typeof meta?.detected_bank_name === 'string' && meta.detected_bank_name.trim()
      ? meta.detected_bank_name.trim()
      : null;
    const rawLast4 = typeof meta?.detected_account_last4 === 'string'
      ? meta.detected_account_last4.replace(/\D/g, '').slice(-4)
      : '';
    const last4 = rawLast4.length === 4 ? rawLast4 : null;
    return { bankName, last4: bankName ? last4 : null };
  }

  // Legacy (pre-v2) statement: do NOT trust unversioned `detected_bank_name` or `detected_account_last4`,
  // because legacy rows may have been poisoned by counterparty narrations and masked phone numbers.
  const headerFromMeta = metadataHeaderText(meta);
  const revalidated = extractIssuerAccountHints({
    filename: input.filename,
    headerText: headerFromMeta,
  });
  return { bankName: revalidated.bankName, last4: revalidated.last4 };
}

export type MatchableAccount = {
  id: string;
  name: string;
  institution: string | null;
  last4?: string | null;
  active: boolean;
};

/**
 * Returns a saved active account to suggest linking ONLY when it matches the detected
 * issuer bank (and `last4` as well whenever both the statement and saved account have one).
 */
export function findSuggestedFinancialAccount<T extends MatchableAccount>(
  accounts: readonly T[],
  detectedBankName: string | null | undefined,
  detectedLast4: string | null | undefined,
): T | undefined {
  const targetBank = canonicalBankLabel(detectedBankName) ?? (detectedBankName ?? '').trim().toUpperCase();
  if (!targetBank) return undefined;

  const targetLast4 = (detectedLast4 ?? '').replace(/\D/g, '').slice(-4);
  const hasTargetLast4 = targetLast4.length === 4;

  const bankMatches = accounts.filter((a) => {
    if (!a.active) return false;
    const acctText = [a.institution ?? '', a.name ?? ''].join(' ').trim();
    const acctCanonical = canonicalBankLabel(acctText);
    if (acctCanonical && canonicalBankLabel(detectedBankName)) {
      return acctCanonical === canonicalBankLabel(detectedBankName);
    }
    return acctText.toUpperCase().includes(targetBank.toUpperCase());
  });

  if (bankMatches.length === 0) return undefined;

  if (hasTargetLast4) {
    // Prefer an exact bank + last4 match.
    const exact = bankMatches.find((a) => {
      const acctLast4 = (a.last4 ?? '').replace(/\D/g, '').slice(-4);
      return acctLast4.length === 4 && acctLast4 === targetLast4;
    });
    if (exact) return exact;

    // Never match a bank account whose saved last4 explicitly disagrees with the detected last4.
    const compatible = bankMatches.filter((a) => {
      const acctLast4 = (a.last4 ?? '').replace(/\D/g, '').slice(-4);
      return acctLast4.length < 4;
    });
    return compatible.length === 1 ? compatible[0] : undefined;
  }

  return bankMatches.length === 1 ? bankMatches[0] : undefined;
}
