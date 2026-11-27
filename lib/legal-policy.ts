export const TERMS_VERSION='2026-11-01';
export const PRIVACY_VERSION='2026-11-01';
export const PROCESSING_NOTICE_VERSION='2026-11-22-groq-vision-6';
export const GRID_PROCESSING_NOTICE_VERSION='2026-11-27-grid-ai-1';
export const PREVIOUS_PROCESSING_NOTICE_VERSION='2026-10-15-source-deletion-4';

export function validPolicyAcceptance(value:unknown):boolean {
 if(!value||typeof value!=='object')return false;
 const b=value as Record<string,unknown>;
 return b.acceptTerms===true&&b.confirmAdult===true&&b.termsVersion===TERMS_VERSION&&b.privacyVersion===PRIVACY_VERSION;
}

// Reserved draft scope identifier. Not an assertion of legal approval or acceptance.
export const ACCOUNT_SEMANTIC_NOTICE_VERSION='2026-11-26-account-semantic-1';
export const UNIFIED_SEMANTIC_NOTICE_VERSION='2026-11-25-unified-semantic-1';
export function unifiedSemanticScopeConfigured(enabled:unknown,version:unknown):boolean {
  return enabled==='1'&&version===UNIFIED_SEMANTIC_NOTICE_VERSION;
}

export const ASSISTANT_NOTICE_VERSION='2026-11-27-cloudflare-2';
