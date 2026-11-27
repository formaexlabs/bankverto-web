const mimeTypes = new Set([
  'text/csv', 'application/x-ofx', 'application/x-qfx', 'application/xml', 'application/x-mt940',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel',
]);

export function isNativeStatementMime(mime: string) {
  return mimeTypes.has(mime);
}

export function isVisualStatementMime(mime: string) {
  return ['application/pdf','image/png','image/jpeg'].includes(mime);
}

// Generic tables require interpretation. Explicit financial exchange formats
// remain local structural decoding, not bank-specific extraction rules.
export function isGenericTableMime(mime:string){
 return ['text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-excel'].includes(mime);
}
export function requiresStatementAi(mime:string){
 return isVisualStatementMime(mime)||isGenericTableMime(mime);
}
export function isStructuredFinancialMime(mime:string){
 return isNativeStatementMime(mime)&&!isGenericTableMime(mime);
}
