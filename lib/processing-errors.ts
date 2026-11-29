export function isLegacyLayoutProviderError(code:string|null|undefined){
 return ['layout_inference_rejected','layout_provider_request_rejected','layout_provider_configuration_error'].includes(code||'');
}

export function isRecoverableAIProviderError(code:string|null|undefined){
  const value=String(code||'');
  if([
    'provider_timeout',
    'provider_unreachable',
    'provider_cancelled',
    'worker_deadline_exceeded',
    'checkpoint_lookup_failed',
    'checkpoint_write_failed',
    'checkpoint_continuation_failed',
    'ai_provider_network_error',
    'ai_provider_unavailable',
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
 page_checkpoint_incomplete:'Not every source page has a verified checkpoint. Your saved statement remains available for recovery.',
 page_row_count_disagreement:'An independent page count conflicts with extracted rows. Review the affected statement.',
 page_coverage_unverified:'The reader could not confirm that a page is empty. Review or retry the affected page.',
 extraction_balance_mismatch:'Extracted values conflict with the available balances. Review the original before relying on these results.',
 layout_inference_rejected:'This statement stopped on the previous layout reader. Retry once with the updated local reader; your original remains saved.',
 semantic_layout_word_limit:'This page exceeds the current layout interpretation capacity. Your original remains available for format review.',
 layout_provider_configuration_error:'This statement stopped on the previous layout reader. Retry once with the updated local reader; your original remains saved.',
 layout_provider_request_rejected:'This statement stopped on the previous layout reader. Retry once with the updated local reader; your original remains saved.',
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
 ambiguous_date_order:'Check the printed dates and confirm whether the day or month appears first.',
 local_currency_review_required:'Confirm the currency printed for this statement. An ambiguous currency symbol is not enough to select a currency automatically.',
 unreadable_transaction_fields:'The statement reader could not read a date, amount or narration for at least one transaction. No transactions were finalized.',
 local_financial_review_required:'Some source fields still need format review. Your original and saved progress remain available; no unverified rows were finalized.',
 contradictory_amount_currency:'The selected currency conflicts with printed source evidence. Check the original statement before confirming again.',
 incomplete_ocr_table:'Bankverto could not verify all transaction rows in this layout. Your original is saved and available for retry or format support.',
 ambiguous_ocr_table:'Use the original bank PDF or CSV so debit, credit and balance columns stay separate.',
 incomplete_structured_extraction:'The transaction rows could not be verified. Your original file remains available for retry or format support.',
 no_transactions_detected:'The statement reader could not read any transaction rows from the saved statement. No transactions were saved.',
 conflicting_source_balances:'Ask the bank for a statement with consistent opening and closing balances.',
 incomplete_statement_pages:'Upload every page of the original statement in the printed order.',
 password_required:'Enter the PDF password supplied by your bank.',
 statement_columns_not_detected:'Use a bank export with date, description and amount or debit/credit headers.',
};
export function extractionErrorHint(code:string|null|undefined){return EXTRACTION_HINTS[code||'']||null;}


const EXTRACTION_FAILURES = new Set([
 'empty_transaction_table', 'no_transactions_detected', 'incomplete_table_row',
 'incomplete_structured_extraction', 'incomplete_statement_pages',
 'conflicting_source_balances', 'ambiguous_ocr_table', 'incomplete_ocr_table',
 'incomplete_extraction', 'ocr_balance_mismatch', 'ocr_financial_consensus_failed',
 'layout_inference_rejected', 'layout_provider_request_rejected', 'layout_provider_configuration_error', 'semantic_layout_word_limit',
]);
export function isExtractionFailure(code:string|null|undefined){
 return EXTRACTION_FAILURES.has(code||'');
}

/** These fields can be confirmed explicitly; they never change source money. */
export function needsSourceConfirmation(code:string|null|undefined){
 return ['ambiguous_date_order','inconsistent_date_order','local_currency_review_required','contradictory_amount_currency'].includes(code||'');
}
export function needsPrivateSourceReview(code:string|null|undefined){
 return ['local_financial_review_required','unreadable_transaction_fields','statement_year_requires_review','unsupported_statement_calendar'].includes(code||'');
}
