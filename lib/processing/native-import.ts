import 'server-only';
import {join} from 'node:path';
import {Worker} from 'node:worker_threads';

import {isNativeStatementMime} from '../statement-processing-formats';

type NativeRow = {description: string; direction: 'credit' | 'debit'; transaction_date: string; statement_sequence: number};
type NativeLedger = {kind: string; rows: NativeRow[]; balances: {currency?: string; opening_balance?: string|null; closing_balance?: string|null}};

export async function parseNativeStatement(bytes: Buffer, filename: string, mime: string,
  inputs: Record<string, unknown>, signal: AbortSignal): Promise<NativeLedger> {
  if (!isNativeStatementMime(mime)) throw Error('unsupported_document');
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(90_000)]);
  deadline.throwIfAborted();
  const worker = new Worker(join(process.cwd(), 'processing', 'native', 'parse.mjs'), {
    workerData: {bytes, filename, mime, inputs}, env: {},
  });
  let stop: (() => void) | undefined;
  try {
    return await new Promise<NativeLedger>((resolve, reject) => {
      stop = () => reject(Error('native_parser_timed_out'));
      deadline.addEventListener('abort', stop, {once:true});
      worker.once('exit', () => reject(Error('native_parser_unavailable')));
      worker.once('error', () => reject(Error('native_parser_unavailable')));
      worker.once('message', (result: NativeLedger & {error?: string}) => {
        if (result.error) reject(Error(result.error));
        else if (typeof result.kind === 'string' && Array.isArray(result.rows) && result.rows.length && result.balances && typeof result.balances==='object' && !Array.isArray(result.balances)) resolve(result);
        else reject(Error('native_parser_unavailable'));
      });
    });
  } finally {
    if (stop) deadline.removeEventListener('abort', stop);
    await worker.terminate();
  }
}
