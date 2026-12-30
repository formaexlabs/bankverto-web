import posixPath from 'node:path/posix';
import { Inflate } from 'fflate';

export type TsRawGrid = { kind: 'csv' | 'xlsx'; records: (string | string[])[] };
export type TsGridDecodeResult =
  | { status: 'decoded'; grid: TsRawGrid }
  | { status: 'fallback'; reason: string };

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_ROWS = 100_000;
const MAX_GRID_ROWS = MAX_ROWS + 50;
const MAX_COLS = 256;
const MAX_CELL_LENGTH = 16_000;
const MAX_UNPACKED = 64 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 2048;

const CSV_MIME = 'text/csv';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const BUILTIN_DATE_NUM_FMTS = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22,
  27, 28, 29, 30, 31, 32, 33, 34, 35, 36,
  50, 51, 52, 53, 54, 55, 56, 57, 58,
]);

export const HARD_REJECT_GRID_ERRORS = new Set([
  'file_size_limit_exceeded',
  'statement_import_limit_exceeded',
  'unsafe_statement_xml',
  'unsafe_statement_workbook',
  'unsupported_encrypted_workbook',
  'hidden_statement_data',
  'statement_formulas_not_supported',
  'multiple_statement_sheets',
  'unsupported_statement_cell',
]);

export class GridDecodeSecurityError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.name = 'GridDecodeSecurityError';
    this.code = code;
  }
}

function failSecurity(code: string): never {
  throw new GridDecodeSecurityError(code);
}

function isZipMagic(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

function decodeTextStrict(bytes: Uint8Array): string {
  if (bytes.length === 0 || bytes.length > MAX_BYTES) {
    failSecurity('file_size_limit_exceeded');
  }
  const hasUtf16Le = bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe;
  const hasUtf16Be = bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff;
  let text: string;
  if (hasUtf16Le || hasUtf16Be) {
    text = new TextDecoder(hasUtf16Le ? 'utf-16le' : 'utf-16be', { fatal: false }).decode(bytes.subarray(2));
  } else {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      // Match Python's cp1252 fallback for legacy Windows bank exports.
      text = new TextDecoder('windows-1252').decode(bytes);
    }
    if (text.charCodeAt(0) === 0xfeff) {
      text = text.slice(1);
    }
  }
  if (text.includes('\x00')) {
    throw new Error('invalid_native_statement');
  }
  return text;
}

function sniffCsvDelimiter(sample: string): string {
  const candidates = [',', ';', '\t', '|'];
  const lines = sample.split(/\r\n|\n|\r/).filter((l) => l.length > 0).slice(0, 20);
  if (lines.length === 0) return ',';
  let best = ',';
  let bestScore = -1;
  for (const delim of candidates) {
    const counts = lines.map((line) => {
      let inQuote = false;
      let count = 0;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuote && line[i + 1] === '"') i++;
          else inQuote = !inQuote;
        } else if (!inQuote && ch === delim) {
          count++;
        }
      }
      return count;
    });
    const nonZero = counts.filter((c) => c > 0);
    if (nonZero.length === 0) continue;
    const freq = new Map<number, number>();
    for (const c of nonZero) freq.set(c, (freq.get(c) ?? 0) + 1);
    const maxFreq = Math.max(...freq.values());
    const avgCount = nonZero.reduce((a, b) => a + b, 0) / nonZero.length;
    const score = maxFreq * 100 + avgCount;
    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }
  return best;
}

