export function assertPagePlan(pageCount:number,chunks:ReadonlyArray<{id:string;chunk_index:number;page_start:number;page_end:number;status:string;checkpoint:unknown}>,completed?:boolean):void;
export function assertPageCoverage(pageCount:number,pages:ReadonlyArray<{number:number;count:number;rowCount:number;coverage?:string}>,rows:ReadonlyArray<{page:number;pageRow:number}>):void;
export function balanceLabelKey(value:unknown):string|null;
export function collectModelStatementLabels(openings?:ReadonlyArray<string|null>,closings?:ReadonlyArray<string|null>,broughtForward?:ReadonlyArray<string|null>):{
  opening_balance:string|null;
  closing_balance:string|null;
  opening_balance_source:'statement_label_model'|'statement_summary_model'|null;
  closing_balance_source:'statement_label_model'|'statement_summary_model'|null;
  opening_balance_check:'unavailable'|'unverifiable'|'ambiguous';
  closing_balance_check:'unavailable'|'unverifiable'|'ambiguous';
  net_change_check:'unavailable';
};
