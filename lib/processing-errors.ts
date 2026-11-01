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
 recovery_window_expired:'The recovery window has ended. Upload a new copy of the original statement to process it.',
 partial_dates_required:"Complete every missing source date in the private draft, then resume validation.",
 partial_source_mismatch:"The source no longer matches the saved draft. Upload the original file as a new statement.",
 ambiguous_date_order:'Upload an export with an explicit date format or an unambiguous transaction date.',
 incomplete_ocr_table:'Upload a clearer scan or the original bank PDF with every transaction row visible.',
 ambiguous_ocr_table:'Use the original bank PDF or CSV so debit, credit and balance columns stay separate.',
 incomplete_structured_extraction:'Use the complete original PDF or a bank CSV export with all rows.',
 no_transactions_detected:'Check that this file contains a transaction table, then upload the bank export.',
 conflicting_source_balances:'Ask the bank for a statement with consistent opening and closing balances.',
 incomplete_statement_pages:'Upload every page of the original statement in the printed order.',
 password_required:'Enter the PDF password supplied by your bank.',
 statement_columns_not_detected:'Use a bank export with date, description and amount or debit/credit headers.',
};
export function extractionErrorHint(code:string|null|undefined){return EXTRACTION_HINTS[code||'']||null;}
