export function assertPagePlan(pageCount:number,chunks:ReadonlyArray<{id:string;chunk_index:number;page_start:number;page_end:number;status:string;checkpoint:unknown}>,completed?:boolean):void;
export function assertPageCoverage(pageCount:number,pages:ReadonlyArray<{number:number;count:number;rowCount:number;coverage?:string}>,rows:ReadonlyArray<{page:number;pageRow:number}>):void;
export function checkRunningBalances(rows:ReadonlyArray<{amount:string;direction:'debit'|'credit';balance:string|null}>,opening:string|null,closing:string|null):'matched'|'mismatch'|'unavailable';

export function reconcileStatementEndpoints(rows:ReadonlyArray<{date:string;amount:string;direction:'debit'|'credit';balance:string|null;currency:string|null}>,opening:string|null,closing:string|null,currency:string|null):{openingCheck:'matched'|'mismatch'|'unverifiable'|'unavailable';closingCheck:'matched'|'mismatch'|'unverifiable'|'unavailable';netChangeCheck:'matched'|'mismatch'|'unavailable'};

export function resolveBroughtForwardOpening(rows:ReadonlyArray<{date:string;page:number;amount:string;direction:string;balance:string|null;currency?:string|null}>,closing:string|null,currency:string|null,broughtForward:ReadonlyArray<{page:number;value:string}>):string|null;
