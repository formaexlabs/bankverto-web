export class WorkersAiError extends Error {}
type CandidateRow = [string | null, string, string | null, string | null];
type Page = {pageNumber: number; rows: CandidateRow[]};
type RawSummary = Record<string, unknown>;
export function createStatementWorkersAi(env?: Record<string, string | undefined>): {
  extractPage(image: Buffer, signal?: AbortSignal): Promise<{rows: CandidateRow[]}>;
  readPrintedSummary(images: Buffer[], signal?: AbortSignal): Promise<RawSummary>;
  countPageTransactions(image: Buffer, signal?: AbortSignal): Promise<number>;
  suggestDescriptionCues(rows: Array<{direction: 'debit' | 'credit'; minimizedNarration: string}>, signal?: AbortSignal): Promise<Array<{index: number; cue: string}>>;
};
export function needsPageCounts(evidence: RawSummary): boolean;
export function verifyStatementLedger(pages: Page[], pageCount: number, evidence: RawSummary, pageCounts?: number[]): {
  rows: Array<{date: string; description: string; amount: string; direction: 'debit' | 'credit'; balance: string | null; page: number; pageRow: number}>;
  financial: {currency: string; opening: string | null; closing: string | null; debit: string | null;
    credit: string | null; debitCount: number | null; creditCount: number | null; pageCounts?: number[];
    printedOrder: 'ascending' | 'descending'};
};
