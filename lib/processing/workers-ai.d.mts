export const DESCRIPTION_PRIMARY_MODEL:string;
export const DESCRIPTION_FALLBACK_MODEL:string;
export type SemanticCacheEntry={tuple:[number,number|null,string|null,string|null,0|1,number];model:string};
export type SemanticCache={read(keys:string[]):Promise<Map<string,SemanticCacheEntry>>;write(entries:Map<string,SemanticCacheEntry>):Promise<void>};
export class WorkersAiError extends Error {}
export type CandidateRow = [string | null, string | null, string | null, string | null];
export type ExtractedPage = {rows: CandidateRow[]; currency: string | null; openingBalance: string | null; closingBalance: string | null; broughtForwardBalance?:string; coverage?: 'transactions'|'no_transactions'|'unavailable'};
export type VisionRecoveryOptions = {recoverTruncation?: boolean; pageNumber?:number; pageCount?:number; detailImages?: Buffer[]; boundaryContext?: {previous?:string;next?:string;previousImage?:Buffer;nextImage?:Buffer}};
export function createStatementVision(env?: Record<string, string | undefined>): {
  model: string;
  timeoutMs: number;
  extractPage(image: Buffer, signal?: AbortSignal, text?: string, options?:VisionRecoveryOptions): Promise<ExtractedPage>;
};
export function createStatementWorkersAi(env?: Record<string, string | undefined>): {
  classifyTransactions(rows:Array<{direction:'debit'|'credit';rawNarration:string;possibleAdjustment?:boolean}>,signal?:AbortSignal,options?:{authorize?:()=>Promise<boolean>;cache?:SemanticCache;diagnostic?:(event:Record<string,unknown>)=>void}):Promise<import('../semantic-enrichment.mjs').SemanticClassification[]>;
  suggestDescriptionCues(rows: Array<{direction: 'debit' | 'credit'; minimizedNarration: string}>, signal?: AbortSignal): Promise<Array<{index: number; cue: string}>>;
  suggestMerchantCategories(rows: Array<{direction:'debit'|'credit'; merchant:string; rail:'card'|'upi'|'commercial_transfer'|'bank_event'; original:string}>, signal?: AbortSignal): Promise<Array<{index:number;category:string;evidence:string;title?:string;confidence?:number}>>;
};
