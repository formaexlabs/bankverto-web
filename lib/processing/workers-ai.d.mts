export class WorkersAiError extends Error {}
type CandidateRow = [string | null, string | null, string | null, string | null];
export function createStatementVision(env?: Record<string, string | undefined>): {
  model: string;
  extractPage(image: Buffer, signal?: AbortSignal, text?: string): Promise<{rows: CandidateRow[]; currency: string | null; openingBalance: string | null; closingBalance: string | null}>;
};
export function createStatementWorkersAi(env?: Record<string, string | undefined>): {
  suggestDescriptionCues(rows: Array<{direction: 'debit' | 'credit'; minimizedNarration: string}>, signal?: AbortSignal): Promise<Array<{index: number; cue: string}>>;
  suggestMerchantCategories(rows: Array<{direction:'debit'|'credit'; merchant:string; rail:'card'|'upi'|'commercial_transfer'; original:string}>, signal?: AbortSignal): Promise<Array<{index:number;category:string;evidence:string}>>;
};
