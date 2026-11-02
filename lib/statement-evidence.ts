const columns:Record<string,string>={date:'date',description:'description',amount:'amount',debit:'debit',credit:'credit',balance:'running balance',serial:'row number'};
export function inferredColumnNames(evidence:unknown):string[]{
 if(!evidence||typeof evidence!=='object')return [];
 const decision=(evidence as Record<string,unknown>).column_resolution;
 if(!decision||typeof decision!=='object')return [];
 const fields=(decision as Record<string,unknown>).inferred_fields;
 return Array.isArray(fields)?[...new Set(fields.filter((field):field is string=>typeof field==='string'&&Object.hasOwn(columns,field)).map(field=>columns[field]))]:[];
}
export type PendingStatementRow={statement_sequence:number;source_page?:number;source_row?:number;description:string;
 merchant_raw?:string;amount:string;currency:string;direction:'debit'|'credit'|null;transaction_date:string|null;
 running_balance?:string|null;extraction_evidence?:{printed_transaction_date?:string};review_pending_fields:string[]};
export function pendingStatementRows(metadata:unknown):PendingStatementRow[]{
 if(!metadata||typeof metadata!=='object')return [];
 const rows=(metadata as Record<string,unknown>).review_pending_rows;
 return Array.isArray(rows)?rows.filter((row):row is PendingStatementRow=>!!row&&typeof row==='object'&&Number.isInteger(row.statement_sequence)&&Array.isArray(row.review_pending_fields)):[];
}
const checkLabels:Record<string,string>={running_balance_chain:'The running balance chain is unavailable or incomplete.',transaction_year:'Some transaction dates have no verified year.',direction:'Some amounts have no verified debit or credit direction.',row_coverage:'Complete source row coverage could not be independently checked.'};
export function missingCheckLabels(metadata:Record<string,any>):string[]{
 const pending=pendingStatementRows(metadata);
 const checks=metadata?.extraction_quality?.missing_checks; 
 return Array.isArray(checks)?checks.filter((item):item is string=>typeof item==='string'&&Object.hasOwn(checkLabels,item)&&(item!=='transaction_year'||pending.some(row=>row.review_pending_fields.includes('transaction_date')))&&(item!=='direction'||pending.some(row=>row.review_pending_fields.includes('direction')))).map(item=>checkLabels[item]):[];
}
