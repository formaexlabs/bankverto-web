import 'server-only';
import {join} from 'node:path';
import {Worker} from 'node:worker_threads';

import {isGenericTableMime,isStructuredFinancialMime} from '../statement-processing-formats';
import {tryDecodeStatementGridTs} from './ts-grid-decode';

type NativeRow = {description: string; direction: 'credit' | 'debit'; transaction_date: string; statement_sequence: number};
type NativeLedger = {kind: string; rows: NativeRow[]; balances: {currency?: string; opening_balance?: string|null; closing_balance?: string|null}};

export async function parseNativeStatement(bytes: Buffer, filename: string, mime: string,
  inputs: Record<string, unknown>, signal: AbortSignal): Promise<NativeLedger> {
  if (!isStructuredFinancialMime(mime)) throw Error('unsupported_document');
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

export type RawGrid={kind:'csv'|'xls'|'xlsx';records:(string|string[])[]};
export async function decodeStatementGrid(bytes:Buffer,filename:string,mime:string,signal:AbortSignal):Promise<RawGrid>{
 if(!isGenericTableMime(mime))throw Error('unsupported_document');
 const fast=tryDecodeStatementGridTs(new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength),mime);
 if(fast.status==='decoded'){
  if(!fast.grid.records.length)throw Error('native_parser_unavailable');
  return fast.grid;
 }
 const deadline=AbortSignal.any([signal,AbortSignal.timeout(90_000)]);
 deadline.throwIfAborted();
 const worker=new Worker(join(process.cwd(),'processing','native','parse.mjs'),{
   workerData:{bytes,filename,mime,inputs:{},rawGrid:true},env:{},
 });
 let stop:(()=>void)|undefined;
 try{return await new Promise<RawGrid>((resolve,reject)=>{
  stop=()=>reject(Error('native_parser_timed_out'));
  deadline.addEventListener('abort',stop,{once:true});
  worker.once('exit',()=>reject(Error('native_parser_unavailable')));
  worker.once('error',()=>reject(Error('native_parser_unavailable')));
  worker.once('message',(result:RawGrid&{error?:string})=>{
   if(result.error)return reject(Error(result.error));
   if(!['csv','xls','xlsx'].includes(result.kind)||!Array.isArray(result.records)||!result.records.length||
     result.records.some(r=>typeof r!=='string'&&(!Array.isArray(r)||r.some(c=>typeof c!=='string'))))return reject(Error('native_parser_unavailable'));
   resolve(result);
  });
 })}finally{if(stop)deadline.removeEventListener('abort',stop);await worker.terminate();}
}
