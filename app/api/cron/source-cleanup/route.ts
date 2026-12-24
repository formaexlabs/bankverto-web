import {drainProviderCancellations} from '@/lib/billing/superseded-subscriptions';
import {createServiceAdmin, serviceAdminConfigured} from '@/lib/supabase/service-admin';
import {scheduleTransactionalMail} from '@/lib/transactional-mail';
import {timingSafeEqual} from 'node:crypto';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const headers = {'Cache-Control': 'no-store, max-age=0'};
const limit = 200;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type Target = {
  storage_path: string;
  document_id?: string;
  id?: string;
  workspace_id?: string;
  format?: string;
  status?: string;
  expires_at?: string;
};
type CleanupQueue = {
  select: string;
  bucket: string;
  receipt: string;
  args: (item: Target) => Record<string, string>;
};

function recordId(value: string | undefined) {
  if (!value || !uuid.test(value)) throw Error('invalid_cleanup_target');
  return value;
}

const statementQueues: CleanupQueue[] = [{
  select: 'pending_statement_source_cleanup', bucket: 'bank-statements', receipt: 'complete_statement_source_cleanup',
  args: item => ({p_document_id: recordId(item.document_id)}),
}, {
  select: 'pending_orphan_statement_sources', bucket: 'bank-statements', receipt: 'complete_orphan_statement_cleanup',
  args: item => ({p_storage_path: item.storage_path}),
}];

const exportQueue: CleanupQueue = {
  select: 'pending_expired_export_cleanup', bucket: 'bankverto-exports', receipt: 'complete_expired_export_cleanup',
  args: item => {
    const id = recordId(item.id);
    const workspace = recordId(item.workspace_id);
    if (!item.format || !['csv', 'xlsx', 'json'].includes(item.format) || item.status !== 'completed' ||
        !(Date.parse(item.expires_at ?? '') < Date.now()) ||
        item.storage_path !== `${workspace}/${id}/bankverto-export.${item.format}`) throw Error('invalid_cleanup_export');
    return {p_id: id, p_storage_path: item.storage_path};
  },
};

const supportQueue: CleanupQueue = {
  select: 'pending_format_support_cleanup', bucket: 'format-support', receipt: 'complete_format_support_cleanup',
  args: item => ({p_id: recordId(item.id)}),
};

async function sweep(queues: CleanupQueue[], totalSignal: AbortSignal) {
  const signal = AbortSignal.any([totalSignal, AbortSignal.timeout(8000)]);
  const db = createServiceAdmin(signal);
  const seen = new Set<string>();
  let removed = 0, failed = 0, queueErrors = 0;
  for (const queue of queues) {
    try {
      while (!signal.aborted && seen.size < limit) {
        const {data, error} = await db.rpc(queue.select);
        if (error || !Array.isArray(data) || data.length > limit) throw Error('invalid_cleanup_queue');
        const items: Target[] = data.filter(item => item && !seen.has(item.storage_path));
        if (!items.length) break;
        for (const item of items) {
          if (signal.aborted || seen.size >= limit) break;
          const path = item.storage_path;
          if (typeof path !== 'string' || !path || path.length > 2048) throw Error('invalid_cleanup_path');
          if (seen.has(path)) continue;
          seen.add(path);
          let code = 'invalid_cleanup_target';
          try {
            const args = queue.args(item);
            code = 'storage_delete_failed';
            const deletion = await db.storage.from(queue.bucket).remove([path]);
            if (deletion.error) throw Error(code);
            code = 'cleanup_verification_failed';
            const receipt = await db.rpc(queue.receipt, args);
            if (receipt.error || receipt.data !== true) throw Error(code);
            removed++;
          } catch {
            failed++;
            const retry = await createServiceAdmin(totalSignal).rpc('record_source_cleanup_failure', {
              p_bucket: queue.bucket, p_storage_path: path, p_error_code: code,
            });
            if (retry.error || retry.data !== true) queueErrors++;
          }
        }
      }
    } catch {
      queueErrors++;
    }
  }
  return {removed, failed, queueErrors};
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const actual = request.headers.get('authorization') || '';
  const expected = 'Bearer ' + (secret || '');
  if (!secret || secret.length < 16 || Buffer.byteLength(actual) !== Buffer.byteLength(expected) ||
      !timingSafeEqual(Buffer.from(actual), Buffer.from(expected))) {
    return Response.json({error: 'Unauthorized'}, {status: 401, headers});
  }
  scheduleTransactionalMail();
  if (!serviceAdminConfigured()) return Response.json({error: 'Source cleanup is unavailable.'}, {status: 503, headers});

  const signal = AbortSignal.timeout(35_000);
  let recoveryExpired = 0, queueErrors = 0;
  const db = createServiceAdmin(signal);
  try {
    const {data, error} = await db.rpc('expire_processing_recovery', {p_limit: limit}).abortSignal(AbortSignal.timeout(5000));
    if (error || !Number.isInteger(data) || data < 0 || data > limit) throw Error('invalid_recovery_expiration');
    recoveryExpired = data;
  } catch {
    queueErrors++;
  }

  const statements = await sweep(statementQueues, signal);
  const exports = await sweep([exportQueue], signal);
  const support = await sweep([supportQueue], signal);
  const failed = statements.failed + exports.failed + support.failed;
  queueErrors += statements.queueErrors + exports.queueErrors + support.queueErrors;

  let cleanupHealth;
  try {
    const {data, error} = await db.rpc('source_cleanup_health');
    if (error || !data || typeof data.backlog_alert !== 'boolean' ||
        ![data.pending_count, data.oldest_pending_age_seconds, data.retry_pending_count].every(value => Number.isSafeInteger(value) && value >= 0)) {
      throw Error('invalid_cleanup_health');
    }
    cleanupHealth = {pending_count: data.pending_count, oldest_pending_age_seconds: data.oldest_pending_age_seconds,
      retry_pending_count: data.retry_pending_count, backlog_alert: data.backlog_alert};
    if (cleanupHealth.backlog_alert) console.warn('source_cleanup_backlog', cleanupHealth);
  } catch {
    queueErrors++;
  }
  // Retry provider cancellations that no webhook has cleared. Failures are logged by the drain.
  try {
    await drainProviderCancellations();
  } catch (error) {
    console.error('provider_cancel_drain_failed', error instanceof Error ? error.message : 'unknown');
  }
  return Response.json({
    ok: !failed && !queueErrors, removed: statements.removed, expiredExportsRemoved: exports.removed,
    formatSupportRemoved: support.removed, failed, queueErrors, recoveryExpired, cleanupHealth,
  }, {headers});
}
