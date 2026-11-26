export const TRANSACTION_KINDS:readonly string[];
export function minimizeNarrationForAi(raw:unknown):string|null;
export function safeSemanticTitle(value:unknown):string|null;
export type SemanticClassification={index:number;kind:string;category:string|null;title:string|null;counterparty:string|null;isP2p:boolean;confidence:number|null;evidence:string;needsReview:boolean;model?:string};
export function validateClassificationProposal(candidate:unknown,row:{direction:string;original:string;scrubbedNarration:string;possibleAdjustment?:boolean}):SemanticClassification|null;
export function linkStatementAdjustments(rows:Array<{narration?:string;original?:string;description?:string;amount:string;currency:string|null;direction:string}>):Map<number,{linkedIndex:number;kind:'possible_adjustment'}>;

export function normalizeNarrationSignature(raw:unknown):string|null;
export function deduplicateForEnrichment(rows:Array<{direction:string;rawNarration:string;possibleAdjustment?:boolean}>,options?:{contextual?:boolean}):Array<{key:string;direction:string;narration:string;cacheAllowed?:boolean;unverifiedMerchant?:boolean;rows:Array<{index:number;evidence:string|null;original:string;scrubbedNarration:string}>}>;
