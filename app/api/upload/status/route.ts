import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {classifyUploadState, deriveUploadDocumentId, validSourceHash, validUploadRequestId} from '@/lib/upload-idempotency';

export const maxDuration = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Read-only: where an upload stands, looked up by its idempotency key. Never creates or changes anything. */
export async function GET(req: Request) {
  const supabase = await createClient();
  const {data: {user}} = await supabase.auth.getUser();
  if (!user) return NextResponse.json({error: 'Sign in required'}, {status: 401});
  const params = new URL(req.url).searchParams;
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
