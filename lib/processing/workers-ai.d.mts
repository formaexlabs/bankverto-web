export class WorkersAiError extends Error {}
type CandidateRow = [string | null, string | null, string | null, string | null];
export function createStatementVision(env?: Record<string, string | undefined>): {
  model: string;
  extractPage(image: Buffer, signal?: AbortSignal, text?: string): Promise<{rows: CandidateRow[]; currency: string | null}>;
};
export function createStatementWorkersAi(env?: Record<string, string | undefined>): {
  describeTransactions(rows: Array<{direction: 'debit' | 'credit'; minimizedNarration: string}>, signal?: AbortSignal): Promise<Array<{index: number; label: string}>>;
  suggestDescriptionCues(rows: Array<{direction: 'debit' | 'credit'; minimizedNarration: string}>, signal?: AbortSignal): Promise<Array<{index: number; cue: string}>>;
};