export function decodeCsvRecords(bytes: Uint8Array): TsRawGrid {
  const raw = decodeTextStrict(bytes);
  const delim = sniffCsvDelimiter(raw.slice(0, 16_384));
  const records: string[] = [];
  const len = raw.length;
  let pos = 0;

  while (pos < len) {
    const start = pos;
    let inQuote = false;
    let atFieldStart = true;
    while (pos < len) {
      const ch = raw[pos];
      if (inQuote) {
        if (ch === '"') {
          if (raw[pos + 1] === '"') {
            pos += 2;
            continue;
          }
          inQuote = false;
        }
        pos++;
        continue;
      }
      if (atFieldStart && ch === '"') {
        inQuote = true;
        atFieldStart = false;
        pos++;
        continue;
      }
      if (ch === delim) {
        atFieldStart = true;
        pos++;
        continue;
      }
      if (ch === '\r') {
        pos += raw[pos + 1] === '\n' ? 2 : 1;
        break;
      }
      if (ch === '\n') {
        pos++;
        break;
      }
      atFieldStart = false;
      pos++;
    }
    if (inQuote) {
      throw new Error('invalid_native_statement');
    }
    records.push(raw.slice(start, pos));
    if (records.length > MAX_GRID_ROWS) {
      failSecurity('statement_import_limit_exceeded');
    }
  }

  return { kind: 'csv', records };
}

function unescapeXml(value: string): string {
  if (!value.includes('&')) return value;
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_match, entity: string) => {
    if (entity === 'amp') return '&';
    if (entity === 'lt') return '<';
    if (entity === 'gt') return '>';
    if (entity === 'quot') return '"';
    if (entity === 'apos') return "'";
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const cp = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    if (entity.startsWith('#')) {
      const cp = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    return '';
  });
}

function checkXmlSafety(xml: string): void {
  if (/<!\s*(?:DOCTYPE|ENTITY)/i.test(xml)) {
    failSecurity('unsafe_statement_xml');
  }
}

function parseAttrs(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = Object.create(null);
  const re = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrText)) !== null) {
    const rawKey = m[1];
    const key = rawKey.includes(':') ? rawKey.slice(rawKey.indexOf(':') + 1) : rawKey;
    attrs[key] = unescapeXml(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

type ZipEntryMeta = {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
};

function hasZip64ExtraField(bytes: Uint8Array, extraStart: number, extraLen: number): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = extraStart;
  const end = extraStart + extraLen;
  while (p + 4 <= end) {
    const headerId = view.getUint16(p, true);
    const dataSize = view.getUint16(p + 2, true);
    if (headerId === 0x0001) return true;
    p += 4 + dataSize;
  }
  return false;
}

function isNeededXlsxEntry(name: string): boolean {
  return (
    name === 'xl/workbook.xml' ||
    name === 'xl/_rels/workbook.xml.rels' ||
    name === 'xl/sharedStrings.xml' ||
    name === 'xl/styles.xml' ||
    name.startsWith('xl/worksheets/')
  );
}

function checkZipCentralDirectory(bytes: Uint8Array): Map<string, ZipEntryMeta> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65_557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error('invalid_native_statement');

  const diskNumber = view.getUint16(eocdOffset + 4, true);
  const cdDisk = view.getUint16(eocdOffset + 6, true);
  if (diskNumber !== 0 || cdDisk !== 0) {
    failSecurity('statement_import_limit_exceeded');
  }
  const diskEntries = view.getUint16(eocdOffset + 8, true);
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  if (diskEntries === 0xffff || totalEntries === 0xffff || totalEntries > MAX_ZIP_ENTRIES) {
    failSecurity('statement_import_limit_exceeded');
  }
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  if (cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    failSecurity('statement_import_limit_exceeded');
  }
  if (cdOffset + cdSize > bytes.length) {
    throw new Error('invalid_native_statement');
  }

  let pos = cdOffset;
  let totalUnpacked = 0;
  const seen = new Set<string>();
  const needed = new Map<string, ZipEntryMeta>();
  const decoder = new TextDecoder('utf-8');

  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > bytes.length || view.getUint32(pos, true) !== 0x02014b50) {
      throw new Error('invalid_native_statement');
    }
    const flags = view.getUint16(pos + 8, true);
    if (flags & 1) {
      failSecurity('unsupported_encrypted_workbook');
    }
    const method = view.getUint16(pos + 10, true);
    if (method !== 0 && method !== 8) {
      failSecurity('unsafe_statement_workbook');
    }
    const compressedSize = view.getUint32(pos + 20, true);
    const uncompressedSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localHeaderOffset = view.getUint32(pos + 42, true);
    if (
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      localHeaderOffset === 0xffffffff
    ) {
      failSecurity('statement_import_limit_exceeded');
    }
    if (pos + 46 + nameLen + extraLen + commentLen > bytes.length) {
      throw new Error('invalid_native_statement');
    }
    if (hasZip64ExtraField(bytes, pos + 46 + nameLen, extraLen)) {
      failSecurity('statement_import_limit_exceeded');
    }
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    if (seen.has(name)) {
      failSecurity('statement_import_limit_exceeded');
    }
    seen.add(name);
    if (name.includes('..') || name.startsWith('/') || name.includes('\\')) {
      failSecurity('unsafe_statement_workbook');
    }
    const lower = name.toLowerCase();
    if (lower.includes('vba') || name.startsWith('xl/externalLinks/') || name.startsWith('xl/embeddings/')) {
      failSecurity('unsafe_statement_workbook');
    }
    totalUnpacked += uncompressedSize;
    if (totalUnpacked > MAX_UNPACKED) {
      failSecurity('statement_import_limit_exceeded');
    }
    if (isNeededXlsxEntry(name)) {
      needed.set(name, { name, method, compressedSize, uncompressedSize, localHeaderOffset });
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return needed;
}

