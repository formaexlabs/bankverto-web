import {
  applyFinancialYearGuard,
  prepareVouchers,
  tallyXml,
  type AccountingRow,
  type Voucher,
  type VoucherWarning,
} from '../accounting';
import {
  csvCell,
  exportHeaders,
  normalizeChronologicalSnapshot,
  transactionExportRow,
  type ExportDateBasis,
} from './rows';
import { exportSummary, transactionWorkbook } from './workbook';
import { tallyWorkbook } from './tally-xlsx';

export type StandardExportFormat = 'csv' | 'json' | 'xlsx';
export type TallyExportFormat = 'tally_xml' | 'tally_xlsx';

export function serializeCsvExport(
  headers: readonly string[],
  rows: readonly unknown[][],
): string {
  return '\ufeff' + [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function serializeJsonExport(
  workspaceId: string,
  headers: readonly string[],
  rows: readonly unknown[][],
): string {
  return JSON.stringify({
    workspaceId,
    transactions: rows.map((row) =>
      Object.fromEntries(headers.map((key, index) => [key, row[index] ?? null])),
    ),
  });
}

export async function serializeXlsxExport(
  headers: readonly string[],
  rows: readonly unknown[][],
  snapshot: readonly Record<string, unknown>[],
): Promise<Buffer> {
  return Buffer.from(
    await transactionWorkbook(headers, [...rows], [exportSummary(snapshot)]),
  );
}

export async function serializeNormalizedExport(
  format: StandardExportFormat,
  workspaceId: string,
  headers: readonly string[],
  rows: readonly unknown[][],
  snapshot: readonly Record<string, unknown>[],
): Promise<{ bytes: Buffer; contentType: string }> {
  if (format === 'csv') {
    return {
      bytes: Buffer.from(serializeCsvExport(headers, rows), 'utf8'),
      contentType: 'text/csv; charset=utf-8',
    };
  }
  if (format === 'json') {
    return {
      bytes: Buffer.from(serializeJsonExport(workspaceId, headers, rows), 'utf8'),
      contentType: 'application/json',
    };
  }
  return {
    bytes: await serializeXlsxExport(headers, rows, snapshot),
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
}

export async function serializeStandardExport(options: {
  format: StandardExportFormat;
  workspaceId: string;
  snapshot: readonly Record<string, unknown>[];
  lens?: 'personal' | 'ca';
  dateBasis?: ExportDateBasis;
}): Promise<{ bytes: Buffer; contentType: string; normalizedSnapshot: Record<string, unknown>[] }> {
  const dateBasis = options.dateBasis ?? 'posting';
  const lens = options.lens ?? 'personal';
  const normalizedSnapshot = normalizeChronologicalSnapshot(options.snapshot, { dateBasis });
  const rows = normalizedSnapshot.map((row) => transactionExportRow(row, lens, { dateBasis }));
  const serialized = await serializeNormalizedExport(
    options.format,
    options.workspaceId,
    exportHeaders,
    rows,
    normalizedSnapshot,
  );
  return { ...serialized, normalizedSnapshot };
}

export type TallyExportPreparationInput = {
  rows: AccountingRow[];
  bankLedger: string;
  suspenseLedger: string;
  company: string;
  enforceCompanyName?: boolean;
  allowUnreviewed?: boolean;
  includeExported?: boolean;
  ledgers?: { name: string; group?: string | null }[];
  dateBasis?: ExportDateBasis;
  financialYear?: string;
  fyAction?: 'warn' | 'filter' | 'clamp';
  inlineMasterLedgers?: { name: string; group: string }[];
};

export function prepareValidatedTallyVouchers(input: TallyExportPreparationInput): {
  rows: AccountingRow[];
  vouchers: (Voucher & { isContraSecondary?: boolean })[];
  allVouchers: (Voucher & { isContraSecondary?: boolean })[];
  issues: { id: string; message: string }[];
  warnings: VoucherWarning[];
  fyWarning: {
    financialYear: string;
    start: string;
    end: string;
    outOfFyCount: number;
    dates: string[];
    action: 'warn' | 'filter' | 'clamp';
  } | null;
} {
  const dateBasis = input.dateBasis ?? 'posting';
  const fyAction = input.fyAction === 'filter' || input.fyAction === 'clamp' ? input.fyAction : 'warn';
  let rows = input.rows;
  let fyWarning: {
    financialYear: string;
    start: string;
    end: string;
    outOfFyCount: number;
    dates: string[];
    action: 'warn' | 'filter' | 'clamp';
  } | null = null;

  if (typeof input.financialYear === 'string' && input.financialYear.trim()) {
    const fy = input.financialYear.trim();
    const guarded = applyFinancialYearGuard(input.rows, fy, { action: fyAction, dateBasis });
    rows = guarded.rows;
    if (guarded.outOfFyCount > 0) {
      fyWarning = {
        financialYear: fy,
        start: guarded.bounds.start,
        end: guarded.bounds.end,
        outOfFyCount: guarded.outOfFyCount,
        dates: guarded.outOfFyDates,
        action: fyAction,
      };
    }
  }

  const chartLedgers = input.ledgers ?? [];
  const preview = prepareVouchers(rows, input.bankLedger, {
    suspenseLedger: input.suspenseLedger,
    allowUnreviewed: input.allowUnreviewed === true,
    includeExported: input.includeExported === true,
    ledgers: chartLedgers.length ? chartLedgers : undefined,
    dateBasis,
  });

  const allVouchers = preview.vouchers;
  const ledgerByKey = new Map<string, string>();
  for (const l of chartLedgers) {
    const trimmed = l.name?.trim();
    if (trimmed) {
      const k = trimmed.toLocaleLowerCase('en');
      if (!ledgerByKey.has(k)) ledgerByKey.set(k, trimmed);
    }
  }
  if (ledgerByKey.size && !input.inlineMasterLedgers?.length) {
    const valid: (Voucher & { isContraSecondary?: boolean })[] = [];
    for (const v of preview.vouchers) {
      const allMatched = v.entries.every((e) => ledgerByKey.has(e.ledger.trim().toLocaleLowerCase('en')));
      if (!allMatched) {
        preview.issues.push({
          id: v.id,
          message: 'A ledger is not in the client’s imported Chart of Accounts.',
        });
        continue;
      }
      const canonicalEntries = v.entries.map((e) => ({
        ...e,
        ledger: ledgerByKey.get(e.ledger.trim().toLocaleLowerCase('en')) ?? e.ledger,
      }));
      const canonicalBankParty = v.bankPartyName
        ? ledgerByKey.get(v.bankPartyName.trim().toLocaleLowerCase('en')) ?? v.bankPartyName
        : v.bankPartyName;
      valid.push({
        ...v,
        ...(canonicalBankParty !== undefined ? { bankPartyName: canonicalBankParty } : {}),
        entries: canonicalEntries,
      });
    }
    preview.vouchers = valid;
  }

  return { rows, vouchers: preview.vouchers, allVouchers, issues: preview.issues, warnings: preview.warnings, fyWarning };
}

export async function serializeTallyExport(
  format: TallyExportFormat,
  vouchers: (Voucher & { isContraSecondary?: boolean })[],
  company: string,
  options?: {
    enforceCompanyName?: boolean;
    inlineMasterLedgers?: { name: string; group: string }[];
  },
): Promise<{ bytes: Buffer; contentType: string }> {
  if (format === 'tally_xml') {
    const xml = tallyXml(vouchers, company, {
      enforceCompanyName: options?.enforceCompanyName,
      inlineMasterLedgers: options?.inlineMasterLedgers,
    });
    return { bytes: Buffer.from(xml, 'utf8'), contentType: 'application/xml; charset=utf-8' };
  }
  return {
    bytes: Buffer.from(await tallyWorkbook(vouchers)),
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
}
