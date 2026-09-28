import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const s = await createClient();
  const {data: {user}} = await s.auth.getUser();
  if (!user) return NextResponse.json({error: 'Sign in required'}, {status: 401});
  const body = await req.json().catch(() => null);
  if (!body || !UUID.test(body.documentId || '') || !UUID.test(body.workspaceId || '') ||
      (body.clientId != null && !UUID.test(body.clientId)) || (body.requestId != null && !UUID.test(body.requestId)) ||
      typeof body.filename !== 'string' || body.filename.length > 240 || typeof body.mimeType !== 'string' ||
      !Number.isSafeInteger(body.byteSize) || body.byteSize < 1 || body.byteSize > 25 * 1024 * 1024 ||
      typeof body.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(body.sha256)) {
    return NextResponse.json({error: 'Invalid upload details'}, {status: 400});
  }
  // Quota, ownership, the document and its job are committed atomically.
  const {data, error} = await s.rpc('prepare_statement_upload', {
    p_document_id: body.documentId, p_workspace_id: body.workspaceId,
    p_filename: body.filename, p_mime_type: body.mimeType, p_byte_size: body.byteSize,
    p_sha256: body.sha256, p_client_id: body.clientId || null, p_request_id: body.requestId || null,
  });
  if (error || !data) {
    const code = error?.message || '';
    if (code.includes('monthly_upload_limit_reached')) return NextResponse.json({error: 'Your monthly upload allowance has been reached.'}, {status: 429});
    if (code.includes('upload_session_expired')) return NextResponse.json({error: 'This upload session expired. Choose the file again to start a new upload.', code: 'upload_session_expired'}, {status: 409});
    if (code.includes('upload_identity_mismatch')) return NextResponse.json({error: 'Choose the same original file to resume this upload.'}, {status: 409});
    if (code.includes('access_denied')) return NextResponse.json({error: 'You cannot upload to this workspace or client.'}, {status: 403});
    return NextResponse.json({error: 'The upload could not be prepared. Check the file and try again.'}, {status: 400});
  }
  if (data.status === 'queued') {
    try {
      const {send} = await import('@vercel/queue');
      await send('bankverto-processing', {jobId: data.jobId, dispatchToken: data.dispatchToken}, {
        idempotencyKey: `upload:${data.jobId}:${data.dispatchToken.slice(0, 16)}`,
      });
    } catch {
      return NextResponse.json({error: 'Processing could not be scheduled. Retry to continue this same upload.', documentId: data.documentId}, {status: 503});
    }
  }
  return NextResponse.json({documentId: data.documentId, jobId: data.jobId, storagePath: data.storagePath, uploaded: data.uploaded});
}
