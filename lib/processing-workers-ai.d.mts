export class WorkersAiError extends Error {}
type CandidateRow = [string | null, string, string | null, string | null];
type Page = {pageNumber: number; rows: CandidateRow[]};
type RawSummary = Record<string, unknown>;
export function createStatementWorkersAi(env?: Record<string, string | undefined>): {
  extractPage(image: Buffer, signal?: AbortSignal): Promise<{rows: CandidateRow[]}>;
  readPrintedSummary(images: Buffer[], signal?: AbortSignal): Promise<RawSummary>;
  suggestDescriptionCues(rows: Array<{direction: 'debit' | 'credit'; minimizedNarration: string}>, signal?: AbortSignal): Promise<Array<{index: number; cue: string}>>;
};
export function verifyStatementLedger(pages: Page[], pageCount: number, evidence: RawSummary): {
  rows: Array<{date: string; description: string; amount: string; direction: 'debit' | 'credit'; balance: string | null; page: number; pageRow: number}>;
  financial: {currency: string; opening: string; closing: string; debit: string; credit: string; debitCount: number; creditCount: number; printedOrder: 'ascending' | 'descending'};
};
