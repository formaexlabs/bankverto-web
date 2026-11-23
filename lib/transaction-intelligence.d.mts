export const AI_CATEGORY_KINDS: Readonly<Record<string,'expense'|'income'|'transfer'>>;
export function merchantEvidenceForAi(raw:unknown): {merchant:string;rail:'card'|'commercial_transfer'}|null;
export function validCategoryProposal(
 candidate:{index:number;category:string;evidence:string},
 row:{direction:'credit'|'debit';merchant:string;original:string}
):boolean;
