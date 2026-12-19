import type {SupabaseClient} from '@supabase/supabase-js';
import {resumableHttpStack} from './resumable-http';
import {uploadUrlStorage} from './upload-resume';
import {withUploadSignal} from './upload-request';

export function uploadMime(filename: string): string | null {
  return ({pdf: 'application/pdf', csv: 'text/csv', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', ofx:'application/x-ofx', qfx:'application/x-qfx', xml:'application/xml', mt940:'application/x-mt940', sta:'application/x-mt940', xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls:'application/vnd.ms-excel'} as Record<string, string>)[filename.split('.').pop()?.toLowerCase() || ''] || null;
}

/** Cheap identity for preparation: size plus the first and last 64 KiB. It keys the idempotent
 * preparation transaction so the transfer can start before the whole file has been hashed. */
export async function quickSourceFingerprint(file: Blob): Promise<string> {
  const edge = 64 * 1024;
  const head = new Uint8Array(await file.slice(0, edge).arrayBuffer());
  const tail = new Uint8Array(await file.slice(Math.max(edge, file.size - edge), file.size).arrayBuffer());
  const prefix = new TextEncoder().encode(`bankverto-quick-v1|${file.size}|`);
  const joined = new Uint8Array(prefix.length + head.length + tail.length);
  joined.set(prefix, 0); joined.set(head, prefix.length); joined.set(tail, prefix.length + head.length);
  const digest = await crypto.subtle.digest('SHA-256', joined);
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
}

export async function sourceChecksum(file: File,signal?:AbortSignal): Promise<string> {
  signal?.throwIfAborted();
  const content=signal?await withUploadSignal(file.arrayBuffer(),signal):await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', content);
  signal?.throwIfAborted();
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
}

export async function uploadToSignedStorageUrl(
  signedUrl: string,
  file: File,
  mime: string,
  onProgress: (percent: number) => void,
  options: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<void> {
  options.signal?.throwIfAborted();
  if (typeof XMLHttpRequest === 'undefined') {
    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(new DOMException('The transfer timed out. Retry the same file to resume.', 'TimeoutError')), options.timeoutMs ?? 600_000);
    const signal = options.signal ? AbortSignal.any([options.signal, timeoutController.signal]) : timeoutController.signal;
    try {
      const response = await fetch(signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mime },
        body: file,
        signal,
      });
      if (!response.ok) {
        throw new Error('The transfer was interrupted. Retry with the same file to resume.');
      }
      onProgress(100);
    } finally {
      clearTimeout(timer);
    }
    return;
  }

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const xhr = new XMLHttpRequest();
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', cancel);
      if (error) reject(error);
      else resolve();
    };
    const cancel = () => {
      try { xhr.abort(); } catch {}
      finish(options.signal?.reason instanceof Error ? options.signal.reason : new DOMException('Upload stopped.', 'AbortError'));
    };
    const timer = setTimeout(() => {
      try { xhr.abort(); } catch {}
      finish(new DOMException('The transfer timed out. Retry the same file to resume.', 'TimeoutError'));
    }, options.timeoutMs ?? 600_000);

    xhr.open('PUT', signedUrl, true);
    xhr.setRequestHeader('Content-Type', mime);
    xhr.upload.onprogress = (event) => {
      if (!settled && event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        finish();
      } else {
        finish(new Error('The transfer was interrupted. Retry with the same file to resume.'));
      }
    };
    xhr.onerror = () => finish(new Error('The transfer was interrupted. Retry with the same file to resume.'));
    xhr.onabort = () => finish(new DOMException('Upload stopped.', 'AbortError'));

    options.signal?.addEventListener('abort', cancel, { once: true });
    if (options.signal?.aborted) {
      cancel();
      return;
    }
    xhr.send(file);
  });
}

export async function transferSource(supabase: SupabaseClient, file: File, path: string, mime: string, onProgress: (percent: number) => void,options:{signal?:AbortSignal;resumeKey?:string;timeoutMs?:number}={}) {
  options.signal?.throwIfAborted();
  const {Upload, DefaultHttpStack} = await import('tus-js-client');
  options.signal?.throwIfAborted();
  const storage = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
  if (storage.hostname.endsWith('.supabase.co')) storage.hostname = storage.hostname.replace('.supabase.co', '.storage.supabase.co');
  storage.pathname = '/storage/v1/upload/resumable';
  await new Promise<void>((resolve, reject) => {
    let settled=false;
    let upload:InstanceType<typeof Upload>|undefined;
    const key=options.resumeKey||'bankverto-resume:v3:'+crypto.randomUUID();
    const finish=(error?:Error)=>{if(settled)return;settled=true;clearTimeout(timer);options.signal?.removeEventListener('abort',cancel);if(error)reject(error);else resolve()};
    const cancel=()=>{void upload?.abort(false).catch(()=>{});finish(options.signal?.reason??new DOMException('Upload stopped.','AbortError'))};
    const timer=setTimeout(()=>{void upload?.abort(false).catch(()=>{});finish(new DOMException('The transfer timed out. Retry the same file to resume.','TimeoutError'))},options.timeoutMs??600_000);
    try{upload = new Upload(file, {
      endpoint: storage.toString(), chunkSize: 6 * 1024 * 1024,
      httpStack: resumableHttpStack(new DefaultHttpStack({})),
      retryDelays: [0, 3000, 5000, 10000, 20000],
      uploadDataDuringCreation: true, removeFingerprintOnSuccess: true,
      fingerprint: async () => key,
      urlStorage:uploadUrlStorage(key),
      metadata: {bucketName: 'bank-statements', objectName: path, contentType: mime, cacheControl: '0'},
      onBeforeRequest: async request => {
        options.signal?.throwIfAborted();
        const {data: {session}, error} = await supabase.auth.getSession();
        options.signal?.throwIfAborted();
        if(settled)throw new DOMException('Upload stopped.','AbortError');
        if (error || !session) throw new Error('Your session expired. Sign in to resume the upload.');
        request.setHeader('Authorization', `Bearer ${session.access_token}`);
      },
      onProgress: (sent, total) => {if(!settled)onProgress(total ? Math.round(sent / total * 100) : 0)},
      onError: () => finish(new Error('The transfer was interrupted. Retry with the same file to resume.')),
      onSuccess: () => finish(),
    })}catch(error){finish(error instanceof Error?error:new Error('The transfer could not start.'));return}
    const active=upload;
    options.signal?.addEventListener('abort',cancel,{once:true});
    if(options.signal?.aborted){cancel();return}
    // Broken or unavailable browser resume storage must not block a transfer.
    active.findPreviousUploads().catch(() => []).then(previous => {
      if(settled)return;
      if (previous.length){
        const url=new URL(previous[0].uploadUrl!);
        if(url.origin===storage.origin&&url.pathname.startsWith(storage.pathname+'/'))active.resumeFromPreviousUpload(previous[0]);
      }
      active.start();
    }).catch(error=>finish(error));
  });
}

