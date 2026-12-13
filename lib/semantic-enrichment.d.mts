export const TRANSACTION_KINDS:readonly string[];
export function categorySlug(name:unknown):string;
export function categoryNameFromSlug(slug:unknown,catalogue?:readonly {id?:number;name:string;kind?:string}[]):string|null;
export function minimizeNarrationForAi(raw:unknown):string|null;
export function safeSemanticTitle(value:unknown):string|null;
export type SemanticClassification={index:number;kind:string;category:string|null;categorySlug?:string|null;title:string|null;counterparty:string|null;paymentRail?:string|null;purposeContext?:string|null;reviewReason?:string|null;ca?:{tallyPrimaryGroup?:string|null}|null;isP2p:boolean;confidence:number|null;evidence:string;needsReview:boolean;model?:string};
export function validateClassificationProposal(candidate:unknown,row:{direction:string;original:string;scrubbedNarration:string;possibleAdjustment?:boolean}):SemanticClassification|null;
export function linkStatementAdjustments(rows:Array<{narration?:string;original?:string;description?:string;amount:string;currency:string|null;direction:string}>):Map<number,{linkedIndex:number;kind:'possible_adjustment'}>;

export function normalizeNarrationSignature(raw:unknown):string|null;
export function deduplicateForEnrichment(rows:Array<{direction:string;rawNarration:string;possibleAdjustment?:boolean}>,options?:{contextual?:boolean}):Array<{key:string;direction:string;narration:string;cacheAllowed?:boolean;unverifiedMerchant?:boolean;rows:Array<{index:number;evidence:string|null;original:string;scrubbedNarration:string}>}>;
