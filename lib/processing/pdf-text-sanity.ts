export type PdfTextSanityReason =
  | 'empty'
  | 'mojibake_chars'
  | 'low_alphanumeric_ratio'
  | 'no_financial_patterns'
  | 'ok';

export type PdfTextSanityResult = {
  sane: boolean;
  reason: PdfTextSanityReason;
  printableAlnumRatio: number;
  hasFinancialPattern: boolean;
};

const DATE_PATTERN =
  /\b(?:\d{1,2}[-/.](?:\d{1,2}|[A-Za-z]{3,9})[-/.]\d{2,4}|\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4})\b/;

const AMOUNT_PATTERN =
  /(?:^|[\s:(₹$€£¥-])\d{1,3}(?:,\d{2,3})*\.\d{2}(?:$|[\s),]|(?:\s*(?:DR|CR)\b))|\b\d+\.\d{2}\b/i;

/**
 * Validates whether text extracted from a PDF text layer is readable or garbled
 * (e.g. CID font / ToUnicode CMap corruption / mojibake).
 * Garbled or empty text should trigger vision/OCR extraction instead of corrupting rows.
 */
export function assessPdfPageTextSanity(text: string): PdfTextSanityResult {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) {
    return {
      sane: false,
      reason: 'empty',
      printableAlnumRatio: 0,
      hasFinancialPattern: false,
    };
  }

  const nonWs = trimmed.replace(/\s+/g, '');
  if (!nonWs.length) {
    return {
      sane: false,
      reason: 'empty',
      printableAlnumRatio: 0,
      hasFinancialPattern: false,
    };
  }

  // Check replacement chars (\uFFFD), Private Use Area (\uE000-\uF8FF), and non-printable control chars.
  const garbledMatches =
    nonWs.match(/[\uFFFD\uE000-\uF8FF\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g) ?? [];
  const garbledRatio = garbledMatches.length / nonWs.length;

  const alnumMatches = nonWs.match(/[A-Za-z0-9\p{L}\p{N}]/gu) ?? [];
  const printableAlnumRatio = alnumMatches.length / nonWs.length;
  const hasFinancialPattern = DATE_PATTERN.test(trimmed) || AMOUNT_PATTERN.test(trimmed);

  if (garbledRatio > 0.03) {
    return {
      sane: false,
      reason: 'mojibake_chars',
      printableAlnumRatio,
      hasFinancialPattern,
    };
  }

  if (printableAlnumRatio < 0.45) {
    return {
      sane: false,
      reason: 'low_alphanumeric_ratio',
      printableAlnumRatio,
      hasFinancialPattern,
    };
  }

  if (nonWs.length >= 40 && !hasFinancialPattern) {
    return {
      sane: false,
      reason: 'no_financial_patterns',
      printableAlnumRatio,
      hasFinancialPattern: false,
    };
  }

  return {
    sane: true,
    reason: 'ok',
    printableAlnumRatio,
    hasFinancialPattern,
  };
}
