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