function inflateEntryBounded(
  bytes: Uint8Array,
  meta: ZipEntryMeta,
  budget: { totalActualUnpacked: number },
): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const lh = meta.localHeaderOffset;
  if (lh + 30 > bytes.length || view.getUint32(lh, true) !== 0x04034b50) {
    throw new Error('invalid_native_statement');
  }
  const lhFlags = view.getUint16(lh + 6, true);
  if (lhFlags & 1) {
    failSecurity('unsupported_encrypted_workbook');
  }
  const lhMethod = view.getUint16(lh + 8, true);
  if (lhMethod !== meta.method) {
    throw new Error('invalid_native_statement');
  }
  const lhNameLen = view.getUint16(lh + 26, true);
  const lhExtraLen = view.getUint16(lh + 28, true);
  const dataStart = lh + 30 + lhNameLen + lhExtraLen;
  if (dataStart > bytes.length) {
    throw new Error('invalid_native_statement');
  }
  const lhName = new TextDecoder('utf-8').decode(bytes.subarray(lh + 30, lh + 30 + lhNameLen));
  if (lhName !== meta.name) {
    failSecurity('unsafe_statement_workbook');
  }
  if (hasZip64ExtraField(bytes, lh + 30 + lhNameLen, lhExtraLen)) {
    failSecurity('statement_import_limit_exceeded');
  }
  const dataEnd = dataStart + meta.compressedSize;
  if (dataEnd > bytes.length) {
    throw new Error('invalid_native_statement');
  }

  if (meta.method === 0) {
    const lhCompressedSize = view.getUint32(lh + 18, true);
    const lhUncompressedSize = view.getUint32(lh + 22, true);
    const hasDataDescriptor = (lhFlags & 0x08) !== 0;
    if (meta.compressedSize !== meta.uncompressedSize) {
      failSecurity('unsafe_statement_workbook');
    }
    if (!hasDataDescriptor) {
      if (lhCompressedSize !== meta.compressedSize || lhUncompressedSize !== meta.uncompressedSize) {
        failSecurity('unsafe_statement_workbook');
      }
    } else if (
      (lhCompressedSize !== 0 && lhCompressedSize !== meta.compressedSize) ||
      (lhUncompressedSize !== 0 && lhUncompressedSize !== meta.uncompressedSize)
    ) {
      failSecurity('unsafe_statement_workbook');
    }
    if (
      meta.compressedSize > MAX_UNPACKED ||
      budget.totalActualUnpacked + meta.compressedSize > MAX_UNPACKED
    ) {
      failSecurity('statement_import_limit_exceeded');
    }
    budget.totalActualUnpacked += meta.compressedSize;
    return bytes.subarray(dataStart, dataEnd);
  }

  const chunks: Uint8Array[] = [];
  let entryActualBytes = 0;
  const inflater = new Inflate((chunk) => {
    const nextEntryBytes = entryActualBytes + chunk.byteLength;
    const nextTotalBytes = budget.totalActualUnpacked + chunk.byteLength;
    if (nextEntryBytes > MAX_UNPACKED || nextTotalBytes > MAX_UNPACKED) {
      failSecurity('statement_import_limit_exceeded');
    }
    entryActualBytes = nextEntryBytes;
    budget.totalActualUnpacked = nextTotalBytes;
    chunks.push(chunk);
  });

  // Push compressed input in 4 KiB slices so even a 1000:1 spoofed-header ZIP bomb
  // aborts promptly with bounded intermediate allocation.
  const sliceSize = 4_096;
  for (let offset = dataStart; offset < dataEnd; offset += sliceSize) {
    const nextEnd = Math.min(offset + sliceSize, dataEnd);
    inflater.push(bytes.subarray(offset, nextEnd), nextEnd === dataEnd);
  }

  if (chunks.length === 1) return chunks[0];
  const out = new Uint8Array(entryActualBytes);
  let writePos = 0;
  for (const chunk of chunks) {
    out.set(chunk, writePos);
    writePos += chunk.byteLength;
  }
  return out;
}

