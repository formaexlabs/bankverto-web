// Shared, non-secret UI/route contract. The public trial never creates a
// workspace, account, regular upload, queue message or plan entitlement.
export const ANONYMOUS_PREVIEW_NOTICE='2026-11-27-anonymous-preview-1';
export const ANONYMOUS_PREVIEW_ACTION='statement_preview';
export const ANONYMOUS_PREVIEW_MAX_BYTES=3_000_000;
export const ANONYMOUS_PREVIEW_MAX_PAGES=5;
export const ANONYMOUS_PREVIEW_MAX_ROWS=250;
export const ANONYMOUS_PREVIEW_MIMES=['application/pdf','image/jpeg','image/png'] as const;
export type PreviewMime=typeof ANONYMOUS_PREVIEW_MIMES[number];
export type PreviewRow={page:number;date:string|null;narration:string|null;amount:string|null;balance:string|null;currency:string|null};
export type AnonymousPreviewResult={rows:PreviewRow[];pages:number;truncated:boolean};
