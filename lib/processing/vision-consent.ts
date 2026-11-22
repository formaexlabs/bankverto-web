import 'server-only';
import {PROCESSING_NOTICE_VERSION} from '../legal-policy';
import type {createServiceAdmin} from '../supabase/service-admin';

export async function hasStatementVisionConsent(
  db: ReturnType<typeof createServiceAdmin>, documentId: string, uploaderId: string,
) {
  const {data,error} = await db.from('document_processing_consents').select('document_id')
    .eq('document_id', documentId).eq('user_id', uploaderId)
    .eq('notice_version', PROCESSING_NOTICE_VERSION).maybeSingle();
  if (error) throw Error('statement_notice_lookup_unavailable');
  return Boolean(data);
}
