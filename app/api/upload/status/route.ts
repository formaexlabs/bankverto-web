import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {classifyUploadState, deriveUploadDocumentId, validSourceHash, validUploadRequestId} from '@/lib/upload-idempotency';

export const maxDuration = 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const JOB_COLUMNS_WITH_TELEMETRY =
  'id,status,stage,progress,attempts,continuations,started_at,updated_at,error_code,error_message,enrichment_completed_rows,enrichment_total_rows,completed_pages,total_pages,current_page,last_checkpoint_at,last_worker_heartbeat,lease_until,next_attempt_at,blocked_reason';
const JOB_COLUMNS_BASE =
  'id,status,stage,progress,attempts,continuations,started_at,updated_at,error_code,error_message,enrichment_completed_rows,enrichment_total_rows';

/** Read-only: where an upload stands, looked up by its idempotency key or (with mode=job) by documentId. Never creates or changes anything. */
export async function GET(req: Request) {
  const supabase = await createClient();
  const {data: {user}} = await supabase.auth.getUser();
  if (!user) return NextResponse.json({error: 'Sign in required'}, {status: 401});
  const params = new URL(req.url).searchParams;
  if (params.get('mode') === 'job') {
    const documentId = params.get('documentId') ?? '';
    if (!UUID.test(documentId)) {
      return NextResponse.json({error: 'Invalid document status request.'}, {status: 400});
    }
    const {data: document, error: docError} = await supabase
      .from('documents')
      .select('id,status')
      .eq('id', documentId)
      .maybeSingle();
    if (docError) {
      return NextResponse.json({error: 'Processing status is unavailable.'}, {status: 503});
    }
    if (!document) {
      return NextResponse.json({error: 'Statement not found.'}, {status: 404});
    }
    const fetchJob = (columns: string) =>
      supabase
        .from('processing_jobs')
        .select(columns)
        .eq('document_id', documentId)
        .order('created_at', {ascending: false})
        .limit(1)
        .maybeSingle() as unknown as PromiseLike<{data: Record<string, unknown> | null; error: unknown}>;
    const withTelemetry = await fetchJob(JOB_COLUMNS_WITH_TELEMETRY);
    const jobResult = withTelemetry.error ? await fetchJob(JOB_COLUMNS_BASE) : withTelemetry;
    if (jobResult.error) {
      return NextResponse.json({error: 'Processing status is unavailable.'}, {status: 503});
    }
    return NextResponse.json(
      {documentStatus: document.status, job: jobResult.data ?? null},
      {headers: {'Cache-Control': 'private, no-store, max-age=0'}},
    );
  }
  const workspaceId = params.get('workspaceId') ?? '';
  const uploadRequestId = params.get('uploadRequestId');
  const sourceHash = params.get('sourceHash');
  if (!UUID.test(workspaceId) || !validUploadRequestId(uploadRequestId) || !validSourceHash(sourceHash)) {
    return NextResponse.json({error: 'Invalid upload status request.'}, {status: 400});
  }
  const documentId = await deriveUploadDocumentId(workspaceId, uploadRequestId, sourceHash);
  // Row-level security scopes both reads to documents this user may see.
  const {data: document, error} = await supabase.from('documents').select('id,status')
    .eq('id', documentId).eq('workspace_id', workspaceId).maybeSingle();
  if (error) return NextResponse.json({error: 'Upload status is unavailable.'}, {status: 503});
  const job = document
    ? (await supabase.from('processing_jobs').select('id,status,stage,attempts,started_at').eq('document_id', documentId).maybeSingle()).data
    : null;
  return NextResponse.json(
    {state: classifyUploadState(document, job), documentId: document ? documentId : null, jobId: job?.id ?? null},
    {headers: {'Cache-Control': 'private, no-store'}},
  );
}
