export const FORMAT_SUPPORT_NOTICE='2026-10-29-format-support-1';
export const FORMAT_SUPPORT_BUCKET='format-support';
export const FORMAT_SUPPORT_MAX_BYTES=25*1024*1024;
export function formatSupportMime(filename:string){
 return ({pdf:'application/pdf',csv:'text/csv',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',ofx:'application/x-ofx',qfx:'application/x-qfx',xml:'application/xml',mt940:'application/x-mt940',sta:'application/x-mt940'} as Record<string,string>)[filename.split('.').pop()?.toLowerCase()||'']||null;
}
