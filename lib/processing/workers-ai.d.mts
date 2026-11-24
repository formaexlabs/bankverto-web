export class WorkersAiError extends Error {}
export type CandidateRow = [string | null, string | null, string | null, string | null];
export type ExtractedPage = {rows: CandidateRow[]; currency: string | null; openingBalance: string | null; closingBalance: string | null; coverage?: 'transactions'|'no_transactions'|'unavailable'; rowCountBand?: 'none'|'few'|'moderate'|'many'|'dense'};
export type VisionRecoveryOptions = {recoverTruncation?: boolean; detailImages?: Buffer[]; boundaryContext?: {previous?:string;next?:string;previousImage?:Buffer;nextImage?:Buffer}; regionOwnership?:boolean};
export function createStatementVision(env?: Record<string, string | undefined>, options?: {requireEmptyEvidence?:boolean}): {
  model: string;
  timeoutMs: number;
  extractPage(image: Buffer, signal?: AbortSignal, text?: string, options?:VisionRecoveryOptions): Promise<ExtractedPage>;
};
export function createStatementWorkersAi(env?: Record<string, string | undefined>): {
  suggestDescriptionCues(rows: Array<{direction: 'debit' | 'credit'; minimizedNarration: string}>, signal?: AbortSignal): Promise<Array<{index: number; cue: string}>>;
  suggestMerchantCategories(rows: Array<{direction:'debit'|'credit'; merchant:string; rail:'card'|'upi'|'commercial_transfer'; original:string}>, signal?: AbortSignal): Promise<Array<{index:number;category:string;evidence:string}>>;
};
