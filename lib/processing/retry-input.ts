import 'server-only';
import {createCipheriv, createDecipheriv, randomBytes} from 'node:crypto';

type JobInput = {id: string; workspace_id: string; input_secret_ciphertext?: string | null; input_secret_nonce?: string | null};
const prefix = 'cloudflare-v1:';

function inputKey() {
  const value = process.env.BANKVERTO_PROCESSING_INPUT_KEY?.trim();
  if (!value || !/^[0-9a-f]{64}$/i.test(value)) throw Error('processing_password_setup_pending');
  return Buffer.from(value, 'hex');
}

function binding(job: JobInput) {
  return Buffer.from(prefix + job.workspace_id + ':' + job.id);
}

export function encodeCloudflarePdfPassword(job: JobInput, password: string) {
  if (!password || password.length > 512) throw Error('invalid_processing_password');
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', inputKey(), nonce);
  cipher.setAAD(binding(job));
  const content = Buffer.concat([cipher.update(password, 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return {input_secret_ciphertext: prefix + content.toString('base64url'), input_secret_nonce: nonce.toString('base64url')};
}

export function readCloudflarePdfPassword(job: JobInput) {
  const key = inputKey();
  try {
    if (!job.input_secret_ciphertext?.startsWith(prefix) || !job.input_secret_nonce) throw Error();
    const nonce = Buffer.from(job.input_secret_nonce, 'base64url');
    const content = Buffer.from(job.input_secret_ciphertext.slice(prefix.length), 'base64url');
    if (nonce.length !== 12 || content.length <= 16 || content.length > 2064) throw Error();
    const decipher = createDecipheriv('aes-256-gcm', key, nonce);
    decipher.setAAD(binding(job));
    decipher.setAuthTag(content.subarray(-16));
    return Buffer.concat([decipher.update(content.subarray(0, -16)), decipher.final()]).toString('utf8');
  } catch {
    throw Error('processing_password_needs_resubmission');
  }
}

type RetryJob = JobInput & {status: string; attempts: number | null; updated_at: string};

/** A caller must have created the token through the user-scoped dispatch RPC. */
export async function prepareCloudflarePdfRetry(
  job: RetryJob, dispatchToken: string, password: string | undefined, recoveryConfirmed: boolean,
) {
  const {createServiceAdmin} = await import('../supabase/service-admin');
  const db = createServiceAdmin(AbortSignal.timeout(8000));
  const authorized = await db.rpc('validate_processing_dispatch', {p_job_id: job.id, p_token: dispatchToken});
  if (authorized.error) throw Error('processing_dispatch_unavailable');
  if (authorized.data !== true) return false;
  if ((job.attempts ?? 0) >= 5 && !recoveryConfirmed) return false;
  const encrypted = password ? encodeCloudflarePdfPassword(job, password) :
    {input_secret_ciphertext: null, input_secret_nonce: null};
  const result = await db.from('processing_jobs').update({
    ...encrypted,
    input_secret_expires_at: password ? new Date(Date.now() + 15 * 60_000).toISOString() : null,
    status: 'queued', stage: 'queued', progress: 0, error_code: null, error_message: null, next_attempt_at: null,
    continuation_units: 0, continuations: 0,
    lease_until: null, worker_id: null, attempts: Math.min(job.attempts ?? 0, 4),
  }).eq('id', job.id).eq('workspace_id', job.workspace_id).eq('status', job.status)
    .eq('updated_at', job.updated_at).is('recovery_expired_at', null)
    .gt('recovery_expires_at', new Date().toISOString()).select('id').maybeSingle();
  if (result.error) throw Error('processing_submit_unavailable');
  return Boolean(result.data);
}