function decodeXmlPartStrict(bytes: Uint8Array): string {
  if (bytes.length === 0 || bytes.length > MAX_BYTES) {
    failSecurity(bytes.length === 0 ? 'unsafe_statement_xml' : 'statement_import_limit_exceeded');
  }
  const hasUtf16LeBom = bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe;
  const hasUtf16BeBom = bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff;
  // Reject BOM-less UTF-16 XML patterns before decoding so non-UTF-8 cannot hide <!DOCTYPE/<!ENTITY.
  if (!hasUtf16LeBom && !hasUtf16BeBom && bytes.length >= 2) {
    if ((bytes[0] === 0x3c && bytes[1] === 0x00) || (bytes[0] === 0x00 && bytes[1] === 0x3c)) {
      failSecurity('unsafe_statement_xml');
    }
  }
  let text: string;
  try {
    text = decodeTextStrict(bytes);
  } catch (err) {
    if (err instanceof GridDecodeSecurityError) throw err;
    failSecurity('unsafe_statement_xml');
  }
  if (text.includes('\x00')) {
    failSecurity('unsafe_statement_xml');
  }
  return text;
}

function expandDecimalNoExponent(raw: string): string {
  const s = raw.trim();
  if (!/^[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(s)) {
    throw new Error('invalid_transaction_amount');
  }
  const m = /^([+-]?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(s)!;
  const sign = m[1] === '-' ? '-' : '';
  const intPart = m[2];
  const fracPart = m[3] ?? '';
  const exp = m[4] ? Number.parseInt(m[4], 10) : 0;
  if (!Number.isFinite(exp) || Math.abs(exp) > 20) {
    throw new Error('invalid_transaction_amount');
  }
  if (exp === 0) {
    return `${sign}${intPart}${fracPart ? `.${fracPart}` : ''}`;
  }
  const digits = intPart + fracPart;
  const decimalPos = intPart.length + exp;
  if (decimalPos <= 0) {
    return `${sign}0.${'0'.repeat(-decimalPos)}${digits}`;
  }
  if (decimalPos >= digits.length) {
    return `${sign}${digits}${'0'.repeat(decimalPos - digits.length)}`;
  }
  return `${sign}${digits.slice(0, decimalPos)}.${digits.slice(decimalPos)}`;
}

function excelSerialToIsoDate(raw: string, epoch1904: boolean): string {
  const serial = Number(expandDecimalNoExponent(raw));
  if (!Number.isFinite(serial) || serial < 0 || serial > 2_958_465 || (!epoch1904 && serial >= 60 && serial < 61)) {
    throw new Error('invalid_transaction_date');
  }
  const days = Math.trunc(serial);
  const originMs = epoch1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 31);
  const adjustedDays = epoch1904 || days < 60 ? days : days - 1;
  return new Date(originMs + adjustedDays * 86_400_000).toISOString().slice(0, 10);
}

function parseSharedStrings(xml: string): string[] {
  checkXmlSafety(xml);
  const strings: string[] = [];
  const siRe = /<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>/g;
  const tRe = /<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRe.exec(xml)) !== null) {
    const inner = siMatch[1];
    let out = '';
    tRe.lastIndex = 0;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRe.exec(inner)) !== null) {
      out += unescapeXml(tMatch[1]);
    }
    strings.push(out);
  }
  return strings;
}

