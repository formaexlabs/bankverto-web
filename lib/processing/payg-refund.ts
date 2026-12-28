import 'server-only';

type RpcClient = {
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data?: unknown; error?: { code?: string | null } | null }>;
};

function safeErrorCode(code: unknown): string {
  if (typeof code === 'string' && /^[a-z0-9_:-]{1,64}$/i.test(code)) return code;
  return 'unknown';
}

/**
 * Idempotently refunds allocated PAYG page lots for a document that reached
 * a terminal 'failed' status. Never throws or blocks the caller's failure write.
 */
export async function refundDocumentPaygPages(
  supabaseAdmin: RpcClient,
  documentId: string,
): Promise<boolean> {
  if (!documentId) return false;
  try {
    const result = await supabaseAdmin.rpc('refund_document_payg_pages', {
      p_document_id: documentId,
    });
    if (result?.error) {
      console.warn('payg_refund_failed', {
        documentId,
        errorCode: safeErrorCode(result.error.code),
      });
      return false;
    }
    return true;
  } catch (err) {
    console.warn('payg_refund_failed', {
      documentId,
      errorCode: safeErrorCode((err as { code?: unknown } | null)?.code),
    });
    return false;
  }
}
