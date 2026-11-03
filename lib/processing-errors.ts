export function isRecoverableAIProviderError(code:string|null|undefined){
  const value=String(code||'');
  if([
    'ai_provider_network_error',
    'ai_provider_timeout',
    'ai_rate_limit_backend_error',
    'ai_rate_limit_unavailable',
    'ai_daily_quota_exhausted',
    'ai_retry_exhausted',
    'ai_invalid_output',
    'ai_enrichment_deadline',
  ].includes(value))return true;
  const match=/^ai_provider_http_(\d{3})$/.exec(value);
  if(!match)return false;
  const status=Number(match[1]);
  return status===408||status===429||status>=500;
}

export function sourceNeedsReplacement(code:string|null|undefined){
 return code==='incomplete_statement_pages'||code==='conflicting_source_balances'||code==='recovery_window_expired';
}

const EXTRACTION_HINTS:Record<string,string>={
 layout_inference_disabled:'This layout needs experimental column inference. The workspace operator can enable it after reviewing the exact-arithmetic tests.',
 ambiguous_amount_format:'Confirm the decimal separator printed in the statement.',
 ambiguous_date_locale:'A printed month means different months in different languages. Confirm the statement language.',
 amount_direction_requires_review:'Confirm whether positive amounts are money received or money paid, using the original statement.',
 statement_year_requires_review:'Dates without a year need an unambiguous printed statement period or manual source review.',
 unsupported_ocr_language:'The scan needs an OCR language pack that is unavailable. Use a text PDF or contact support.',
 unsupported_statement_calendar:'The printed year needs calendar review before it can be used as a transaction date.',
 recovery_window_expired:'The recovery window has ended. Upload a new copy of the original statement to process it.',
 partial_dates_required:"Complete every missing source date in the private draft, then resume validation.",
 partial_source_mismatch:"The source no longer matches the saved draft. Upload the original file as a new statement.",
 ambiguous_date_order:'Upload an export with an explicit date format or an unambiguous transaction date.',
 incomplete_ocr_table:'Upload a clearer scan or the original bank PDF with every transaction row visible.',
 ambiguous_ocr_table:'Use the original bank PDF or CSV so debit, credit and balance columns stay separate.',
 incomplete_structured_extraction:'The transaction rows could not be verified. Your original file remains available for retry or format support.',
 no_transactions_detected:'Check that this file contains a transaction table, then upload the bank export.',
 conflicting_source_balances:'Ask the bank for a statement with consistent opening and closing balances.',
 incomplete_statement_pages:'Upload every page of the original statement in the printed order.',
 password_required:'Enter the PDF password supplied by your bank.',
 statement_columns_not_detected:'Use a bank export with date, description and amount or debit/credit headers.',
};
export function extractionErrorHint(code:string|null|undefined){return EXTRACTION_HINTS[code||'']||null;}
