import 'server-only';
import {GRID_PROCESSING_NOTICE_VERSION,PROCESSING_NOTICE_VERSION} from '../legal-policy';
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

// Do not treat a historical native-file acknowledgment as consent to transmit cells.
export async function hasStatementGridConsent(db:ReturnType<typeof createServiceAdmin>,documentId:string,uploaderId:string){
 const {data,error}=await db.from('document_processing_consents').select('document_id')
  .eq('document_id',documentId).eq('user_id',uploaderId).eq('notice_version',GRID_PROCESSING_NOTICE_VERSION).maybeSingle();
 if(error)throw Error('statement_notice_lookup_unavailable');
 return Boolean(data);
}
