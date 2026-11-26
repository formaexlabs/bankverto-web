export const CANONICAL_CATEGORIES:readonly Readonly<{id:number;name:string;kind:'expense'|'income'|'transfer'}>[];
export function hasGenuineDirectionConflict(raw:unknown,direction:unknown,explicitSourceConflict?:boolean):boolean;
export const AI_CATEGORY_KINDS: Readonly<Record<string,'expense'|'income'|'transfer'>>;
export function merchantEvidenceForAi(raw:unknown): {merchant:string;rail:'card'|'commercial_transfer'|'bank_event'}|null;
export function validCategoryProposal(
 candidate:{index:number;category:string;evidence:string},
 row:{direction:'credit'|'debit';merchant:string;original:string}
):boolean;

export function safeAiTitle(value:unknown,evidence:unknown):string|null;

export function parseUpiNarration(raw:unknown):{brand:string|null;payee:string|null;purpose:string|null;explicitMerchant:boolean;hint:string|null;direction:'debit'|'credit'|null;handleKey:string|null}|null;
