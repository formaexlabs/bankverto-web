import {createCipheriv, createDecipheriv, randomBytes} from 'node:crypto';

const version = 'gemma-page-v1';
const maxBytes = 8_000_000;

function key() {
  const hex = process.env.BANKVERTO_PROCESSING_INPUT_KEY?.trim();
  if (!hex || !/^[0-9a-f]{64}$/i.test(hex)) throw Error('checkpoint_setup_pending');
  return Buffer.from(hex,'hex');
}

function aad(binding) {
  return Buffer.from(JSON.stringify([version,binding.workspaceId,binding.documentId,
    binding.jobId,binding.sha256,binding.model,binding.page,binding.pageCount]));
}

export function sealPageCheckpoint(binding, extracted) {
  const plaintext = Buffer.from(JSON.stringify(extracted),'utf8');
  if (plaintext.length > maxBytes) throw Error('checkpoint_too_large');
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm',key(),nonce);
  cipher.setAAD(aad(binding));
  const ciphertext = Buffer.concat([cipher.update(plaintext),cipher.final(),cipher.getAuthTag()]);
  return {version,nonce:nonce.toString('base64url'),ciphertext:ciphertext.toString('base64url')};
}

export function openPageCheckpoint(binding, checkpoint) {
  try {
    if (checkpoint?.version !== version || typeof checkpoint.nonce !== 'string' ||
        typeof checkpoint.ciphertext !== 'string' || checkpoint.ciphertext.length > (maxBytes+16)*2) throw Error();
    const nonce = Buffer.from(checkpoint.nonce,'base64url');
    const content = Buffer.from(checkpoint.ciphertext,'base64url');
    if (nonce.length !== 12 || content.length <= 16 || content.length > maxBytes+16) throw Error();
    const decipher = createDecipheriv('aes-256-gcm',key(),nonce);
    decipher.setAAD(aad(binding));
    decipher.setAuthTag(content.subarray(-16));
    const parsed = JSON.parse(Buffer.concat([decipher.update(content.subarray(0,-16)),decipher.final()]).toString('utf8'));
    if (!parsed || !Array.isArray(parsed.rows) || !['string','object'].includes(typeof parsed.currency) ||
        !['string','object'].includes(typeof parsed.openingBalance) || !['string','object'].includes(typeof parsed.closingBalance)) throw Error();
    return parsed;
  } catch {
    throw Error('checkpoint_integrity_failed');
  }
}

// A queue redelivery may advance only from an explicitly yielded boundary.
// Any in-flight page is ambiguous and requires a fresh user-authorized retry.
// A job that already started paid reading may be redelivered automatically when
// its saved plan is intact and no page is in a recorded hard-failure state.
// Interrupted ('processing') pages are reset to queued by the worker; completed
// pages are never re-read. A hard failure requires an explicit manual retry.
export function isSafeContinuation(job, chunks) {
  if (job.progress < 30) return true;
  if (!chunks.length) return false;
  return job.continuations > 0 || chunks.every(chunk => chunk.status !== 'failed');
}
