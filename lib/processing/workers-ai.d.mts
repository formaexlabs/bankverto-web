export class WorkersAiError extends Error {}
type CandidateRow = [string | null, string, string | null, string | null];
export function createStatementWorkersAi(env?: Record<string, string | undefined>): {
  extractPage(image: Buffer, signal?: AbortSignal): Promise<{rows: CandidateRow[]; currency: string | null}>;
  describeTransactions(rows: Array<{direction: 'debit' | 'credit'; minimizedNarration: string}>, signal?: AbortSignal): Promise<Array<{index: number; label: string}>>;
  suggestDescriptionCues(rows: Array<{direction: 'debit' | 'credit'; minimizedNarration: string}>, signal?: AbortSignal): Promise<Array<{index: number; cue: string}>>;
};
