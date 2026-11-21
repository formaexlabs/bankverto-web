export const TERMS_VERSION='2026-11-01';
export const PRIVACY_VERSION='2026-11-01';
export const PROCESSING_NOTICE_VERSION='2026-11-21-gemma-vision-5';
export const PREVIOUS_PROCESSING_NOTICE_VERSION='2026-10-15-source-deletion-4';

export function validPolicyAcceptance(value:unknown):boolean {
 if(!value||typeof value!=='object')return false;
 const b=value as Record<string,unknown>;
 return b.acceptTerms===true&&b.confirmAdult===true&&b.termsVersion===TERMS_VERSION&&b.privacyVersion===PRIVACY_VERSION;
}

export const ASSISTANT_NOTICE_VERSION='2026-10-10-cloudflare-1';
