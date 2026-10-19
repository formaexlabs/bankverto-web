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
 return code==='incomplete_statement_pages'||code==='conflicting_source_balances';
}
