import {isNativeStatementMime,isVisualStatementMime,requiresStatementAi} from './statement-processing-formats.ts';

export async function processingReadiness(mimeType?: string) {
  const unavailable = {ready:false,reason:'processing_setup_pending'};
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
      !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      !/^[0-9a-f]{64}$/i.test(process.env.BANKVERTO_PROCESSING_INPUT_KEY?.trim() ?? '')) {
    return unavailable;
  }
  if (mimeType !== undefined && !isNativeStatementMime(mimeType) && !isVisualStatementMime(mimeType)) {
    return {ready:false,reason:'unsupported_document'};
  }
  if (mimeType === undefined || requiresStatementAi(mimeType)) {
    try {
      const {createStatementVision} = await import('./processing/workers-ai.mjs');
      createStatementVision();
    } catch {
      return unavailable;
    }
  }
  return {ready:true,reason:null,statementInterpretationVersion:1,sourceConfirmationVersion:1};
}
