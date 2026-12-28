export const DESCRIPTION_PRIMARY_MODEL:string;
export const DESCRIPTION_FALLBACK_MODEL:string;
export type SemanticCacheEntry={tuple:[number,number|null,string|null,string|null,0|1,number];model:string};
export type SemanticCache={read(keys:string[]):Promise<Map<string,SemanticCacheEntry>>;write(entries:Map<string,SemanticCacheEntry>):Promise<void>};
export class WorkersAiError extends Error {}
export type CandidateRow = [string | null, string | null, string | null, string | null];
export type ExtractedPage = {rows: CandidateRow[]; currency: string | null; openingBalance: string | null; closingBalance: string | null; columnLayout?: string[]; broughtForwardBalance?:string; pageBalances?:Array<[string,string]>; coverage?: 'transactions'|'no_transactions'|'unavailable'};
export type VisionRecoveryOptions = {recoverTruncation?: boolean; pageNumber?:number; pageCount?:number; detailImages?: Buffer[]; boundaryContext?: {previous?:string;next?:string;previousImage?:Buffer;nextImage?:Buffer}; statementHeader?: string; columnLayoutHint?: string; pageCarryoverContext?: string; forceVisionOcr?: boolean; enableThinking?: boolean; discrepancyHint?: string; onUsage?: (neurons: number) => void | Promise<void>};
export function formatColumnLayoutHint(columnLayout: unknown): string;
export function createStatementVision(env?: Record<string, string | undefined>): {
  model: string;
  timeoutMs: number;
  resolveStatementSummary(input:{pageCount:number;firstPage:ExtractedPage;lastPage:ExtractedPage;firstRows:Array<{date:string|null;direction:string|null;amount:string|null;balance:string|null;currency:string|null}>;lastRows:Array<{date:string|null;direction:string|null;amount:string|null;balance:string|null;currency:string|null}>},signal?:AbortSignal):Promise<{currency:string|null;order:'asc'|'desc'|null;openingBalance:string|null;closingBalance:string|null}>;
  extractGrid(grid:import('./grid-pages.mjs').GridPage,signal?:AbortSignal,options?:Pick<VisionRecoveryOptions,'recoverTruncation'|'pageNumber'|'pageCount'>):Promise<ExtractedPage>;
  extractPage(image: Buffer, signal?: AbortSignal, text?: string, options?:VisionRecoveryOptions): Promise<ExtractedPage>;
};
export function createStatementWorkersAi(env?: Record<string, string | undefined>): {
  classifyTransactions(rows:Array<{direction:'debit'|'credit';rawNarration:string;possibleAdjustment?:boolean;amount?:string|number|null;date?:string|null;paymentRail?:string|null;counterparty?:string|null;recurrenceHint?:string|null}>,signal?:AbortSignal,options?:{contextual?:boolean;workspaceType?:'personal'|'ca';catalogue?:ReadonlyArray<{id:number;name:string;kind:'expense'|'income'|'transfer'}>;authorize?:()=>Promise<boolean>;cache?:SemanticCache;diagnostic?:(event:Record<string,unknown>)=>void;onUsage?:(neurons:number)=>void|Promise<void>;sleep?:(ms:number,signal?:AbortSignal)=>Promise<void>}):Promise<import('../semantic-enrichment.mjs').SemanticClassification[]>;
  suggestDescriptionCues(rows: Array<{direction: 'debit' | 'credit'; minimizedNarration: string}>, signal?: AbortSignal): Promise<Array<{index: number; cue: string}>>;
  suggestMerchantCategories(rows: Array<{direction:'debit'|'credit'; merchant:string; rail:'card'|'upi'|'commercial_transfer'|'bank_event'; original:string}>, signal?: AbortSignal): Promise<Array<{index:number;category:string;evidence:string;title?:string;confidence?:number}>>;
};

export function answerMoneyAssistant(question:string,context:unknown,signal?:AbortSignal,env?:Record<string,string|undefined>):Promise<{provider:'cloudflare_workers_ai';answer:string}>;
