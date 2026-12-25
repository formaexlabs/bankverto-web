import { checkCABulkIntake, declaredBatchSize } from '@/lib/ca-bulk-upload';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceAdmin } from '@/lib/supabase/service-admin';
import { readBoundedRequestBody, RequestBodyTooLarge } from '@/lib/request-body';
import { uploadMime } from '@/lib/upload-source';
import { processingReadiness } from '@/lib/processing-readiness';
import { deriveUploadDocumentId, validSourceHash, validUploadRequestId } from '@/lib/upload-idempotency';

export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_SIGNED_UPLOAD_BYTES = 50 * 1024 * 1024;

function sanitizeStorageFilename(filename: string): string {
  return filename.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  let body: Record<string, unknown> | null = null;
  try {
    const raw = await readBoundedRequestBody(req, 4096);
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)) as Record<string, unknown>;
  } catch (error) {
    if (error instanceof RequestBodyTooLarge) {
      return NextResponse.json({ error: 'Upload preparation request is too large.' }, { status: 413 });
    }
    return NextResponse.json({ error: 'Invalid upload preparation request.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid upload preparation details.' }, { status: 400 });
  }

  const fileName = typeof body.fileName === 'string'
    ? body.fileName
    : (typeof body.filename === 'string' ? body.filename : '');
  const mimeType = typeof body.mimeType === 'string' ? body.mimeType : '';
  const fileSize = typeof body.fileSize === 'number'
    ? body.fileSize
    : (typeof body.byteSize === 'number' ? body.byteSize : NaN);

  if (
    !fileName ||
    fileName.length > 240 ||
    /[\u0000-\u001f/\\]/.test(fileName) ||
    !mimeType ||
    uploadMime(fileName) !== mimeType ||
    !Number.isSafeInteger(fileSize) ||
    fileSize < 1 ||
    fileSize > MAX_SIGNED_UPLOAD_BYTES
  ) {
    return NextResponse.json(
      { error: 'Invalid file metadata. Choose a supported statement file up to 50 MB.' },
      { status: 400 },
    );
  }

  let workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId : '';
  if (workspaceId && !UUID.test(workspaceId)) {
    return NextResponse.json({ error: 'Invalid workspace.' }, { status: 400 });
  }
  if (!workspaceId) {
    const { data: personalWorkspaceId, error: workspaceError } = await supabase.rpc('ensure_personal_workspace');
    if (workspaceError || typeof personalWorkspaceId !== 'string') {
      return NextResponse.json({ error: 'Personal workspace could not be opened.' }, { status: 503 });
    }
    workspaceId = personalWorkspaceId;
  }

  let documentId = typeof body.documentId === 'string' && UUID.test(body.documentId)
    ? body.documentId
    : crypto.randomUUID();
  // Idempotency key: (workspace_id, upload_request_id, source_hash). The same key always maps to the
  // same document, so a retried preparation reuses the committed record and its single quota reservation.
  if (body.uploadRequestId !== undefined || body.sourceHash !== undefined) {
    if (!validUploadRequestId(body.uploadRequestId) || !validSourceHash(body.sourceHash)) {
      return NextResponse.json({ error: 'Invalid upload identity.', code: 'upload_identity_invalid' }, { status: 400 });
    }
    const derived = await deriveUploadDocumentId(workspaceId, body.uploadRequestId, body.sourceHash);
    if (typeof body.documentId === 'string' && body.documentId.toLowerCase() !== derived) {
      return NextResponse.json({ error: 'Choose the same original file to resume this upload.', code: 'upload_identity_mismatch' }, { status: 409 });
    }
    documentId = derived;
  }

  if (!(await processingReadiness(mimeType)).ready) {
    return NextResponse.json(
      {
        error: 'Statement processing is not available yet. No file was transferred or upload allowance used.',
        code: 'processing_setup_pending',
      },
      { status: 503 },
    );
  }

  const hasPageRange = body.pageStart !== undefined || body.pageEnd !== undefined;
  let requestedPageCount: number | null = null;
  if (hasPageRange) {
    if (
      mimeType !== 'application/pdf' ||
      !Number.isSafeInteger(body.pageStart) ||
      !Number.isSafeInteger(body.pageEnd) ||
      Number(body.pageStart) < 1 ||
      Number(body.pageEnd) < Number(body.pageStart) ||
      Number(body.pageEnd) > 1000
    ) {
      return NextResponse.json(
        { error: 'Invalid PDF page range. Choose start and end pages between 1 and 1000.' },
        { status: 400 },
      );
    }
    requestedPageCount = Number(body.pageEnd) - Number(body.pageStart) + 1;
  } else if (Number.isSafeInteger(body.pageCount) && Number(body.pageCount) >= 1 && Number(body.pageCount) <= 1000) {
    requestedPageCount = Number(body.pageCount);
  }

  const allowanceRes = await supabase.rpc('get_statement_upload_allowance', { p_workspace_id: workspaceId });
  if (allowanceRes.error || !allowanceRes.data) {
    const code = allowanceRes.error?.message || '';
    if (code.includes('access_denied')) {
      return NextResponse.json({ error: 'You cannot upload to this workspace.' }, { status: 403 });
    }
    return NextResponse.json({ error: 'Could not verify upload allowance.' }, { status: 503 });
  }

  const allowance = allowanceRes.data as {
    uploadsRemaining?: number | null;
    pagesRemaining?: number | null;
    paygBalance?: number;
    planCode?: string;
  };

  const resumingExisting = body.resuming === true;
  if (
    !resumingExisting &&
    typeof allowance.uploadsRemaining === 'number' &&
    allowance.uploadsRemaining < 1
  ) {
    return NextResponse.json(
      { error: 'Your monthly upload allowance has been reached.', code: 'monthly_upload_limit_reached' },
      { status: 429 },
    );
  }

  if (
    requestedPageCount !== null &&
    typeof allowance.pagesRemaining === 'number' &&
    requestedPageCount > allowance.pagesRemaining + (allowance.planCode && allowance.planCode !== 'ca_free' ? (allowance.paygBalance ?? 0) : 0)
  ) {
    return NextResponse.json(
      {
        error: `This ${requestedPageCount}-page statement exceeds your remaining monthly page allowance (${allowance.pagesRemaining} pages left).`,
        code: 'monthly_page_limit_reached',
      },
      { status: 429 },
    );
  }

  // CA bulk intake is an explicit entitlement (ca_bulk_upload), enforced here and not by plan name.
  const denial = await checkCABulkIntake(supabase, {
    userId: user.id, workspaceId, planCode: allowance.planCode, batchSize: declaredBatchSize(body.batchSize), documentId, resuming: resumingExisting,
  });
  if (denial) return NextResponse.json(denial.body, { status: denial.status });

  const storagePath = `${workspaceId}/${documentId}/${sanitizeStorageFilename(fileName)}`;

  try {
    const admin = createServiceAdmin(AbortSignal.timeout(10000));
    const { data: signed, error: signError } = await admin.storage
      .from('bank-statements')
      .createSignedUploadUrl(storagePath, { upsert: true });
    if (signError || !signed?.signedUrl) {
      return NextResponse.json({ error: 'Could not prepare direct storage upload.' }, { status: 503 });
    }
    return NextResponse.json(
      {
        documentId,
        workspaceId,
        storagePath,
        signedUrl: signed.signedUrl,
        token: signed.token,
        path: signed.path,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return NextResponse.json({ error: 'Storage upload preparation is unavailable.' }, { status: 503 });
  }
}
