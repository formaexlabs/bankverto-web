import type {SupabaseClient} from '@supabase/supabase-js';
import {resumableHttpStack} from './resumable-http';

export function uploadMime(filename: string): string | null {
  return ({pdf: 'application/pdf', csv: 'text/csv', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', ofx:'application/x-ofx', qfx:'application/x-qfx', xml:'application/xml', mt940:'application/x-mt940', sta:'application/x-mt940', xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls:'application/vnd.ms-excel'} as Record<string, string>)[filename.split('.').pop()?.toLowerCase() || ''] || null;
}

export async function sourceChecksum(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
}

export async function transferSource(supabase: SupabaseClient, file: File, path: string, mime: string, onProgress: (percent: number) => void) {
  const {Upload, DefaultHttpStack} = await import('tus-js-client');
  const storage = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
  if (storage.hostname.endsWith('.supabase.co')) storage.hostname = storage.hostname.replace('.supabase.co', '.storage.supabase.co');
  storage.pathname = '/storage/v1/upload/resumable';
  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: storage.toString(), chunkSize: 6 * 1024 * 1024,
      httpStack: resumableHttpStack(new DefaultHttpStack({})),
      retryDelays: [0, 3000, 5000, 10000, 20000],
      uploadDataDuringCreation: true, removeFingerprintOnSuccess: true,
      fingerprint: async () => `bankverto:${storage.host}:${path}`,
      metadata: {bucketName: 'bank-statements', objectName: path, contentType: mime, cacheControl: '0'},
      onBeforeRequest: async request => {
        const {data: {session}, error} = await supabase.auth.getSession();
        if (error || !session) throw new Error('Your session expired. Sign in to resume the upload.');
        request.setHeader('Authorization', `Bearer ${session.access_token}`);
      },
      onProgress: (sent, total) => onProgress(total ? Math.round(sent / total * 100) : 0),
      onError: () => reject(new Error('The transfer was interrupted. Retry with the same file to resume.')),
      onSuccess: () => resolve(),
    });
    // Broken or unavailable browser resume storage must not block a transfer.
    upload.findPreviousUploads().catch(() => []).then(previous => {
      if (previous.length) upload.resumeFromPreviousUpload(previous[0]);
      upload.start();
    }).catch(reject);
  });
}
