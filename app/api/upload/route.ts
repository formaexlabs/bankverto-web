import {uploadMime} from '@/lib/upload-source';
import {decodeBase64MagicBytes, hasValidFileMagicBytes, requiresMagicByteValidation} from '@/lib/upload-magic';
import {PREVIOUS_PROCESSING_NOTICE_VERSION,PROCESSING_NOTICE_VERSION,GRID_PROCESSING_NOTICE_VERSION,unifiedSemanticScopeConfigured} from '@/lib/legal-policy';
import {processingReadiness} from '@/lib/processing-readiness';
import {checkCABulkIntake,declaredBatchSize} from '@/lib/ca-bulk-upload';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {MAX_UPLOAD_FILE_BYTES} from '@/lib/upload-allowance';
import {readBoundedRequestBody, RequestBodyTooLarge} from '@/lib/request-body';
import {detectPdfEncryption} from '@/lib/pdf-bounded-scan';
import {deriveUploadDocumentId,validSourceHash,validUploadRequestId} from '@/lib/upload-idempotency';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_DIRECT_UPLOAD_BYTES = 50 * 1024 * 1024;

export async function POST(req: Request) {
  const s = await createClient();
  const {data: {user}} = await s.auth.getUser();
  if (!user) return NextResponse.json({error: 'Sign in required'}, {status: 401});
  let body: Record<string, any> | null = null;
  let uploadedHeaderBytes: Uint8Array | null = null;
  let multipartEncryptedPdf = false;
  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  if (contentType.startsWith('multipart/form-data')) {
    try {
      const form = await req.formData();
      const fileEntry = form.get('file');
      const metadataEntry = form.get('metadata');
      if (typeof metadataEntry === 'string') {
        body = JSON.parse(metadataEntry);
      } else {
        const rawPageCount = form.get('pageCount');
        const rawPageStart = form.get('pageStart');
        const rawPageEnd = form.get('pageEnd');
        const rawByteSize = form.get('byteSize');
        body = {
          documentId: form.get('documentId'),
          workspaceId: form.get('workspaceId'),
          clientId: form.get('clientId') || null,
          requestId: form.get('requestId') || null,
          filename: form.get('filename') || (fileEntry instanceof File ? fileEntry.name : ''),
          mimeType: form.get('mimeType'),
          byteSize: fileEntry instanceof File ? fileEntry.size : Number(rawByteSize),
          sha256: form.get('sha256'),
          processingAcknowledged: form.get('processingAcknowledged') === 'true',
          processingNoticeVersion: form.get('processingNoticeVersion'),
          passwordProvided: form.get('passwordProvided') === 'true',
          ...(rawPageCount ? {pageCount: Number(rawPageCount)} : {}),
          ...(rawPageStart ? {pageStart: Number(rawPageStart)} : {}),
          ...(rawPageEnd ? {pageEnd: Number(rawPageEnd)} : {}),
        };
      }
      if (!(fileEntry instanceof Blob) || fileEntry.size < 1 || fileEntry.size > MAX_UPLOAD_FILE_BYTES) {
        return NextResponse.json({error: 'Invalid uploaded file.'}, {status: 400});
      }
      uploadedHeaderBytes = new Uint8Array(await fileEntry.slice(0, 16).arrayBuffer());
      if (body?.mimeType === 'application/pdf') {
        // Header and trailer windows only. Full validation happens in the worker's first stage, which
        // already reports password and format problems without a whole-file decode here.
        multipartEncryptedPdf = await detectPdfEncryption(fileEntry);
      }
    } catch {
      return NextResponse.json({error: 'Invalid multipart upload request.'}, {status: 400});
    }
  } else {
    try {
      const raw = await readBoundedRequestBody(req, 4096);
      body = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(raw));
    } catch (error) {
      if (error instanceof RequestBodyTooLarge) {
        return NextResponse.json({error:'Upload request is too large.'}, {status:413});
      }
      body = null;
    }
  }
  const filename = typeof body?.filename === 'string'
    ? body.filename
    : (typeof body?.fileName === 'string' ? body.fileName : '');
  const byteSize = typeof body?.byteSize === 'number'
    ? body.byteSize
    : (typeof body?.fileSize === 'number' ? body.fileSize : NaN);
  const maxBytes = typeof body?.storagePath === 'string' ? MAX_DIRECT_UPLOAD_BYTES : MAX_UPLOAD_FILE_BYTES;
  if (!body || !UUID.test(body.documentId || '') || !UUID.test(body.workspaceId || '') ||
      (body.clientId != null && !UUID.test(body.clientId)) || (body.requestId != null && !UUID.test(body.requestId)) ||
      (body.accountId != null && body.accountId !== '' && !UUID.test(body.accountId)) ||
      typeof filename !== 'string' || !filename || filename.length > 240 || typeof body.mimeType !== 'string' || uploadMime(filename) !== body.mimeType ||
      !Number.isSafeInteger(byteSize) || byteSize < 1 || byteSize > maxBytes ||
      typeof body.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(body.sha256)) {
    return NextResponse.json({error: 'Invalid upload details'}, {status: 400});
  }
  if (body.storagePath !== undefined) {
    if (
      typeof body.storagePath !== 'string' ||
      body.storagePath.includes('..') ||
      !body.storagePath.startsWith(`${body.workspaceId}/${body.documentId}/`)
    ) {
      return NextResponse.json({error: 'Invalid storage path.'}, {status: 400});
    }
  }
  if (body.uploadRequestId !== undefined || body.sourceHash !== undefined) {
    if (!validUploadRequestId(body.uploadRequestId) || !validSourceHash(body.sourceHash)) {
      return NextResponse.json({error: 'Invalid upload identity.', code: 'upload_identity_invalid'}, {status: 400});
    }
    // One (workspace, request, source hash) maps to one document: a retry can never create a second one.
    if (await deriveUploadDocumentId(body.workspaceId, body.uploadRequestId, body.sourceHash) !== String(body.documentId).toLowerCase()) {
      return NextResponse.json({error: 'Choose the same original file to resume this upload.', code: 'upload_identity_mismatch'}, {status: 409});
    }
  }
  body.filename = filename;
  body.byteSize = byteSize;
  if (typeof body.pdfPassword === 'string' && body.pdfPassword.trim().length > 0) {
    body.passwordProvided = true;
  }
  if (requiresMagicByteValidation(body.mimeType)) {
    const headerBytes = uploadedHeaderBytes ?? (typeof body.magicBytes === 'string' ? decodeBase64MagicBytes(body.magicBytes) : null);
    if (uploadedHeaderBytes !== null || body.magicBytes !== undefined) {
      if (!headerBytes || !hasValidFileMagicBytes(body.mimeType, headerBytes)) {
        return NextResponse.json(
          {error: 'Invalid file signature. Upload a valid PDF, PNG, JPEG, or WEBP file.', code: 'invalid_file_signature'},
          {status: 400},
        );
      }
    }
  }
  if(body.requestId!=null)return NextResponse.json({error: 'Document requests are no longer available.',code:'feature_removed'}, {status:410});
  const {isGenericTableMime}=await import('@/lib/statement-processing-formats');
  if(isGenericTableMime(body.mimeType)&&body.processingNoticeVersion!==GRID_PROCESSING_NOTICE_VERSION)
    return NextResponse.json({error:'Review the current spreadsheet AI processing notice before uploading.',code:'processing_notice_required'},{status:409});
  if(!isGenericTableMime(body.mimeType)&&body.processingNoticeVersion===GRID_PROCESSING_NOTICE_VERSION)
    return NextResponse.json({error:'Reload the upload page for the correct processing notice.',code:'processing_notice_required'},{status:409});
  if(body.processingAcknowledged!==true||![PROCESSING_NOTICE_VERSION,PREVIOUS_PROCESSING_NOTICE_VERSION,GRID_PROCESSING_NOTICE_VERSION].includes(body.processingNoticeVersion))return NextResponse.json({error:'Acknowledge the current document processing notice before uploading.'},{status:400});
  if (body.processingNoticeVersion === PREVIOUS_PROCESSING_NOTICE_VERSION) {
    const {isVisualStatementMime} = await import('@/lib/statement-processing-formats');
    if (isVisualStatementMime(body.mimeType)) {
      return NextResponse.json({error:'Reload the upload page to acknowledge current statement processing before transferring this statement.',code:'processing_notice_required'},{status:409});
    }
  }
  if(!(await processingReadiness(body.mimeType)).ready)return NextResponse.json({error:'Statement processing is not available yet. No file was transferred or upload allowance used.',code:'processing_setup_pending'},{status:503});

  // Pre-flight encryption check: reject password-protected PDFs before consuming any page quota.
  if (
    body.mimeType === 'application/pdf' &&
    (body.passwordRequired === true || multipartEncryptedPdf) &&
    body.passwordProvided !== true
  ) {
    return NextResponse.json(
      {
        error: 'This PDF is password-protected. Enter the PDF password to continue without using your page quota.',
        code: 'PDF_PASSWORD_REQUIRED',
      },
      {status: 422},
    );
  }

  // Optional page-range filter: validate strictly against selected page count (pageEnd - pageStart + 1).
  const hasPageRange = body.pageStart !== undefined || body.pageEnd !== undefined;
  let validatedPageRange: {start: number; end: number} | null = null;
  if (hasPageRange) {
    if (
      body.mimeType !== 'application/pdf' ||
      !Number.isSafeInteger(body.pageStart) ||
      !Number.isSafeInteger(body.pageEnd) ||
      body.pageStart < 1 ||
      body.pageEnd < body.pageStart ||
      body.pageEnd > 1000
    ) {
      return NextResponse.json({error: 'Invalid PDF page range. Choose start and end pages between 1 and 1000.'}, {status: 400});
    }
    validatedPageRange = {start: Number(body.pageStart), end: Number(body.pageEnd)};
  }

  // Upfront monthly page allowance check when client supplies detected PDF pageCount or custom range
  const requestedPageCount = validatedPageRange
    ? validatedPageRange.end - validatedPageRange.start + 1
    : (Number.isSafeInteger(body.pageCount) && body.pageCount >= 1 && body.pageCount <= 1000
      ? Number(body.pageCount)
      : null);
  if (requestedPageCount !== null) {
    const allowanceRes = await s.rpc('get_statement_upload_allowance', {p_workspace_id: body.workspaceId});
    const allowance = allowanceRes.data as {
      pagesRemaining?: number | null;
      paygBalance?: number;
      planCode?: string;
    } | null;
    if (
      allowance &&
      typeof allowance.pagesRemaining === 'number' &&
      requestedPageCount > allowance.pagesRemaining + (allowance.planCode && allowance.planCode !== 'ca_free' ? (allowance.paygBalance ?? 0) : 0)
    ) {
      return NextResponse.json(
        {
          error: `This ${requestedPageCount}-page statement exceeds your remaining monthly page allowance (${allowance.pagesRemaining} pages left).`,
          code: 'monthly_page_limit_reached',
        },
        {status: 429},
      );
    }
  }

  // CA bulk intake is the explicit ca_bulk_upload entitlement. Without it, a workspace runs one statement at a time.
  if (String(body.workspaceId)) {
    const planRes = await s.rpc('get_statement_upload_allowance', {p_workspace_id: body.workspaceId});
    const planCode = typeof (planRes.data as {planCode?: unknown} | null)?.planCode === 'string' ? (planRes.data as {planCode: string}).planCode : undefined;
    if (planRes.error || !planCode) return NextResponse.json({error: 'Could not verify upload allowance.'}, {status: 503});
    const denial = await checkCABulkIntake(s, {
      userId: user.id, workspaceId: String(body.workspaceId), planCode, batchSize: declaredBatchSize(body.batchSize),
      documentId: String(body.documentId).toLowerCase(), resuming: false,
    });
    if (denial) return NextResponse.json(denial.body, {status: denial.status});
  }

  // Quota, ownership, the document and its job are committed atomically under workspace FOR UPDATE lock.
  const {data, error} = await s.rpc('prepare_account_consented_statement_upload', {
    p_document_id: body.documentId, p_workspace_id: body.workspaceId,
    p_filename: body.filename, p_mime_type: body.mimeType, p_byte_size: body.byteSize,
    p_sha256: body.sha256, p_notice_version:body.processingNoticeVersion, p_client_id: body.clientId || null, p_request_id: null,
    p_semantic_available:unifiedSemanticScopeConfigured(),
    p_page_count: requestedPageCount,
  });
  if (error || !data) {
    const code = error?.message || '';
    if (error?.code === 'PT429' && code === 'statement_upload_rate_limited') {
      return NextResponse.json({error:'Too many new uploads. Try again in a minute.', code}, {
        status:429, headers:{'Retry-After':'60'},
      });
    }
    if (code.includes('monthly_page_limit_reached') || code.includes('ca_page_quota_reached')) {
      return NextResponse.json({
        error: 'This statement exceeds your remaining page allowance. Upgrade your plan or wait for your next billing cycle.',
        code: code.includes('ca_page_quota_reached') ? 'ca_page_quota_reached' : 'monthly_page_limit_reached',
      }, {status: 429});
    }
    if (code.includes('monthly_upload_limit_reached')) return NextResponse.json({error: 'Your monthly upload allowance has been reached.'}, {status: 429});
    if (code.includes('upload_session_expired')) return NextResponse.json({error: 'This upload session expired. Choose the file again to start a new upload.', code: 'upload_session_expired'}, {status: 409});
    if (code.includes('upload_identity_mismatch')) return NextResponse.json({error: 'Choose the same original file to resume this upload.'}, {status: 409});
    if (code.includes('access_denied')) return NextResponse.json({error: 'You cannot upload to this workspace or client.'}, {status: 403});
    return NextResponse.json({error: 'The upload could not be prepared. Check the file and try again.'}, {status: 400});
  }
  if ((validatedPageRange || (body.accountId && !body.clientId)) && data?.documentId) {
    try {
      const {createServiceAdmin} = await import('@/lib/supabase/service-admin');
      const admin = createServiceAdmin(AbortSignal.timeout(5000));
      const patch: Record<string, unknown> = {};
      if (validatedPageRange) {
        const {data: existingDoc} = await admin
          .from('documents')
          .select('statement_metadata')
          .eq('id', data.documentId)
          .maybeSingle();
        const prevMeta = (existingDoc?.statement_metadata && typeof existingDoc.statement_metadata === 'object')
          ? (existingDoc.statement_metadata as Record<string, unknown>)
          : {};
        patch.page_count = validatedPageRange.end - validatedPageRange.start + 1;
        patch.statement_metadata = {
          ...prevMeta,
          page_range: validatedPageRange,
        };
      }
      if (body.accountId && !body.clientId) {
        const {data: account} = await admin
          .from('financial_accounts')
          .select('id')
          .eq('id', body.accountId)
          .eq('workspace_id', body.workspaceId)
          .maybeSingle();
        if (account?.id) {
          patch.financial_account_id = account.id;
        }
      }
      if (Object.keys(patch).length > 0) {
        await admin
          .from('documents')
          .update(patch)
          .eq('id', data.documentId)
          .eq('workspace_id', body.workspaceId);
      }
    } catch {
      // Non-fatal; /api/process and /api/documents/[id] also persist these if provided.
    }
  }
  return NextResponse.json({documentId: data.documentId, jobId: data.jobId, storagePath: data.storagePath, uploaded: data.uploaded});
}