function parseDateStyles(xml: string): Set<number> {
  checkXmlSafety(xml);
  const custom = new Map<number, string>();
  const numFmtRe = /<(?:\w+:)?numFmt\b([^>]*?)\/?>/g;
  let m: RegExpExecArray | null;
  while ((m = numFmtRe.exec(xml)) !== null) {
    const attrs = parseAttrs(m[1]);
    const id = Number.parseInt(attrs.numFmtId ?? '', 10);
    if (Number.isFinite(id)) custom.set(id, attrs.formatCode ?? '');
  }
  const dateStyles = new Set<number>();
  const cellXfsMatch = /<(?:\w+:)?cellXfs(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?cellXfs>/.exec(xml);
  if (cellXfsMatch) {
    const xfRe = /<(?:\w+:)?xf\b([^>]*?)(?:\/>|>[\s\S]*?<\/(?:\w+:)?xf>)/g;
    let index = 0;
    while ((m = xfRe.exec(cellXfsMatch[1])) !== null) {
      const attrs = parseAttrs(m[1]);
      const numFmtId = Number.parseInt(attrs.numFmtId ?? '0', 10);
      const rawFmt = custom.get(numFmtId) ?? '';
      const cleanedFmt = rawFmt.replace(/"[^"]*"|\\.|\[[^\]]*\]/g, '');
      if (BUILTIN_DATE_NUM_FMTS.has(numFmtId) || /[yd]/i.test(cleanedFmt)) {
        dateStyles.add(index);
      }
      index++;
    }
  }
  return dateStyles;
}

export function decodeXlsxRecords(bytes: Uint8Array): TsRawGrid {
  if (bytes.length === 0 || bytes.length > MAX_BYTES) {
    failSecurity('file_size_limit_exceeded');
  }
  if (!isZipMagic(bytes)) {
    throw new Error('invalid_native_statement');
  }
  const entries = checkZipCentralDirectory(bytes);
  const budget = { totalActualUnpacked: 0 };

  const readPart = (name: string): string => {
    const meta = entries.get(name);
    if (!meta) throw new Error('invalid_native_statement');
    const data = inflateEntryBounded(bytes, meta, budget);
    const text = decodeXmlPartStrict(data);
    checkXmlSafety(text);
    return text;
  };

  const workbookXml = readPart('xl/workbook.xml');
  const wbPrMatch = /<(?:\w+:)?workbookPr\b([^>]*?)\/?>/.exec(workbookXml);
  const wbPrAttrs = wbPrMatch ? parseAttrs(wbPrMatch[1]) : {};
  const epoch1904 = wbPrAttrs.date1904 === '1' || wbPrAttrs.date1904 === 'true';

  const relsXml = readPart('xl/_rels/workbook.xml.rels');
  const rels = new Map<string, { type: string; target: string; targetMode: string }>();
  const relRe = /<(?:\w+:)?Relationship\b([^>]*?)\/?>/g;
  let relMatch: RegExpExecArray | null;
  while ((relMatch = relRe.exec(relsXml)) !== null) {
    const attrs = parseAttrs(relMatch[1]);
    if (attrs.TargetMode === 'External') {
      failSecurity('unsafe_statement_workbook');
    }
    if (attrs.Id) {
      rels.set(attrs.Id, {
        type: attrs.Type ?? '',
        target: attrs.Target ?? '',
        targetMode: attrs.TargetMode ?? '',
      });
    }
  }

  const sheetsSection = /<(?:\w+:)?sheets(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?sheets>/.exec(workbookXml);
  if (!sheetsSection) throw new Error('invalid_native_statement');
  const sheetTags: Record<string, string>[] = [];
  const sheetTagRe = /<(?:\w+:)?sheet\b([^>]*?)\/?>/g;
  let sheetTagMatch: RegExpExecArray | null;
  while ((sheetTagMatch = sheetTagRe.exec(sheetsSection[1])) !== null) {
    sheetTags.push(parseAttrs(sheetTagMatch[1]));
  }
  if (sheetTags.length !== 1 || (sheetTags[0].state ?? 'visible') !== 'visible') {
    failSecurity('multiple_statement_sheets');
  }
  const relId = sheetTags[0].id ?? '';
  const rel = rels.get(relId);
  if (!rel || !rel.type.endsWith('/worksheet')) {
    throw new Error('invalid_native_statement');
  }
  const rawTarget = rel.target;
  const sheetPath = posixPath.normalize(
    rawTarget.startsWith('/') ? rawTarget.slice(1) : posixPath.join('xl', rawTarget),
  );
  if (!sheetPath.startsWith('xl/worksheets/')) {
    failSecurity('unsafe_statement_workbook');
  }

  const sheetXml = readPart(sheetPath);
  if (/<(?:\w+:)?col\b[^>]*\bhidden\s*=\s*["'](?:1|true)["']/i.test(sheetXml)) {
    failSecurity('hidden_statement_data');
  }
  if (/<(?:\w+:)?sheetProtection\b/i.test(sheetXml)) {
    failSecurity('unsupported_encrypted_workbook');
  }
  if (/<(?:\w+:)?f(?:\s[^>]*)?(?:\/?>)/i.test(sheetXml)) {
    failSecurity('statement_formulas_not_supported');
  }

  const strings = entries.has('xl/sharedStrings.xml') ? parseSharedStrings(readPart('xl/sharedStrings.xml')) : [];
  const dateStyles = entries.has('xl/styles.xml') ? parseDateStyles(readPart('xl/styles.xml')) : new Set<number>();

  const sheetDataMatch = /<(?:\w+:)?sheetData(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?sheetData>/.exec(sheetXml);
  const sheetData = sheetDataMatch ? sheetDataMatch[1] : '';

  const records: string[][] = [];
  let previousRow = 0;
  const rowRe = /<(?:\w+:)?row\b([^>]*?)(\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g;
  const cellRe = /<(?:\w+:)?c\b([^>]*?)(\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
  const tRe = /<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g;
  const vRe = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/;

  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRe.exec(sheetData)) !== null) {
    const rowAttrs = parseAttrs(rowMatch[1]);
    const rowNumber = Number.parseInt(rowAttrs.r ?? '0', 10);
    if (!Number.isFinite(rowNumber) || rowNumber <= previousRow || rowNumber > MAX_GRID_ROWS) {
      failSecurity('statement_import_limit_exceeded');
    }
    previousRow = rowNumber;
    if (rowAttrs.hidden === '1' || rowAttrs.hidden === 'true') {
      failSecurity('hidden_statement_data');
    }
    const rowInner = rowMatch[3] ?? '';
    const values: string[] = [];
    let previousCol = 0;
    cellRe.lastIndex = 0;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRe.exec(rowInner)) !== null) {
      const cellAttrs = parseAttrs(cellMatch[1]);
      const addrMatch = /^([A-Z]{1,3})(\d+)$/.exec(cellAttrs.r ?? '');
      if (!addrMatch || Number.parseInt(addrMatch[2], 10) !== rowNumber) {
        throw new Error('invalid_native_statement');
      }
      let column = 0;
      for (let i = 0; i < addrMatch[1].length; i++) {
        column = 26 * column + addrMatch[1].charCodeAt(i) - 64;
      }
      if (column <= previousCol || column > MAX_COLS) {
        failSecurity('statement_import_limit_exceeded');
      }
      previousCol = column;
      while (values.length < column) values.push('');

      const kind = cellAttrs.t ?? 'n';
      const cellInner = cellMatch[3] ?? '';
      const vMatch = vRe.exec(cellInner);
      let value = vMatch ? unescapeXml(vMatch[1]).trim() : '';

      if (kind === 's') {
        const idx = Number.parseInt(value, 10);
        if (!Number.isInteger(idx) || idx < 0 || idx >= strings.length) {
          throw new Error('invalid_native_statement');
        }
        value = strings[idx];
      } else if (kind === 'inlineStr') {
        const isMatch = /<(?:\w+:)?is(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?is>/.exec(cellInner);
        let textOut = '';
        if (isMatch) {
          tRe.lastIndex = 0;
          let tMatch: RegExpExecArray | null;
          while ((tMatch = tRe.exec(isMatch[1])) !== null) {
            textOut += unescapeXml(tMatch[1]);
          }
        }
        value = textOut;
      } else if (kind === 'd') {
        const iso = value.slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
          throw new Error('invalid_transaction_date');
        }
        value = iso;
      } else if (kind !== 'n' && kind !== 'str') {
        failSecurity('unsupported_statement_cell');
      } else if (value && dateStyles.has(Number.parseInt(cellAttrs.s ?? '0', 10))) {
        value = excelSerialToIsoDate(value, epoch1904);
      } else if (kind === 'n' && value) {
        value = expandDecimalNoExponent(value);
      }

      if (value.length > MAX_CELL_LENGTH) {
        failSecurity('statement_import_limit_exceeded');
      }
      values[column - 1] = value;
    }
    if (values.some((v) => v.length > 0)) {
      records.push(values);
    }
  }

  return { kind: 'xlsx', records };
}

/**
 * Attempts fast pure-TS grid decoding for CSV and XLSX files.
 * - Security/limit violations throw GridDecodeSecurityError immediately (never fallback to Pyodide).
 * - Binary .xls and non-security edge cases return `{ status: 'fallback', reason }`.
 */
export function tryDecodeStatementGridTs(bytes: Uint8Array, mime: string): TsGridDecodeResult {
  if (bytes.length === 0 || bytes.length > MAX_BYTES) {
    failSecurity('file_size_limit_exceeded');
  }
  if (mime === CSV_MIME) {
    try {
      return { status: 'decoded', grid: decodeCsvRecords(bytes) };
    } catch (err) {
      if (err instanceof GridDecodeSecurityError) throw err;
      return { status: 'fallback', reason: err instanceof Error ? err.message : 'csv_ts_fallback' };
    }
  }
  if (mime === XLSX_MIME) {
    if (!isZipMagic(bytes)) {
      return { status: 'fallback', reason: 'not_zip_magic' };
    }
    try {
      return { status: 'decoded', grid: decodeXlsxRecords(bytes) };
    } catch (err) {
      if (err instanceof GridDecodeSecurityError) throw err;
      return { status: 'fallback', reason: err instanceof Error ? err.message : 'xlsx_ts_fallback' };
    }
  }
  return { status: 'fallback', reason: 'unsupported_by_ts_decoder' };
}
